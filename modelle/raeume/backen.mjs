#!/usr/bin/env node
// Rechnet das Licht der Räume vor und schreibt je Raum public/raeume/<id>.pack (Bauteile) und <id>.webp (Licht der Hülle).
//
//   node modelle/raeume/exponate.cjs /tmp/exponate      (Exponate aus der laufenden Ausstellung als Schattengeber)
//   EXPONATE=/tmp/exponate node modelle/raeume/backen.mjs [Raum …]      (GUETE=0.3 für schnelle Probeläufe)
//
// Verfahren: Wegverfolgung mit bis zu drei Rückwürfen (licht.mjs). Jeder Bildpunkt von Wand, Boden und Decke und jeder Eckpunkt der
// Bauteile bekommt die Beleuchtungsstärke aus Strahlern, Leuchten und Oberlicht samt weicher Schatten sowie einen Wert,
// wie frei die Stelle liegt. Sonne und Hauptlicht rechnet die Ausstellung weiter selbst; hier zählt nur ihr Rückwurf.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import * as THREE from 'three';
import { RAEUME } from './alle.mjs';
import { rechner } from './licht.mjs';
import { schreiben, weich, wurzel } from './packen.mjs';
import { pflanzen } from './pflanzen.mjs';
import { B, H, OBERLICHT, T, quader, zufall } from './werkzeug.mjs';

const AUS = process.env.ZIEL ?? fileURLToPath(new URL('../../public/raeume/', import.meta.url));
const EXPONATE = process.env.EXPONATE ?? '/tmp/exponate', GUETE = Number(process.env.GUETE ?? 1);
// Lichtbild mit 36 Punkten je Meter: Schatten von Tischbeinen, Regalböden und Kabeln werden so scharf wie die Möbel selbst
const PX = 36, GROB = 4;
/** Grundhelligkeit der Texturen, für den Rückwurf */
const TEXTON = { holz: 0.42, putz: 0.62, stein: 0.5, ziegel: 0.6, fliese: 0.75, loch: 0.6, stoff: 0.7, teppich: 0.55, diele: 0.35, schiefer: 0.3, spielteppich: 0.05 };

/** Farbe des Oberlichts: passt zur Lichtfarbe des Raums, damit nicht warmes und kaltes Licht nebeneinander stehen */
const HIMMEL = { ferrum: [1.08, 0.97, 0.84], agentdock: [0.88, 0.96, 1.08], orbit: [0.86, 0.94, 1.1], server: [0.88, 0.97, 1.07], countdown: [1.08, 0.97, 0.82], ml: [1.05, 0.98, 0.88], cvp: [1.1, 0.96, 0.8], befund: [1.04, 0.98, 0.9] };

const streu = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Weiches Rauschen von 0 bis 1 */
function wolke(x, y) { const i = Math.floor(x), k = Math.floor(y), u = x - i, v = y - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (streu(i, k) * (1 - a) + streu(i + 1, k) * a) * (1 - b) + (streu(i, k + 1) * (1 - a) + streu(i + 1, k + 1) * a) * b; }
/**
 * Gebrauchsspuren als Faktor auf die Helligkeit: Schmutz am Wandfuss und in den Ecken, blasse Flecken am Boden,
 * blank gelaufener Weg vom Eingang zum Exponat. Bewusst schwach, damit nichts verwahrlost wirkt.
 */
function spuren([x, y, z], n) {
  if (n[1] < -0.5) return 1;
  if (n[1] > 0.5) {
    const rand = Math.min(B - Math.abs(x), T + z), fleck = wolke(x * 1.1 + 9, z * 1.1) * 0.6 + wolke(x * 3.7, z * 3.7 + 5) * 0.4, weg = Math.exp(-((x * 0.55) ** 2)) * Math.min(1, Math.max(0, (6.5 + z) / 3));
    return 1 - 0.2 * Math.exp(-rand / 0.16) * (0.5 + fleck) - 0.09 * (fleck - 0.5) + 0.05 * weg * fleck;
  }
  const u = Math.abs(n[0]) > 0.5 ? z : x, ecke = Math.abs(n[0]) > 0.5 ? T + z : B - Math.abs(x), fleck = wolke(u * 2.3 + 31, y * 2.3) * 0.6 + wolke(u * 8 + 3, y * 5) * 0.4;
  return 1 - 0.24 * Math.exp(-y / 0.22) * (0.35 + fleck) - 0.1 * Math.exp(-ecke / 0.12) * fleck - 0.05 * (fleck - 0.5);
}

