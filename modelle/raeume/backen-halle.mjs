#!/usr/bin/env node
// Rechnet das Licht der Halle vor: public/raeume/halle.webp (Boden, Decke, Wände), halle.pack (Ausbau) und
// die Stücke mit eigener Datei (Pflanztröge, Sitzinseln, Vitrine).      node modelle/raeume/backen-halle.mjs      (GUETE=0.3 für Probeläufe,
// NUR=troege rechnet nur diese Stücke neu)
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import * as THREE from 'three';
import { THEMES } from '../../src/world/themes.ts';
import { HALLE, STUECKE, halle, raumLage, stuecke, troege } from './halle.mjs';
import { rechner } from './licht.mjs';
import { schreiben, weich, wurzel } from './packen.mjs';
import { zufall } from './werkzeug.mjs';

const AUS = process.env.ZIEL ?? fileURLToPath(new URL('../../public/raeume/', import.meta.url)), GUETE = Number(process.env.GUETE ?? 1), NUR_TROEGE = process.env.NUR === 'troege';
const { x: X, z0: Z0, z1: Z1, h: H, tor, schlitz } = HALLE, PX = 20, GROB = 5, L = Z0 - Z1, g = 2;
const bl = L * PX, bq = 2 * X * PX, bh = Math.round(H * PX);
/** Lichtbild: x läuft durch die Halle (Eingang links); Reihenfolge wie im Shader (src/world/interior.ts) */
const FELDER = {
  boden: { x: 0, y: 0, w: bl, h: bq, p: (u, v) => [(v - 0.5) * 2 * X, 0.03, Z0 - u * L], n: [0, 1, 0] },
  decke: { x: 0, y: bq + g, w: bl, h: bq, p: (u, v) => [(v - 0.5) * 2 * X, H - 0.03, Z0 - u * L], n: [0, -1, 0] },
  links: { x: 0, y: 2 * (bq + g), w: bl, h: bh, p: (u, v) => [-X + 0.08, 0.02 + v * (H - 0.04), Z0 - u * L], n: [1, 0, 0] },
  rechts: { x: 0, y: 2 * (bq + g) + bh + g, w: bl, h: bh, p: (u, v) => [X - 0.08, 0.02 + v * (H - 0.04), Z0 - u * L], n: [-1, 0, 0] },
  ende: { x: bl + g, y: 0, w: bq, h: bh, p: (u, v) => [(u - 0.5) * 2 * X, 0.02 + v * (H - 0.04), Z1 + 0.03], n: [0, 0, 1] }
};
const W = bl + g + bq, HH = 2 * (bq + g) + 2 * bh + g, MAX = 3.1;

