// Ausbau der Halle: Lichtgesims, Stromschienen, Oberlichtrahmen und Läufer (einmal für die ganze Länge) sowie zwei
// Pflanztröge mit Wandleuchte, die an jedem Wandstück stehen. Weltkoordinaten: Gang x = ±5, z = 14 bis -82, Decke 9,4.
import * as M from './moebel.mjs';
import { pflanzen } from './pflanzen.mjs';
import { Raum, drehteil, leiste, quader, zylinder } from './werkzeug.mjs';

export const HALLE = { x: 5, z0: 14, z1: -82, h: 9.4, tor: 5.4, schlitz: 0.45, raeume: 11 };
export const raumLage = (i) => ({ seite: i % 2 === 0 ? -1 : 1, z: -7 * i });

export function halle() {
  const r = new Raum('halle'), { x: X, z0, z1, h: H } = HALLE, L = z0 - z1, m = (z0 + z1) / 2;
  for (const s of [-1, 1]) r.bei(s * X, 0, m, -s * Math.PI / 2, () => {
    // Lichtgesims unter den Balken: Eichenprofil, dahinter verdeckt ein warmes Lichtband
    const y = 8.35;
    r.teil('holz', '#c9b499', leiste([[0, 0], [0.2, 0], [0.26, 0.05], [0.26, 0.2], [0.235, 0.2], [0.235, 0.075], [0, 0.075]], L), 0, y, 0);
    r.teil('glimm', '#c99a62', quader(L, 0.012, 0.03, 0), 0, y + 0.085, 0.13);
    for (let i = 0; i < 24; i++) r.flaeche([-L / 2 + (i + 0.5) * L / 24, y + 0.16, 0.13], [0, 0, L / 48], [0.04, 0, 0], [0, 1, 0], '#ffd3a0', 7);
  });
  // Stromschienen längs, Strahler auf Raumschilder, Bodenmarken und Wandstücke
  for (const s of [-1, 1]) {
    r.teil('matt', M.SCHWARZ, quader(0.045, 0.035, L - 1, 0.004), s * 1.7, 8.8, m);
    for (let z = z0 - 1.75; z > z1 + 1; z -= 3.5) r.teil('matt', M.SCHWARZ, zylinder(0.006, 0.3, 6), s * 1.7, 8.95, z);
  }
  for (let i = 0; i < HALLE.raeume; i++) {
    const { seite, z } = raumLage(i);
    M.strahlerkopf(r, [-seite * 1.7, 8.8, z + 1.2], [seite * 4.9, 6.3, z], '#ffe6c8', 34, 0.34);
    M.strahlerkopf(r, [seite * 1.7, 8.8, z - 1.4], [seite * 2.8, 0, z], '#ffe6c8', 60, 0.3);
    M.strahlerkopf(r, [seite * 1.7, 8.8, z - 0.6], [-seite * 4.6, 1.3, z], '#ffe6c8', 60, 0.3);
  }
  for (const s of [-1, 1]) M.strahlerkopf(r, [s * 1.7, 8.8, z1 + 6], [s * 2.2, 3.8, z1], '#ffe6c8', 70, 0.42);
  // Rahmen des Oberlichts mit Sprossen
  for (const s of [-1, 1]) r.teil('matt', M.SCHWARZ, quader(0.07, 0.16, L, 0.008), s * 0.485, H - 0.07, m);
  // Läufer in der Mitte mit Bordüre; er endet bei x = ±0,95, die Bodenmarken beginnen bei ±1,1
  const l0 = z0 - 1.6, l1 = z1 + 3, ll = l0 - l1, lm = (l0 + l1) / 2;
  r.teil('teppich', '#8a7a68', quader(1.9, 0.014, ll, 0.004), 0, 0.008, lm);
  for (const s of [-1, 1]) { r.teil('stoff', '#3d4a45', quader(0.1, 0.004, ll - 0.2, 0), s * 0.83, 0.0165, lm); r.teil('stoff', '#c79a5e', quader(0.018, 0.004, ll - 0.2, 0), s * 0.75, 0.0165, lm); }
  for (const z of [l0 - 0.1, l1 + 0.1]) r.teil('stoff', '#3d4a45', quader(1.76, 0.004, 0.1, 0), 0, 0.0168, z);
  return r;
}