if (isMainThread) {
  mkdirSync(AUS, { recursive: true });
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(RAEUME);
  const offen = [...ids];
  await Promise.all(Array.from({ length: Math.min(cpus().length, ids.length) }, async () => {
    for (let id; (id = offen.shift());) await new Promise((ok, fehler) => {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: id });
      w.on('message', (m) => console.log(m)); w.on('error', fehler); w.on('exit', ok);
    });
  }));
} else backen(workerData);

function backen(id) {
  const start = Date.now(), r = RAEUME[id](), rnd = zufall(4711), farbe = new THREE.Color();
  r.pflanzen.forEach((p, i) => pflanzen(r, p, i + 3 + id.length));
  const linear = (ton, k = 1) => { farbe.set(ton); return [farbe.r * k, farbe.g * k, farbe.b * k]; };
  const tri = [], albedo = [];
  const dreieck = (p, a) => { tri.push(...p); albedo.push(...a); };
  const viereck = (a, b, c, d, f) => { dreieck([...a, ...b, ...c], f); dreieck([...a, ...c, ...d], f); };
  // Hülle
  const h = r.huelle, X = B - 0.02, Zh = -T + 0.02, Zv = -0.6, baender = (l, f) => { let y = 0; for (const b of l) { f(y, b.bis, linear(b.ton, TEXTON[b.stoff])); y = b.bis; } };
  baender(h.hinten ?? h.wand, (a, b, f) => viereck([-X, a, Zh], [X, a, Zh], [X, b, Zh], [-X, b, Zh], f));
  for (const s of [-X, X]) baender(h.wand, (a, b, f) => viereck([s, a, Zh], [s, a, Zv], [s, b, Zv], [s, b, Zh], f));
  const fb = h.boden ? linear(h.boden.ton, TEXTON[h.boden.stoff]) : [0.08, 0.09, 0.1], fd = linear(h.decke.ton, TEXTON[h.decke.stoff]), O = OBERLICHT;
  viereck([-X, 0, Zh], [X, 0, Zh], [X, 0, 0], [-X, 0, 0], fb);
  const decke = (x0, x1, z0, z1) => viereck([x0, H, z0], [x1, H, z0], [x1, H, z1], [x0, H, z1], fd);
  const hell = id !== 'umbra';
  if (hell) { decke(-X, X, Zh, O.z0); decke(-X, X, O.z1, Zv); decke(-X, -O.x, O.z0, O.z1); decke(O.x, X, O.z0, O.z1); } else decke(-X, X, Zh, Zv);
  viereck([-X, 5.4, Zv], [X, 5.4, Zv], [X, H, Zv], [-X, H, Zv], [0.5, 0.48, 0.44]);
  // Bauteile des Raums
  for (const [stoff, t] of r.teile) { if (stoff === 'glimm' || stoff === 'glas') continue; const k = TEXTON[stoff] ?? 1; for (let i = 0; i < t.idx.length; i += 3) { const p = []; for (let j = 0; j < 3; j++) { const v = t.idx[i + j] * 3; p.push(t.pos[v], t.pos[v + 1], t.pos[v + 2]); } const v = t.idx[i] * 3; dreieck(p, [t.ton[v] * k, t.ton[v + 1] * k, t.ton[v + 2] * k]); } }
  if (r.bank) { const g = quader(0.45, 0.45, 1.8).toNonIndexed().attributes.position.array; for (let i = 0; i < g.length; i += 9) dreieck(Array.from(g.subarray(i, i + 9)).map((v, k) => v + [r.bank.x, 0.24, r.bank.z][k % 3]), [0.3, 0.22, 0.15]); }
  // Exponat
  let ex = null;
  if (existsSync(`${EXPONATE}/${id}.tri`)) {
    const b = readFileSync(`${EXPONATE}/${id}.tri`), f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); ex = JSON.parse(readFileSync(`${EXPONATE}/${id}.json`, 'utf8'));
    for (let i = 0; i < f.length; i += 9) dreieck(Array.from(f.subarray(i, i + 9)), [0.32, 0.3, 0.28]);
  } else parentPort.postMessage(`${id}: kein Exponat unter ${EXPONATE}, Raum wird leer gerechnet`);
  
  // Lichter; `nurRueckwurf`: rechnet die Ausstellung selbst
  const L = r.lichter.map((l) => ({ ...l }));
  if (hell) L.push({ art: 'flaeche', pos: [0, H - 0.03, (O.z0 + O.z1) / 2], u: [O.x, 0, 0], v: [0, 0, (O.z1 - O.z0) / 2], n: [0, -1, 0], ton: HIMMEL[id] ?? [0.97, 0.98, 1], staerke: 3.6 });
  if (ex?.light) L.push({ art: 'strahler', pos: ex.light.pos, ziel: ex.light.target, ton: linear(ex.light.color?.startsWith?.('#') && ex.light.color.length === 7 ? ex.light.color : '#ffffff'), staerke: ex.light.intensity * 0.9, winkel: ex.light.angle, rand: 0.6, nurRueckwurf: true });
  // Gesamthelligkeit: Räume mit dunklen Wänden schlucken viel Licht und bekommen mehr. Helle Räume bleiben etwas ruhiger,
  // damit das Ausstellungsstück im Hauptlicht (src/engine.ts) klar heller ist als die Wand dahinter
  const kraft = { umr: 1.6, ferrum: 2.35, agentdock: 2.5, orbit: 3.6, server: 1.85, countdown: 1.5, ml: 1.5, cvp: 1.9, befund: 1.45, umbra: 2.3 }[id] ?? 1.6;
  for (const l of L) if (!l.nurRueckwurf) l.staerke *= kraft;
  const HALLE = [0.3, 0.27, 0.23];
  const { direkt, umgebung, deckeln, neigung } = rechner(Float32Array.from(tri), Float32Array.from(albedo), L, {
    rnd, sonne: (x, z) => hell && Math.abs(x) < O.x + 0.8 && z > O.z0 && z < O.z1, himmel: (_x, _y, dz) => dz > 0 ? HALLE : null,
    grund: hell ? [0.24, 0.23, 0.22] : [0.07, 0.06, 0.055]
  });

  // ---------- Hülle ----------
  const D = T - 0.62, bw = Math.round(2 * B * PX), bt = Math.round(D * PX), bh = Math.round(H * PX), g = 2;
  const flaechen = {
    boden: { x: 0, y: 0, w: bw, h: bt, p: (u, v) => [(u - 0.5) * 2 * X, 0.02, Zv - 0.02 - v * D], n: [0, 1, 0] },
    decke: { x: bw + g, y: 0, w: bw, h: bt, p: (u, v) => [(u - 0.5) * 2 * X, H - 0.03, Zv - 0.02 - v * D], n: [0, -1, 0] },
    hinten: { x: 2 * (bw + g), y: 0, w: bw, h: bh, p: (u, v) => [(u - 0.5) * 2 * X, v * (H - 0.02) + 0.01, Zh + 0.09], n: [0, 0, 1] },
    links: { x: 0, y: bt + g, w: bt, h: bh, p: (u, v) => [-X + 0.09, v * (H - 0.02) + 0.01, Zv - 0.02 - u * D], n: [1, 0, 0] },
    rechts: { x: bt + g, y: bt + g, w: bt, h: bh, p: (u, v) => [X - 0.09, v * (H - 0.02) + 0.01, Zv - 0.02 - u * D], n: [-1, 0, 0] }
  };
  const W = 3 * bw + 2 * g, HH = bt + g + bh, bild = new Float32Array(W * HH * 4), richtung = new Float32Array(W * HH * 2), o = [0, 0, 0, 0], e = [0, 0, 0], vek = [0, 0, 0];
  const nU = Math.max(12, Math.round(190 * GUETE)), nD = Math.max(2, Math.round(20 * GUETE)), nE = Math.max(12, Math.round(110 * GUETE));
  for (const f of Object.values(flaechen)) {
    const gw = Math.ceil(f.w / GROB) + 1, gh = Math.ceil(f.h / GROB) + 1; let grob = new Float32Array(gw * gh * 4), grobV = new Float32Array(gw * gh * 3);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const p = f.p(Math.min(0.999, Math.max(0.001, i / (gw - 1))), Math.min(0.999, Math.max(0.001, j / (gh - 1)))); vek.fill(0); umgebung(...p, ...f.n, nU, o, vek); grob.set(o, (j * gw + i) * 4); grobV.set(vek, (j * gw + i) * 3); }
    grobV = weich(weich(weich(grobV, gw, gh), gw, gh), gw, gh);
    // Rest-Rauschen glätten; Kanten (grosse Sprünge) bleiben stehen
    for (let lauf = 0; lauf < 4; lauf++) { const neu = new Float32Array(grob); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) for (let c = 0; c < 4; c++) { const m = grob[(j * gw + i) * 4 + c]; let s = 0, w = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const q = grob[(Math.min(gh - 1, Math.max(0, j + y)) * gw + Math.min(gw - 1, Math.max(0, i + x))) * 4 + c], k = Math.exp(-(((q - m) / (0.25 * m + 0.02)) ** 2)) * (x || y ? 0.7 : 1); s += q * k; w += k; } neu[(j * gw + i) * 4 + c] = s / w; } grob = neu; }
    for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
      const u = (i + 0.5) / f.w, v = (j + 0.5) / f.h, p = f.p(u, v); vek.fill(0); direkt(...p, ...f.n, nD, e, vek);
      const gx = u * (gw - 1), gy = v * (gh - 1), a = Math.min(gw - 2, Math.floor(gx)), b = Math.min(gh - 2, Math.floor(gy)), s = gx - a, t = gy - b, q = ((f.y + j) * W + f.x + i) * 4;
      for (let c = 0; c < 4; c++) { const G = (x, y) => grob[((b + y) * gw + a + x) * 4 + c]; bild[q + c] = (G(0, 0) * (1 - s) + G(1, 0) * s) * (1 - t) + (G(0, 1) * (1 - s) + G(1, 1) * s) * t + (c < 3 ? e[c] : 0); }
      for (let c = 0; c < 3; c++) { const G = (x, y) => grobV[((b + y) * gw + a + x) * 3 + c]; vek[c] += (G(0, 0) * (1 - s) + G(1, 0) * s) * (1 - t) + (G(0, 1) * (1 - s) + G(1, 1) * s) * t; }
      richtung.set(neigung(vek, f.n), q / 2);
      deckeln(bild, q);
      const spur = spuren(p, f.n); for (let c = 0; c < 3; c++) bild[q + c] *= spur;
    }
  }
  // ---------- Bauteile ----------
  const fertig = [];
  for (const [stoff, t] of [...r.teile].sort(([a], [b]) => a < b ? -1 : 1)) {
    const n = t.pos.length / 3, licht = new Float32Array(n * 4);
    if (stoff !== 'glimm' && stoff !== 'glas') {
      const da = new Map();
      for (let i = 0; i < n; i++) { const p = [t.pos[i * 3], t.pos[i * 3 + 1], t.pos[i * 3 + 2]], m = [t.nor[i * 3], t.nor[i * 3 + 1], t.nor[i * 3 + 2]], k = `${p.map((v) => Math.round(v * 40))}|${m.map((v) => Math.round(v * 4))}`; const alt = da.get(k); if (alt !== undefined) { licht.copyWithin(i * 4, alt * 4, alt * 4 + 4); continue; } const auswerten = (s, n) => { const q = p.map((v, a) => v + s * m[a] * 0.012), mm = m.map((v) => v * s); direkt(...q, ...mm, Math.max(2, nD >> 1), e); umgebung(...q, ...mm, n, o); return [o[0] + e[0], o[1] + e[1], o[2] + e[2], o[3]]; };
        // Blätter lassen Licht durch: ein Teil kommt von der Rückseite
        if (stoff === 'blatt') { const a = auswerten(1, nE >> 1), b = auswerten(-1, nE >> 1); licht.set(a.map((v, i) => i < 3 ? v * 0.68 + b[i] * 0.32 : Math.max(v, b[i])), i * 4); } else licht.set(auswerten(1, nE), i * 4);
        deckeln(licht, i * 4); da.set(k, i); }
    }
    fertig.push({ stoff, t, n, licht });
  }
  // Bilder und Bildschirme: Licht an den vier Ecken, etwas nach innen und vor die Fläche gerückt
  const bilder = (r.bilder ?? []).map((b) => {
    const [ol, or, ul] = b.ecken, a = or.map((v, i) => v - ol[i]), c = ul.map((v, i) => v - ol[i]), m = [c[1] * a[2] - c[2] * a[1], c[2] * a[0] - c[0] * a[2], c[0] * a[1] - c[1] * a[0]], l = Math.hypot(...m);
    const mitte = [0, 1, 2].map((i) => b.ecken.reduce((s, e) => s + e[i], 0) / 4), licht = [];
    for (const p of b.ecken) { const q = p.map((v, i) => v + (mitte[i] - v) * 0.15 + m[i] / l * 0.05); direkt(...q, ...m.map((v) => v / l), nD, e); umgebung(...q, ...m.map((v) => v / l), nU, o); licht.push(o[0] + e[0], o[1] + e[1], o[2] + e[2], o[3]); deckeln(licht, licht.length - 4); }
    return { nr: b.nr, an: b.an ? 1 : 0, e: b.ecken.flat().map((v) => +v.toFixed(3)), l: licht.map((v) => +v.toFixed(3)) };
  });
  // Belegter Boden im Raster von 25 cm (48 x 44 Felder ab x = -6, z = 0 nach hinten): für Infotafel und freies Gehen
  const feld = new Uint8Array(48 * 44);
  const belegt = (x, y, z) => { if (y > 0.12 && y < 1.7) { const i = Math.floor((x + B) * 4), k = Math.floor(-z * 4); if (i >= 0 && i < 48 && k >= 0 && k < 44) feld[k * 48 + i] = 1; } };
  for (const t of r.teile.values()) for (let i = 0; i < t.idx.length; i += 3) for (const [a, b, c] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5], [0.34, 0.33, 0.33]]) belegt(...[0, 1, 2].map((q) => t.pos[t.idx[i] * 3 + q] * a + t.pos[t.idx[i + 1] * 3 + q] * b + t.pos[t.idx[i + 2] * 3 + q] * c));
  if (r.bank) for (let z = -0.85; z < 0.9; z += 0.2) for (const x of [-0.18, 0.18]) belegt(r.bank.x + x, 0.4, r.bank.z + z);
  // ---------- Schreiben ----------
  const sortiert = Float32Array.from(bild.filter((_, i) => i % 4 < 3)).sort(), max = Math.max(1, sortiert[Math.floor(sortiert.length * 0.997)] * 1.05);
  const roh = Buffer.alloc(W * HH * 2 * 3);
  // Untere Hälfte: Grün = wie frei die Stelle liegt, Rot und Blau = Neigung des Lichts
  for (let i = 0; i < W * HH; i++) { for (let c = 0; c < 3; c++) roh[i * 3 + c] = wurzel(bild[i * 4 + c], max); const j = (W * HH + i) * 3; roh[j] = Math.round(255 * richtung[i * 2]); roh[j + 1] = Math.round(255 * Math.min(1, bild[i * 4 + 3])); roh[j + 2] = Math.round(255 * richtung[i * 2 + 1]); }
  const tmp = `${tmpdir()}/nexus-licht-${id}.rgb`; writeFileSync(tmp, roh);
  execFileSync('python3', ['-c', `from PIL import Image;Image.frombytes('RGB',(${W},${HH * 2}),open('${tmp}','rb').read()).save('${AUS}${id}.webp',quality=90,method=6)`]);
  const kopf = { max: +max.toFixed(3), atlas: { w: W, h: HH * 2, felder: Object.fromEntries(Object.entries(flaechen).map(([k, f]) => [k, [f.x, f.y, f.w, f.h]])) }, huelle: h, bank: r.bank, bilder, belegt: feld.join('') };
  parentPort.postMessage(`${id}: ${schreiben(`${AUS}${id}.pack`, kopf, fertig, max)}, Licht bis ${max.toFixed(1)}, ${((Date.now() - start) / 1000).toFixed(0)} s`);
}
