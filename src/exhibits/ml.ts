import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { box, canvasScreen, damp, light, mesh } from './kit';
import { button, el, note, readouts, row, segmented, slider } from '../ui/controls';
import { model } from '../world/models';
import { fitLinear, fitTree, leaves, mae, predictTree, type Node, type Row } from './tree';

// LB259: CO₂-Ausstoss von Ländern aus Kennzahlen schätzen. Auf dem Tisch stehen die echten Daten des Projekts als Punkte
// (Höhe = gemessener CO₂-Ausstoss). Drei Schritte erklären das Modell des Projekts (vier Merkmale, Tiefe 6): Länder ansehen,
// Ja-Nein-Fragen, ein Land schätzen. Die Fachansicht zeigt ein kleineres Modell mit zwei Merkmalen als Treppenlandschaft.
// Trainiert wird im Browser.

const TW = 4.4, TD = 2.6, TABLE_Y = 0.86, NX = 44, NZ = 26;
const CENTER = new THREE.Vector3(0, 0, -5.4);
/** Blickpunkt am Eingang des Raums; danach richten sich die Höhen der Schildchen */
const EYE = new THREE.Vector3(-1.5, 3.4, 1.3);
/** Meter je Megatonne */
const SCALE = 0.0026;
// Achsen logarithmisch: Einwohner in Tausend, BIP pro Kopf
const X0 = Math.log(220), X1 = Math.log(240000), Z0 = Math.log(420), Z1 = Math.log(60000);

