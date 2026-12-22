import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { box, canvasScreen, damp, light, mesh } from './kit';
import { button, note, readouts, row, segmented, slider } from '../ui/controls';
import { model } from '../world/models';
import { fitLinear, fitTree, leaves, mae, predictTree, type Node, type Row } from './tree';

// LB259: CO₂-Ausstoss von Ländern aus Kennzahlen schätzen. Auf dem Tisch stehen die echten Daten des Projekts als Punkte
// (Höhe = gemessener CO₂-Ausstoss), darunter liegt die Schätzung des Modells als Treppenlandschaft. Trainiert wird im Browser.

const TW = 4.4, TD = 2.6, TABLE_Y = 0.86, NX = 44, NZ = 26;
const CENTER = new THREE.Vector3(0, 0, -5.4);
/** Meter je Megatonne */
const SCALE = 0.0026;
// Achsen logarithmisch: Einwohner in Tausend, BIP pro Kopf
const X0 = Math.log(220), X1 = Math.log(240000), Z0 = Math.log(420), Z1 = Math.log(60000);

interface Sample extends Row { land: string; year: number; fresh: boolean }
interface DataFile { laender: string[]; neu: number[]; zeilen: [number, number, number, number, number][] }
const num = (v: number, digits = 1) => v.toLocaleString('de-CH', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const people = (k: number) => (k >= 1000 ? `${num(k / 1000, k < 10000 ? 1 : 0)} Mio.` : `${Math.round(k)}'000`);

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

  let kind: 'tree' | 'linear' = 'tree', depth = 3, tree: Node | null = null;
  let predict: (x: number[]) => number = () => 0;
  let failed = false, growing = 0, moving = 0, picked: Sample | null = null;
  let out: (k: string, v: string) => void = () => {};
  let setDepth: (v: number) => void = () => {};

  const drawBoard = () => {
    const g = board.ctx;
    g.fillStyle = '#16212b'; g.fillRect(0, 0, BW, BH);
    const text = (s: string, x: number, y: number, size: number, color: string, weight = 400, align: CanvasTextAlign = 'left') => { g.font = `${weight} ${size}px "IBM Plex Sans"`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); };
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
    marker.visible = !!picked;
    if (!picked) { out('pick', '–'); return; }
    spot(picked, marker.position);
    out('pick', `${picked.land} ${picked.year}: gemessen ${num(picked.y)}, geschätzt ${num(predict(picked.x))} Mt`);
  };

  const retrain = () => {
    if (!samples.length) return;
    if (kind === 'tree') { const t = fitTree(train, depth); tree = t; predict = (x) => predictTree(t, x); }
    else { tree = null; predict = fitLinear(train); }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) goal[j * NX + i] = Math.max(0.008, predict([Math.exp(cellX(i)), Math.exp(cellZ(j))]) * SCALE);
    moving = 1.6;
    report();
    drawBoard();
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
    samples = d.zeilen.map(([c, year, pop, gdp, co2]) => ({ land: d.laender[c], year, x: [pop, gdp], y: co2, fresh: d.neu.includes(c) }));
    train = samples.filter((s) => !s.fresh);
    fresh = samples.filter((s) => s.fresh);
    dots = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.02, 1), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 }), samples.length);
    dots.castShadow = true;
    const p = new THREE.Vector3(), a = new THREE.Color(0xb4bec3), b = new THREE.Color(0xe0692e);
    samples.forEach((s, i) => { dots!.setMatrixAt(i, m4.makeTranslation(spot(s, p))); dots!.setColorAt(i, s.fresh ? b : a); });
    retrain();
    void env.prepare(dots).then(() => root.add(dots!));
  }).catch((e) => { failed = true; console.warn('LB259-Daten nicht geladen', e); drawBoard(); });

  return {
    project,
    root,
    accent: '#ffcf9a',
    focus: new THREE.Vector3(0.2, 2.3, -6.4),
    view: new THREE.Vector3(-1.5, 3.5, 0.3),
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
    buildControls(host) {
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
      note(host, 'Daten: Stichprobe aus LB259 (1000 Zeilen, 22 Länder, 1965 bis 2022), Quelle Our World in Data, CC BY. Diese Demo nutzt zwei Merkmale; das Modell im Projekt nutzt vier und erreicht auf denselben sechs Ländern ± 16,7 Mt.');
      report();
    },
    pointer(ray, type) {
      if (type !== 'down' || !dots) return false;
      const p = new THREE.Vector3();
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