function szene(samen) {
  const farbe = new THREE.Color(), linear = (t, k = 1) => { farbe.set(t); return [farbe.r * k, farbe.g * k, farbe.b * k]; };
  const tri = [], alb = [], drei = (p, a) => { tri.push(...p); alb.push(...a); }, vier = (a, b, c, d, f) => { drei([...a, ...b, ...c], f); drei([...a, ...c, ...d], f); };
  const wand = [0.6, 0.55, 0.47], boden = [0.27, 0.19, 0.13], holz = [0.4, 0.27, 0.15], lichter = [];
  vier([-X, 0, Z0], [X, 0, Z0], [X, 0, Z1], [-X, 0, Z1], boden);
  for (const s of [-1, 1]) vier([s * X, H, Z0], [s * schlitz, H, Z0], [s * schlitz, H, Z1], [s * X, H, Z1], wand);
  vier([-X, 0, Z1], [X, 0, Z1], [X, H, Z1], [-X, H, Z1], wand);
  for (const s of [-1, 1]) vier([s * X, 0, Z0], [s * 3.3, 0, Z0], [s * 3.3, H, Z0], [s * X, H, Z0], wand);
  vier([-3.3, 7.5, Z0], [3.3, 7.5, Z0], [3.3, H, Z0], [-3.3, H, Z0], wand);
  for (const s of [-1, 1]) {
    let c = Z0; const st = (a, b, y0, y1, f = wand) => { if (a - b > 0.01) vier([s * X, y0, a], [s * X, y0, b], [s * X, y1, b], [s * X, y1, a], f); };
    for (let i = 0; i < HALLE.raeume; i++) { const r = raumLage(i); if (r.seite !== s) continue; st(c, r.z + 6, 0, 3.44, holz); st(c, r.z + 6, 3.44, H); st(r.z + 6, r.z - 6, tor, H); c = r.z - 6; }
    st(c, Z1, 0, 3.44, holz); st(c, Z1, 3.44, H);
  }
  // Deckenbalken wie in der Ausstellung
  for (let z = Z0 - 1.75; z > Z1 + 1; z -= 3.5) { const b = new THREE.BoxGeometry(2 * X, 0.32, 0.18).translate(0, H - 0.16, z).toNonIndexed().attributes.position.array; for (let i = 0; i < b.length; i += 9) drei(Array.from(b.subarray(i, i + 9)), holz); }
  const ausbau = halle();
  const dazu = (raum, m) => {
    const v = new THREE.Vector3();
    for (const [stoff, t] of raum.teile) { if (stoff === 'glimm' || stoff === 'glas') continue; for (let i = 0; i < t.idx.length; i += 3) { const p = []; for (let j = 0; j < 3; j++) { const q = t.idx[i + j] * 3; v.set(t.pos[q], t.pos[q + 1], t.pos[q + 2]).applyMatrix4(m); p.push(v.x, v.y, v.z); } const q = t.idx[i] * 3; drei(p, [t.ton[q] * 0.7, t.ton[q + 1] * 0.7, t.ton[q + 2] * 0.7]); } }
    for (const l of raum.lichter) { const pos = v.set(...l.pos).applyMatrix4(m).toArray(), e = { ...l, pos }; if (l.ziel) e.ziel = v.set(...l.ziel).applyMatrix4(m).toArray(); lichter.push(e); }
  };
  dazu(ausbau, new THREE.Matrix4());
  const lage = (t) => new THREE.Matrix4().makeRotationY(t.ry).setPosition(t.x, 0, t.z), T = stuecke(Object.values(THEMES).map((t) => `#${t.color.toString(16).padStart(6, '0')}`));
  troege().forEach((t, i) => dazu(T[t.art ?? i % 2], lage(t)));
  // Oberlicht in Abschnitten, Tageslicht durch das Portal, Pendelleuchten, farbiger Schein aus den Räumen
  const n = 32; for (let i = 0; i < n; i++) lichter.push({ art: 'flaeche', pos: [0, H - 0.05, Z0 - (i + 0.5) * L / n], u: [schlitz, 0, 0], v: [0, 0, L / n / 2], n: [0, -1, 0], ton: [0.97, 0.98, 1], staerke: 1.7 });
  lichter.push({ art: 'flaeche', pos: [0, 3.6, Z0 - 0.02], u: [3.2, 0, 0], v: [0, 3.5, 0], n: [0, 0, -1], ton: [0.95, 0.98, 1.05], staerke: 1.3 });
  for (let z = Z0 - 17.5; z > Z1 + 2; z -= 7) for (const s of [-1, 1]) lichter.push({ art: 'lampe', pos: [s * 2.7, H - 2.94, z], ton: linear('#ffdcb4'), staerke: 2, r: 0.15 });
  // Schriftzug an der Stirnwand: zwei Strahler von der Decke
  for (const s of [-1, 1]) lichter.push({ art: 'strahler', pos: [s * 2.4, H - 0.6, Z1 + 5], ziel: [s * 1.6, 3.7, Z1], ton: linear('#ffe6c8'), staerke: 150, winkel: 0.42, rand: 1 });
  const ids = Object.keys(THEMES);
  for (let i = 0; i < HALLE.raeume; i++) { const { seite, z } = raumLage(i), c = linear(THEMES[ids[i]].color), k = ids[i] === 'umbra' ? 0.15 : 0.7; lichter.push({ art: 'flaeche', pos: [seite * (X - 0.02), 2.7, z], u: [0, 0, 5.8], v: [0, 2.6, 0], n: [-seite, 0, 0], ton: c.map((v) => 0.22 + 0.78 * v), staerke: k }); }
  return { ausbau, T, lage, R: rechner(Float32Array.from(tri), Float32Array.from(alb), lichter, { rnd: zufall(samen), sonne: (x) => Math.abs(x) < schlitz + 0.15, himmel: () => null, grund: [0.26, 0.245, 0.225] }) };
}