const ARTEN = [
  [['strelitzie', -0.42, 1.95], ['farn', 0.05, 0.62], ['monstera', 0.44, 1.35]],
  [['farn', -0.46, 0.66], ['gummibaum', -0.02, 2.2], ['sansevieria', 0.46, 0.85]]
];
/** Pflanztrog an der Wand, Ursprung an der Wandfläche am Boden, +z in den Gang */
export function trog(art) {
  const r = new Raum(`trog${art + 1}`), l = 1.5, h = 0.52, t = 0.4, z = 0.32;
  r.bei(0, 0, z, 0, () => {
    r.teil('matt', M.SCHWARZ, quader(l - 0.12, 0.07, t - 0.1), 0, 0.035, 0);
    r.teil('holz', '#6f5540', quader(l - 0.04, h - 0.07, t - 0.04), 0, h / 2 + 0.035, 0);
    // Halbrunde Eichenstäbe rundum
    const stab = zylinder(0.022, h - 0.11, 8);
    for (let i = 0; i < 31; i++) for (const s of [-1, 1]) r.teil('holz', i % 3 ? '#d8bd97' : '#c8aa82', stab, -l / 2 + 0.03 + i * (l - 0.06) / 30, h / 2 + 0.035, s * (t / 2 - 0.02));
    for (let i = 1; i < 8; i++) for (const s of [-1, 1]) r.teil('holz', '#d0b48c', stab, s * (l / 2 - 0.02), h / 2 + 0.035, -t / 2 + 0.02 + i * (t - 0.04) / 8);
    for (const s of [-1, 1]) { r.teil('metall', M.MESSING, quader(l + 0.02, 0.025, 0.035, 0.005), 0, h, s * (t / 2 - 0.005)); r.teil('metall', M.MESSING, quader(0.035, 0.025, t - 0.04, 0.005), s * (l / 2 - 0.008), h, 0); }
    r.teil('matt', '#2b2018', quader(l - 0.06, 0.02, t - 0.06, 0), 0, h - 0.035, 0);
    ARTEN[art].forEach(([a, x, hoehe], i) => pflanzen(r, { art: a, x, y: h - 0.03, z: 0, hoehe, topf: null }, 21 + art * 7 + i));
  });
  // Wandleuchte über den Lamellen: Messingrohr, Licht nach oben und unten
  r.teil('matt', M.SCHWARZ, quader(0.12, 0.3, 0.02), 0, 4.15, 0.012);
  r.teil('metall', M.MESSING, quader(0.03, 0.03, 0.1, 0.004), 0, 4.15, 0.06);
  r.teil('metall', M.MESSING, drehteil([[0.044, -0.2], [0.05, -0.2], [0.05, 0.2], [0.044, 0.2], [0.044, 0.17]], 18), 0, 4.15, 0.15);
  for (const s of [-1, 1]) { r.teil('glimm', '#ffdca6', zylinder(0.043, 0.006, 16), 0, 4.15 + s * 0.17, 0.15); r.strahler([0, 4.15 + s * 0.22, 0.15], [0, 4.15 + s * 3, 0.12], '#ffcf96', 9, 0.85); }
  return r;
}
/** Standorte der Tröge (gleich wie in src/world/hall.ts): Wandstücke zwischen den Räumen, an langen Wänden alle 4 m */
export function troege() {
  const aus = [];
  for (const s of [-1, 1]) {
    const o = Array.from({ length: HALLE.raeume }, (_, i) => raumLage(i)).filter((b) => b.seite === s).map((b) => [b.z - 6, b.z + 6]).sort((a, b) => b[0] - a[0]);
    let c = HALLE.z0; const stuecke = [];
    for (const [lo, hi] of o) { stuecke.push([c, hi]); c = lo; }
    stuecke.push([c, HALLE.z1]);
    for (const [a, b] of stuecke) { const len = a - b - 0.5; if (len <= 0.8) continue; const n = Math.max(1, Math.floor(len / 4)); for (let j = 0; j < n; j++) aus.push({ x: s * HALLE.x, ry: -s * Math.PI / 2, z: (a + b) / 2 + (j - (n - 1) / 2) * 4 }); }
  }
  for (const s of [-1, 1]) aus.push({ x: s * 3.95, ry: 0, z: HALLE.z1, art: s < 0 ? 0 : 1 });
  return aus;
}