type View = 'laender' | 'frage' | 'schaetzen' | 'fach';
/** `x` = zwei Merkmale der Fachansicht, `full` = Zeile mit den vier Merkmalen des Projekts */
interface Sample extends Row { land: string; year: number; fresh: boolean; full: Row }
interface DataFile { laender: string[]; neu: number[]; zeilen: number[][] }
const num = (v: number, digits = 1) => v.toLocaleString('de-CH', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const people = (k: number) => (k >= 1000 ? `${num(k / 1000, k < 10000 ? 1 : 0)} Mio.` : `${Math.round(k)}'000`);

/** Frage des Baums in Worten; Merkmale in der Reihenfolge von LB259 */
const ask = (n: Node) => [
  () => `Höchstens ${people(n.threshold!)} Einwohner?`,
  () => `BIP höchstens ${num(n.threshold! / 1000, 0)} Mrd. Dollar?`,
  () => `Energie pro Kopf höchstens ${(Math.round(n.threshold! / 100) * 100).toLocaleString('de-CH')} kWh?`,
  () => `Methan höchstens ${num(n.threshold!, 0)} Mt?`
][n.feature!]();

const landName = (s: Sample) => s.land.replace(' und Herzegowina', '');

export function createML(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();

  // ---------- Tisch ----------
  const top = mesh(box(TW + 0.3, 0.07, TD + 0.3), mats.blackMetal);
  top.position.set(CENTER.x, TABLE_Y - 0.036, CENTER.z);
  root.add(top);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(box(0.07, TABLE_Y - 0.07, 0.07), mats.blackMetal);
    leg.position.set(CENTER.x + sx * (TW / 2), (TABLE_Y - 0.07) / 2, CENTER.z + sz * (TD / 2));
    root.add(leg);
  }
  const stools = model('klasse/hocker', mats, {}, [[-1.7, 1.95, 0.2], [2.95, 0.5, 0.4], [-2.95, -0.4, 1.1]].map(([x, z, ry]) => new THREE.Matrix4().makeRotationY(ry).setPosition(CENTER.x + x, 0, CENTER.z + z)));
  if (stools) root.add(stools);

  /** Beschriftete Fläche: Achsen auf dem Tischrand, Tafel an der Wand */
  const label = (text: [string, string, string], w: number, x: number, z: number, ry: number) => {
    const c = canvasScreen(1600, 64), g = c.ctx;
    g.fillStyle = '#141517'; g.fillRect(0, 0, 1600, 64);
    g.fillStyle = '#d8d3ca'; g.font = '500 36px "IBM Plex Sans"';
    g.fillText(text[0], 14, 44);
    g.textAlign = 'center'; g.fillText(text[1], 800, 44);
    g.textAlign = 'right'; g.fillText(text[2], 1586, 44);
    c.tex.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.04), new THREE.MeshBasicMaterial({ map: c.tex, color: new THREE.Color(0.85, 0.85, 0.85) }));
    m.rotation.set(-Math.PI / 2, 0, ry);
    m.position.set(x, TABLE_Y + 0.003, z);
    root.add(m);
  };
  label([people(Math.exp(X0)), 'Einwohner', people(Math.exp(X1))], 3.2, CENTER.x, CENTER.z + TD / 2 + 0.078, 0);
  label(['reich', 'BIP pro Kopf', 'arm'], 2.5, CENTER.x - TW / 2 - 0.078, CENTER.z, -Math.PI / 2);

  // ---------- Schätzung des Modells als Landschaft aus Säulen ----------
  const cells = new THREE.InstancedMesh(new THREE.BoxGeometry(TW / NX, 1, TD / NZ).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0 }), NX * NZ);
  cells.castShadow = cells.receiveShadow = true;
  cells.frustumCulled = false;
  root.add(cells);
  const goal = new Float32Array(NX * NZ), now = new Float32Array(NX * NZ).fill(0.01);
  const LOW = new THREE.Color(0x2f4c5e), MID = new THREE.Color(0x587f74), HIGH = new THREE.Color(0xb98546);
  const col = new THREE.Color(), m4 = new THREE.Matrix4();
  const cellX = (i: number) => X0 + ((i + 0.5) / NX) * (X1 - X0), cellZ = (j: number) => Z0 + ((j + 0.5) / NZ) * (Z1 - Z0);
  const layCells = () => {
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, h = now[k];
      cells.setMatrixAt(k, m4.makeScale(1, h, 1).setPosition(CENTER.x - TW / 2 + ((i + 0.5) / NX) * TW, TABLE_Y, CENTER.z + TD / 2 - ((j + 0.5) / NZ) * TD));
      const v = Math.min(1, h / 0.75);
      cells.setColorAt(k, v < 0.35 ? col.lerpColors(LOW, MID, v / 0.35) : col.lerpColors(MID, HIGH, (v - 0.35) / 0.65));
    }
    cells.instanceMatrix.needsUpdate = true;
    if (cells.instanceColor) cells.instanceColor.needsUpdate = true;
  };
  layCells();

  // ---------- Daten ----------
  let samples: Sample[] = [], train: Sample[] = [], fresh: Sample[] = [];
  let dots: THREE.InstancedMesh | null = null;
  const spot = (s: Sample, out = new THREE.Vector3()) => out.set(
    CENTER.x - TW / 2 + ((Math.log(s.x[0]) - X0) / (X1 - X0)) * TW,
    TABLE_Y + 0.012 + s.y * SCALE,
    CENTER.z + TD / 2 - ((Math.log(s.x[1]) - Z0) / (Z1 - Z0)) * TD);
  const marker = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffe2a8 }));
  marker.visible = false;
  root.add(marker);

  // Tafel an der Wand: der gelernte Baum in Worten
  const BW = 1400, BH = 760;
  const board = canvasScreen(BW, BH);
  const bw = 5.4, bh = bw * BH / BW;
  const frame = mesh(box(bw + 0.14, bh + 0.14, 0.08), mats.blackMetal);
  frame.position.set(1.7, 4.2, -10.9);
  board.tex.generateMipmaps = true;
  board.tex.minFilter = THREE.LinearMipmapLinearFilter;
  board.tex.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: board.tex, color: new THREE.Color(0.8, 0.8, 0.8) }));
  face.position.set(1.7, 4.2, -10.855);
  root.add(frame, face);

  // ---------- Erklärung in drei Schritten: jedes Land einmal, mit seinem neusten Jahr ----------
  let view: View = 'laender', full: Node | null = null, lands: Sample[] = [], land = 0;
  let balls: THREE.InstancedMesh | null = null;
  const guide = new THREE.Group();
  root.add(guide);
  // Goldener Ring an einem Stab: So hoch schätzt das Modell
  const guess = new THREE.Group(), gold = new THREE.MeshBasicMaterial({ color: 0xffc766 });
  guess.add(new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 10, 40).rotateX(Math.PI / 2), gold));
  guess.visible = false;
  guide.add(guess);
  const buildGuide = () => {
    const p = new THREE.Vector3(), n = lands.length, ROW = 56;
    balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 20, 14), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0 }), n);
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 8).translate(0, 0.5, 0), mats.metal, n);
    balls.castShadow = stems.castShadow = true;
    // Alle Namen auf einem Bild, je Land ein aufgestelltes Schildchen
    const names = canvasScreen(512, ROW * n), g = names.ctx, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    names.tex.generateMipmaps = true;
    names.tex.minFilter = THREE.LinearMipmapLinearFilter;
    names.tex.anisotropy = 8;
    // Schildchen von vorn nach hinten setzen; wo zwei sich vom Eingang aus verdecken würden, rückt das hintere an einem Stab höher
    const h = 0.12, taken: { x: number; y: number; w: number; h: number }[] = [], lift = lands.map(() => 0);
    const widths = lands.map((s) => { g.font = '600 38px "IBM Plex Sans"'; return Math.min(500, g.measureText(landName(s)).width + 28); });
    const top = lands.map((s) => { spot(s, p); return p.clone().setY(Math.max(p.y, TABLE_Y + 0.05) + 0.07); });
    lands.map((_, i) => i).sort((a, b) => top[b].z - top[a].z).forEach((i) => {
      const q = top[i], k = 1 / (EYE.z - q.z), w = h * widths[i] / (ROW - 6) * k * 1.06;
      for (;; lift[i] += 0.02) {
        const box = { x: (q.x - EYE.x) * k, y: (q.y + lift[i] + h / 2 - EYE.y) * k, w, h: h * k * 1.15 };
        if (lift[i] < 1.2 && taken.some((t) => Math.abs(t.x - box.x) < (t.w + box.w) / 2 && Math.abs(t.y - box.y) < (t.h + box.h) / 2)) continue;
        taken.push(box);
        break;
      }
    });
    lands.forEach((s, i) => {
      spot(s, p);
      stems.setMatrixAt(i, m4.makeScale(1, Math.max(0.05, p.y - TABLE_Y) + (lift[i] ? lift[i] + 0.07 : 0), 1).setPosition(p.x, TABLE_Y, p.z));
      balls!.setMatrixAt(i, m4.makeTranslation(p.x, Math.max(p.y, TABLE_Y + 0.05), p.z));
      balls!.setColorAt(i, col.set(0xe9e4da));
      const w = widths[i];
      g.fillStyle = '#141b22'; g.beginPath(); g.roundRect(256 - w / 2, i * ROW + 3, w, ROW - 6, 10); g.fill();
      g.fillStyle = '#f3efe7'; g.textAlign = 'center'; g.fillText(landName(s), 256, i * ROW + 41);
      const half = h * w / (ROW - 6) / 2, y = top[i].y + lift[i], q = i * 4, tilt = 0.035;
      pos.push(p.x - half, y, p.z, p.x + half, y, p.z, p.x - half, y + h, p.z - tilt, p.x + half, y + h, p.z - tilt);
      const u = w / 1024, v = 1 - (i * ROW + 3) / (ROW * n), dv = (ROW - 6) / (ROW * n);
      uv.push(0.5 - u, v - dv, 0.5 + u, v - dv, 0.5 - u, v, 0.5 + u, v);
      idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
    });
    names.tex.needsUpdate = true;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    guide.add(stems, balls, new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: names.tex, transparent: true, alphaTest: 0.05, color: new THREE.Color(0.85, 0.85, 0.85) })));
  };
  const guessOf = (s: Sample) => predictTree(full!, s.full.x);
  /** Ansicht wechseln: Tisch, Farben der Kugeln und Tafel ziehen gemeinsam nach */
  const show = () => {
    if (!full || !balls) { drawBoard(); return; }
    const expert = view === 'fach', s = lands[land];
    guide.visible = !expert;
    if (dots) dots.visible = expert;
    marker.visible = expert && !!picked;
    for (let k = 0; k < goal.length; k++) goal[k] = expert ? terrain[k] : 0.008;
    moving = 1.6;
    lands.forEach((l, i) => balls!.setColorAt(i, col.set(view === 'frage' ? (l.full.x[full!.feature!] <= full!.threshold! ? 0x35a78f : 0xe0692e) : view === 'schaetzen' ? (i === land ? 0xffc766 : 0x77808a) : 0xe9e4da)));
    balls.instanceColor!.needsUpdate = true;
    guess.visible = view === 'schaetzen';
    spot({ ...s, y: guessOf(s) }, guess.position);
    drawBoard();
    onView();
  };
  let onView: () => void = () => {};
  const terrain = new Float32Array(NX * NZ);

  let kind: 'tree' | 'linear' = 'tree', depth = 3, tree: Node | null = null;
  let predict: (x: number[]) => number = () => 0;
  let failed = false, growing = 0, moving = 0, picked: Sample | null = null;
  let out: (k: string, v: string) => void = () => {};
  let setDepth: (v: number) => void = () => {};

  const drawGuide = (text: (s: string, x: number, y: number, size: number, color: string, weight?: number, align?: CanvasTextAlign) => void) => {
    const g = board.ctx, bright = '#f0ece4', soft = '#b9c6ce', yes = '#5fd0b6', no = '#ff9a63';
    if (view === 'laender') {
      text('Wie viel CO₂ stösst ein Land aus?', 56, 104, 60, bright, 600);
      [['Jede Kugel', 'ist ein Land. Je höher, desto mehr CO₂.'], ['Nach rechts', 'mehr Einwohner'], ['Nach hinten', 'mehr Wohlstand']].forEach(([a, b], i) => {
        text(a, 56, 204 + i * 66, 40, '#ffcf8a', 600); text(b, 330, 204 + i * 66, 40, soft);
      });
      text('Die Aufgabe: Das Modell soll den Ausstoss schätzen.', 56, 452, 42, bright, 600);
      text('Es kennt nur vier Zahlen über das Land:', 56, 512, 40, soft);
      ['Einwohner', 'BIP', 'Energie pro Kopf', 'Methan'].reduce((x, t) => {
        g.font = '600 38px "IBM Plex Sans"';
        const w = g.measureText(t).width + 52;
        g.fillStyle = '#24435a'; g.beginPath(); g.roundRect(x, 566, w, 84, 16); g.fill();
        text(t, x + 26, 621, 38, bright, 600);
        return x + w + 22;
      }, 56);
    } else if (view === 'frage') {
      text('Das Modell stellt Ja-Nein-Fragen', 56, 100, 54, bright, 600);
      g.fillStyle = '#24435a'; g.beginPath(); g.roundRect(56, 140, BW - 112, 108, 18); g.fill();
      text(`Erste Frage: ${ask(full!)}`, BW / 2, 210, 46, '#ffcf8a', 600, 'center');
      for (const [side, word, ink, x] of [[true, 'Ja', yes, 56], [false, 'Nein', no, 930]] as const) {
        const group = lands.filter((l) => l.full.x[full!.feature!] <= full!.threshold! === side), node = side ? full!.left! : full!.right!;
        text(`${word}: ${group.length} Länder`, x, 330, 46, ink, 600);
        text(`im Mittel ${num(node.value, 0)} Mt CO₂`, x, 384, 36, soft);
        const cols = side ? 2 : 1, rows = Math.ceil(group.length / cols);
        const size = side ? Math.min(32, 300 / rows) : 32;
        group.forEach((l, i) => text(l.land, x + Math.floor(i / rows) * 400, 436 + (i % rows) * (size + 2), size, bright));
      }
    } else {
      const s = lands[land], est = guessOf(s), top = Math.max(est, s.y, 1);
      text(`${s.land} ${s.year}`, 56, 96, 56, bright, 600);
      text(s.fresh ? 'im Training nie gesehen' : 'aus dem Training bekannt', BW - 56, 92, 34, s.fresh ? no : soft, 600, 'right');
      let n = full!, y = 172;
      while (n.left && n.right) {
        const ok = s.full.x[n.feature!] <= n.threshold!;
        text(ask(n), 56, y, 36, soft); text(ok ? 'Ja' : 'Nein', 960, y, 36, ok ? yes : no, 600);
        n = ok ? n.left : n.right; y += 54;
      }
      for (const [i, word, v, ink] of [[0, 'Geschätzt', est, '#ffc766'], [1, 'Gemessen', s.y, bright]] as const) {
        const by = 556 + i * 90;
        text(word, 56, by + 44, 42, ink, 600);
        g.fillStyle = ink; g.beginPath(); g.roundRect(300, by, Math.max(6, v / top * 760), 60, 8); g.fill();
        text(`${num(v, v < 10 ? 1 : 0)} Mt`, 320 + Math.max(6, v / top * 760), by + 44, 42, ink, 600);
      }
    }
  };
  const drawBoard = () => {
    const g = board.ctx;
    g.fillStyle = '#16212b'; g.fillRect(0, 0, BW, BH);
    const text = (s: string, x: number, y: number, size: number, color: string, weight = 400, align: CanvasTextAlign = 'left') => { g.font = `${weight} ${size}px "IBM Plex Sans"`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); };
    if (view !== 'fach' && full) { drawGuide(text); board.tex.needsUpdate = true; return; }
    text(kind === 'tree' ? `Entscheidungsbaum, Tiefe ${depth}` : 'Lineare Regression', 48, 74, 42, '#f0ece4', 600);
    text('Schätzung CO₂ in Megatonnen pro Jahr', BW - 48, 72, 26, '#9fb0bc', 400, 'right');
    if (!samples.length) { text(failed ? 'Daten konnten nicht geladen werden' : 'Daten werden geladen', 48, 160, 30, '#9fb0bc'); board.tex.needsUpdate = true; return; }
    if (kind === 'linear') {
      text('Eine einzige schiefe Ebene für alle Länder:', 48, 190, 32, '#c9d4da');
      text('CO₂ = a · Einwohner + b · BIP pro Kopf + c', 48, 262, 40, '#ffcf8a', 600);
      text('Kleine, arme Länder rutschen dabei unter null.', 48, 340, 30, '#9fb0bc');
    } else if (tree) {
      const walk = (n: Node, x: number, y: number, spread: number, level: number, tag: string) => {
        const split = !!(n.left && n.right), deeper = split && level === 3;
        if (split && !deeper) for (const [s, child, word] of [[-1, n.left!, 'ja'], [1, n.right!, 'nein']] as const) {
          g.strokeStyle = '#4d6474'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y + 34); g.lineTo(x + s * spread, y + 176 - 40); g.stroke();
          walk(child, x + s * spread, y + 176, spread / 2, level + 1, word);
        }
        const w = level === 3 ? 158 : level === 2 ? 300 : 330;
        g.fillStyle = split && !deeper ? '#22384a' : '#33524f';
        g.beginPath(); g.roundRect(x - w / 2, y - 38, w, 74, 12); g.fill();
        const label = split && !deeper
          ? (n.feature === 0 ? `Einwohner ≤ ${people(n.threshold!)}` : `BIP/Kopf ≤ ${Math.round(n.threshold!).toLocaleString('de-CH')}`)
          : `${num(n.value, 0)} Mt${deeper ? ' …' : ''}`;
        text(label, x, y + 10, level === 3 ? 28 : 25, split && !deeper ? '#e8edf0' : '#ffcf8a', 600, 'center');
        if (tag) text(tag, x + (tag === 'ja' ? -1 : 1) * Math.min(w / 2, 90), y - 50, 21, '#8fa3b0', 400, 'center');
      };
      walk(tree, BW / 2, 170, 350, 0, '');
    }
    board.tex.needsUpdate = true;
  };

  const showPick = () => {
    marker.visible = view === 'fach' && !!picked;
    if (!picked) { out('pick', '–'); return; }
    spot(picked, marker.position);
    out('pick', `${picked.land} ${picked.year}: gemessen ${num(picked.y)}, geschätzt ${num(predict(picked.x))} Mt`);
  };

  const retrain = () => {
    if (!samples.length) return;
    if (kind === 'tree') { const t = fitTree(train, depth); tree = t; predict = (x) => predictTree(t, x); }
    else { tree = null; predict = fitLinear(train); }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) terrain[j * NX + i] = Math.max(0.008, predict([Math.exp(cellX(i)), Math.exp(cellZ(j))]) * SCALE);
    report();
    show();
  };
  const report = () => {
    if (!samples.length) return;
    out('train', `± ${num(mae(train, predict))} Mt`);
    out('test', `± ${num(mae(fresh, predict))} Mt`);
    const sorted = train.map((r) => r.y).sort((a, b) => a - b), median = (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
    out('base', `± ${num(mae(fresh, () => median))} Mt`);
    out('leaves', tree ? String(leaves(tree)) : '–');
    showPick();
  };

  drawBoard();
  void fetch(`${import.meta.env.BASE_URL}data/co2.json`).then((r) => { if (!r.ok) throw new Error(`co2.json: ${r.status}`); return r.json() as Promise<DataFile>; }).then((d) => {
    samples = d.zeilen.map(([c, year, pop, rich, co2, gdp, energy, methane]) => ({ land: d.laender[c], year, x: [pop, rich], y: co2, fresh: d.neu.includes(c), full: { x: [pop, gdp, energy, methane], y: co2 } }));
    train = samples.filter((s) => !s.fresh);
    fresh = samples.filter((s) => s.fresh);
    dots = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.02, 1), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 }), samples.length);
    dots.castShadow = true;
    const p = new THREE.Vector3(), a = new THREE.Color(0xb4bec3), b = new THREE.Color(0xe0692e);
    samples.forEach((s, i) => { dots!.setMatrixAt(i, m4.makeTranslation(spot(s, p))); dots!.setColorAt(i, s.fresh ? b : a); });
    dots.visible = false;
    full = fitTree(train.map((s) => s.full), 6);
    lands = d.laender.flatMap((l) => samples.filter((s) => s.land === l).sort((x, y) => y.year - x.year).slice(0, 1));
    land = Math.max(0, lands.findIndex((s) => s.land === 'Österreich'));
    buildGuide();
    void env.prepare(guide);
    retrain();
    void env.prepare(dots).then(() => root.add(dots!));
  }).catch((e) => { failed = true; console.warn('LB259-Daten nicht geladen', e); drawBoard(); });

  return {
    project,
    root,
    accent: '#ffcf9a',
    tap: 'Klick auf einen Punkt nennt Land und Jahr',
    focus: new THREE.Vector3(-0.75, 2.3, -6.4),
    view: EYE.clone(),
    stele: [-3.35, -4.1],
    light: light([-1.6, 6.9, -3.4], [0, 0.9, -5.6], 0xfff1e2, 62, 0.6),
    update(dt) {
      if (growing > 0) {
        growing -= dt;
        if (growing <= 0) { setDepth(depth + 1); growing = depth < 6 ? 1.6 : 0; }
      }
      if (moving > 0) {
        moving -= dt;
        for (let k = 0; k < goal.length; k++) now[k] = moving > 0 ? damp(now[k], goal[k], 5, dt) : goal[k];
        layCells();
      }
    },
    buildControls(panel) {
      segmented<View>(panel, 'Erklärung', [{ value: 'laender', label: '1 Länder' }, { value: 'frage', label: '2 Fragen' }, { value: 'schaetzen', label: '3 Schätzen' }, { value: 'fach', label: 'Fachansicht' }], view, (v) => { view = v; growing = 0; show(); });
      const say = note(panel, ''), pick = el('div'), host = el('div');
      say.setAttribute('aria-live', 'polite');
      const next = (step: number) => { land = (land + step + lands.length) % Math.max(1, lands.length); show(); };
      const nav = row(pick);
      button(nav, 'Voriges Land', () => next(-1));
      button(nav, 'Nächstes Land', () => next(1), 'primary');
      panel.append(pick, host);
      onView = () => {
        pick.hidden = view !== 'schaetzen';
        host.hidden = view !== 'fach';
        const s = lands[land];
        say.textContent = view === 'laender' ? 'Auf dem Tisch stehen 22 Länder mit ihrem neusten Jahr. Die Höhe der Kugel ist der gemessene CO₂-Ausstoss. Diese Höhe soll das Modell schätzen, ohne sie zu kennen.'
          : view === 'frage' ? 'Ein Entscheidungsbaum teilt die Länder mit Ja-Nein-Fragen in immer ähnlichere Gruppen. Die Farben zeigen die erste Frage. Insgesamt sind höchstens sechs Fragen nötig.'
          : view === 'schaetzen' ? (s && full ? `${s.land} ${s.year}: geschätzt ${num(guessOf(s))} Mt, gemessen ${num(s.y)} Mt. Der goldene Ring zeigt die Schätzung, die Kugel den wahren Wert. Ein Klick auf eine Kugel wählt ein anderes Land.` : '')
          : 'Hier trainierst du selbst ein kleineres Modell mit zwei Merkmalen. Seine Schätzung liegt als Landschaft unter den Punkten.';
      };
      onView();
      segmented<'tree' | 'linear'>(host, 'Modell', [{ value: 'tree', label: 'Entscheidungsbaum' }, { value: 'linear', label: 'Linear' }], kind, (v) => { kind = v; growing = 0; retrain(); });
      const s = slider(host, 'Tiefe des Baums', 1, 6, 1, depth, (v) => { depth = v; growing = 0; if (kind === 'tree') retrain(); });
      // Wie eine Eingabe am Regler: Anzeige, Tiefe und Training ziehen gemeinsam nach
      setDepth = (v) => { s.value = String(v); s.dispatchEvent(new Event('input')); };
      button(row(host), 'Baum wachsen lassen', () => { if (kind === 'tree') { setDepth(1); growing = 1.6; } else env.toast('Dafür das Modell «Entscheidungsbaum» wählen'); }, 'primary');
      out = readouts(host, [
        { key: 'test', label: 'Fehler bei neuen Ländern' }, { key: 'train', label: 'Fehler bei bekannten Ländern' },
        { key: 'base', label: 'Zum Vergleich: immer der Median' }, { key: 'leaves', label: 'Blätter' }, { key: 'pick', label: 'Gewählter Punkt' }
      ]);
      note(host, 'Jeder Punkt ist ein Land in einem Jahr, seine Höhe der gemessene CO₂-Ausstoss. Orange sind sechs Länder, die das Modell beim Training nie gesehen hat. Ein Klick auf einen Punkt nennt Land und Jahr.');
      note(host, 'Daten: Stichprobe aus LB259 (1000 Zeilen, 22 Länder, 1965 bis 2022), Quelle Our World in Data, CC BY. Die Fachansicht nutzt zwei Merkmale. Das Modell aus dem Projekt nutzt vier und liegt auf denselben sechs Ländern im Mittel ± 16,7 Mt daneben; es steckt in den Schritten 1 bis 3.');
      report();
    },
    pointer(ray, type) {
      if (type !== 'down' || !dots) return false;
      const p = new THREE.Vector3();
      if (view !== 'fach') {
        let i = -1, close = 0.13;
        lands.forEach((s, k) => { spot(s, p).y = Math.max(p.y, TABLE_Y + 0.05); const d = ray.ray.distanceToPoint(root.localToWorld(p)); if (d < close) { close = d; i = k; } });
        if (i < 0) return false;
        land = i;
        if (view === 'schaetzen') show(); else env.toast(`${lands[i].land} ${lands[i].year}: ${num(lands[i].y)} Mt CO₂`);
        return true;
      }
      let best = 0.06, hit: Sample | null = null, near = Infinity;
      for (const s of samples) {
        root.localToWorld(spot(s, p));
        const d = ray.ray.distanceToPoint(p), far = ray.ray.origin.distanceTo(p);
        if (d < best - 0.01 || (d < best && far < near)) { best = Math.max(d, 0.012); hit = s; near = far; }
      }
      if (!hit) return false;
      picked = hit;
      showPick();
      return true;
    }
  };
}