const nU = Math.max(12, Math.round(260 * GUETE)), nD = Math.max(2, Math.round(8 * GUETE)), nE = Math.max(12, Math.round(130 * GUETE));
/** Licht je Punkt eines Teils in der Lage m */
function punktlicht(R, t, stoff, m) {
  const n = t.pos.length / 3, aus = new Float32Array(n * 4), o = [0, 0, 0, 0], e = [0, 0, 0], v = new THREE.Vector3(), da = new Map();
  if (stoff === 'glimm') return aus;
  const wert = (p, q, s, k) => { const a = p.map((x, i) => x + q[i] * s * 0.012), b = q.map((x) => x * s); R.direkt(...a, ...b, nD, e); R.umgebung(...a, ...b, k, o); return [o[0] + e[0], o[1] + e[1], o[2] + e[2], o[3]]; };
  for (let i = 0; i < n; i++) {
    const p = v.set(t.pos[i * 3], t.pos[i * 3 + 1], t.pos[i * 3 + 2]).applyMatrix4(m).toArray(), q = v.set(t.nor[i * 3], t.nor[i * 3 + 1], t.nor[i * 3 + 2]).transformDirection(m).toArray();
    const key = p.map((x) => Math.round(x * 40)) + '|' + q.map((x) => Math.round(x * 4)), alt = da.get(key); if (alt !== undefined) { aus.copyWithin(i * 4, alt * 4, alt * 4 + 4); continue; }
    if (stoff === 'blatt') { const a = wert(p, q, 1, nE >> 1), b = wert(p, q, -1, nE >> 1); aus.set(a.map((x, c) => c < 3 ? x * 0.68 + b[c] * 0.32 : Math.max(x, b[c])), i * 4); } else aus.set(wert(p, q, 1, nE), i * 4);
    R.deckeln(aus, i * 4); da.set(key, i);
  }
  return aus;
}

if (isMainThread) {
  const start = Date.now(), N = 4, ids = NUR_TROEGE ? STUECKE : ['halle', ...STUECKE], bild = new Float32Array(new SharedArrayBuffer(W * HH * 16)), richtung = new Float32Array(new SharedArrayBuffer(W * HH * 8));
  const teile = await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, f) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { i, N, bild, richtung } }); let r; w.on('message', (m) => { r = m; }); w.on('error', f); w.on('exit', () => ok(r)); })));
  if (!NUR_TROEGE) {
    const roh = Buffer.alloc(W * HH * 6);
    for (let i = 0; i < W * HH; i++) { for (let c = 0; c < 3; c++) roh[i * 3 + c] = wurzel(bild[i * 4 + c], MAX); const j = (W * HH + i) * 3; roh[j] = Math.round(255 * richtung[i * 2]); roh[j + 1] = Math.round(255 * Math.min(1, bild[i * 4 + 3])); roh[j + 2] = Math.round(255 * richtung[i * 2 + 1]); }
    const tmp = `${tmpdir()}/nexus-licht-halle.rgb`; writeFileSync(tmp, roh);
    execFileSync('python3', ['-c', `from PIL import Image;Image.frombytes('RGB',(${W},${HH * 2}),open('${tmp}','rb').read()).save('${AUS}halle.webp',quality=90,method=6)`]);
  }
  const atlas = { w: W, h: HH * 2, felder: Object.fromEntries(Object.entries(FELDER).map(([k, f]) => [k, [f.x, f.y, f.w, f.h]])) };
  const alle = teile.flat();
  for (const id of ids) console.log(id, schreiben(`${AUS}${id}.pack`, { max: MAX, atlas, bilder: [], belegt: '' }, alle.filter((t) => t.id === id), MAX));
  console.log(`Halle fertig in ${((Date.now() - start) / 1000).toFixed(0)} s`);
} else {
  const { i: nr, N, bild, richtung } = workerData, { ausbau, T, lage, R } = szene(4711 + nr), o = [0, 0, 0, 0], e = [0, 0, 0], vek = [0, 0, 0];
  // Das Bild teilen sich die Rechner in Streifen quer zum Gang; an den Grenzen rechnen beide dieselben Stützpunkte
  for (const f of NUR_TROEGE ? [] : Object.values(FELDER)) {
    const gw = Math.ceil(f.w / GROB) + 1, gh = Math.ceil(f.h / GROB) + 1, a0 = Math.floor(f.w * nr / N), a1 = Math.floor(f.w * (nr + 1) / N), i0 = Math.max(0, Math.floor(a0 / f.w * (gw - 1)) - 4), i1 = Math.min(gw - 1, Math.ceil(a1 / f.w * (gw - 1)) + 4);
    let grob = new Float32Array(gw * gh * 4), grobV = new Float32Array(gw * gh * 3); const zf = (i, j) => (j * gw + i) * 4;
    for (let j = 0; j < gh; j++) for (let i = i0; i <= i1; i++) { vek.fill(0); R.umgebung(...f.p(Math.min(0.999, Math.max(0.001, i / (gw - 1))), Math.min(0.997, Math.max(0.003, j / (gh - 1)))), ...f.n, nU, o, vek); grob.set(o, zf(i, j)); grobV.set(vek, (j * gw + i) * 3); }
    for (let k = 0; k < 3; k++) grobV = weich(grobV, gw, gh, i0, i1);
    for (let lauf = 0; lauf < 4; lauf++) { const neu = new Float32Array(grob); for (let j = 0; j < gh; j++) for (let i = i0; i <= i1; i++) for (let c = 0; c < 4; c++) { const m = grob[zf(i, j) + c]; let s = 0, w = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const q = grob[zf(Math.min(i1, Math.max(i0, i + x)), Math.min(gh - 1, Math.max(0, j + y))) + c], k = Math.exp(-(((q - m) / (0.25 * m + 0.02)) ** 2)) * (x || y ? 0.7 : 1); s += q * k; w += k; } neu[zf(i, j) + c] = s / w; } grob = neu; }
    for (let j = 0; j < f.h; j++) for (let i = a0; i < a1; i++) {
      const u = (i + 0.5) / f.w, v = (j + 0.5) / f.h; vek.fill(0); R.direkt(...f.p(u, v), ...f.n, nD, e, vek);
      const gx = u * (gw - 1), gy = v * (gh - 1), a = Math.min(gw - 2, Math.floor(gx)), b = Math.min(gh - 2, Math.floor(gy)), s = gx - a, t = gy - b, q = ((f.y + j) * W + f.x + i) * 4;
      for (let c = 0; c < 4; c++) bild[q + c] = (grob[zf(a, b) + c] * (1 - s) + grob[zf(a + 1, b) + c] * s) * (1 - t) + (grob[zf(a, b + 1) + c] * (1 - s) + grob[zf(a + 1, b + 1) + c] * s) * t + (c < 3 ? e[c] : 0);
      for (let c = 0; c < 3; c++) { const G = (x, y) => grobV[((b + y) * gw + a + x) * 3 + c]; vek[c] += (G(0, 0) * (1 - s) + G(1, 0) * s) * (1 - t) + (G(0, 1) * (1 - s) + G(1, 1) * s) * t; }
      richtung.set(R.neigung(vek, f.n), q / 2);
      R.deckeln(bild, q);
    }
  }
  const aus = [], teil = (id, raum, m) => { for (const [stoff, t] of raum.teile) aus.push({ id, stoff, t, n: t.pos.length / 3, licht: punktlicht(R, t, stoff, m) }); };
  // Tröge an einem mittleren Wandstück und Inseln an einem mittleren Standort rechnen; das Ergebnis gilt für alle Standorte
  const orte = [{ x: -X, ry: Math.PI / 2, z: -35 }, { x: -X, ry: Math.PI / 2, z: -35 }, { x: 2.95, ry: 0, z: -38.5 }, { x: -2.95, ry: 0, z: -45.5 }, { x: 0, ry: 0, z: Z1 }];
  if (nr === 0 && !NUR_TROEGE) teil('halle', ausbau, new THREE.Matrix4());
  STUECKE.forEach((id, i) => { if ([1, 2, 3, 3, 1][i] === nr) teil(id, T[i], lage(orte[i])); });
  parentPort.postMessage(aus);
}
