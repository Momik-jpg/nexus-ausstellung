// Ausbau der Halle: Lichtgesims, Stromschienen, Oberlichtrahmen und Läufer (einmal für die ganze Länge) sowie zwei
// Pflanztröge mit Wandleuchte, die an jedem Wandstück stehen. Weltkoordinaten: Gang x = ±5, z = 14 bis -82, Decke 9,4.
import * as M from './moebel.mjs';
import { pflanzen } from './pflanzen.mjs';
import { rundbank, sitzgruppe, vitrine } from './inseln.mjs';
import { Raum, drehteil, leiste, quader, ring, rohr, zifferblatt, zylinder } from './werkzeug.mjs';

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
    M.strahlerkopf(r, [seite * 1.7, 8.8, z - 1.4], [seite * 2.8, 0, z], '#ffe6c8', 125, 0.34);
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
  // Stirnwand: Eichenlamellen bis unter den Schriftzug, Messingleiste, dahinter ein ruhiges Lichtband nach oben
  { const sh = 2.38, n = 112; r.teil('matt', '#4a3828', quader(2 * X - 0.02, sh, 0.012, 0), 0, sh / 2, z1 + 0.008);
    for (let i = 0; i < n; i++) r.teil('holz', i % 5 ? '#d3b78f' : '#c4a67d', quader(0.05, sh - 0.08, 0.03, 0.005), -X + 0.05 + i * (2 * X - 0.1) / (n - 1), sh / 2 + 0.02, z1 + 0.03);
    r.teil('matt', M.SCHWARZ, quader(2 * X, 0.08, 0.04), 0, 0.04, z1 + 0.03); r.teil('holz', '#c9b499', quader(2 * X, 0.05, 0.1, 0.008), 0, sh + 0.005, z1 + 0.05);
    r.teil('metall', M.MESSING, quader(2 * X, 0.012, 0.012, 0.002), 0, sh + 0.036, z1 + 0.094); r.teil('glimm', '#c99a62', quader(2 * X - 0.2, 0.008, 0.02, 0), 0, sh + 0.034, z1 + 0.05);
    for (let i = 0; i < 8; i++) r.flaeche([-X + (i + 0.5) * X / 4, sh + 0.05, z1 + 0.05], [X / 8, 0, 0], [0, 0, 0.03], [0, 1, 0], '#ffd3a0', 2.5); }
  einrichten(r, z0, z1, H);
  return r;
}

/** Sitzbänke, Prospektständer, Schirmständer, Uhr und Deckenlautsprecher */
function einrichten(r, z0, z1, H) {
  const Q = Math.PI / 2, an = (s, z, f) => r.bei(s * HALLE.x, 0, z, -s * Q, f), filz = '#4d5f57';
  // Bänke zwischen den Trögen der langen Wände: Eichenlatten, Filzpolster, Messingkufen
  for (const [s, z] of [[1, 8.5], [1, 4.5], [-1, 7.35]]) an(s, z, () => {
    const l = 1.75;
    for (const x of [-1, 1]) { r.teil('metall', M.MESSING, quader(0.04, 0.4, 0.035, 0.006), x * (l / 2 - 0.2), 0.21, 0.2); r.teil('metall', M.MESSING, quader(0.04, 0.4, 0.035, 0.006), x * (l / 2 - 0.2), 0.21, 0.56); r.teil('metall', M.MESSING, quader(0.04, 0.03, 0.4, 0.006), x * (l / 2 - 0.2), 0.025, 0.38); }
    for (let i = 0; i < 5; i++) r.teil('holz', '#d8bd97', quader(l, 0.035, 0.08, 0.008), 0, 0.425, 0.2 + i * 0.09);
    for (const x of [-1, 1]) r.teil('stoff', filz, quader(l / 2 - 0.04, 0.07, 0.43, 0.028), x * l / 4, 0.478, 0.38);
  });
  // Buch und Tasche auf der ersten Bank
  an(1, 4.5, () => { r.teil('matt', '#2f4a5f', quader(0.24, 0.022, 0.17, 0.003), -0.45, 0.525, 0.4, [0, 0.3, 0]); r.teil('matt', '#e9e1cd', quader(0.225, 0.014, 0.172, 0), -0.448, 0.525, 0.4, [0, 0.3, 0]); });
  // Prospektständer: fünf Fächer mit Faltblättern
  an(-1, 12.35, () => {
    for (const x of [-1, 1]) r.teil('matt', M.SCHWARZ, quader(0.025, 1.45, 0.025, 0.004), x * 0.26, 0.74, 0.22, [-0.09, 0, 0]);
    r.teil('matt', M.SCHWARZ, quader(0.56, 0.02, 0.36), 0, 0.012, 0.28);
    ['#3f8f80', '#b5533f', '#4f7fa3', '#d59a45'].forEach((f, i) => { const y = 0.45 + i * 0.27, z = 0.31 - i * 0.025; r.teil('matt', M.SCHWARZ, quader(0.54, 0.015, 0.07, 0.002), 0, y, z); r.teil('matt', M.SCHWARZ, quader(0.54, 0.05, 0.008, 0.002), 0, y + 0.02, z + 0.035); for (const x of [-0.165, 0, 0.165]) { r.teil('matt', '#ece5d6', quader(0.12, 0.21, 0.018, 0.001), x, y + 0.115, z, [-0.12, 0, 0]); r.teil('matt', x ? f : '#2b3230', quader(0.12, 0.07, 0.002, 0), x, y + 0.168, z + 0.004, [-0.12, 0, 0]); } });
  });
  // Schirmständer mit zwei Schirmen
  an(1, 12.75, () => {
    r.teil('metall', M.MESSING, drehteil([[0, 0], [0.13, 0], [0.13, 0.02], [0, 0.02]], 26), 0, 0, 0.3); for (const y of [0.24, 0.5]) r.teil('metall', M.MESSING, ring(0.125, 0.007, 30, 6), 0, y, 0.3, [Q, 0, 0]); for (let i = 0; i < 8; i++) r.teil('metall', M.MESSING, zylinder(0.005, 0.5, 6), Math.cos(i * 0.785) * 0.125, 0.25, 0.3 + Math.sin(i * 0.785) * 0.125);
    for (const [x, f, n] of [[-0.03, '#1f2d3a', 0.1], [0.05, '#7a2e26', -0.13]]) r.bei(x, 0.03, 0.3, n * 9, () => { r.teil('stoff', f, drehteil([[0.006, 0], [0.03, 0.12], [0.042, 0.42], [0.028, 0.62], [0.012, 0.66]], 12), 0, 0, 0, [0, 0, n]); r.teil('holz', '#7a5a42', rohr([[-n * 0.62, 0.62, 0], [-n * 0.8, 0.8, 0], [-n * 0.84 + 0.02, 0.86, 0], [-n * 0.84 + 0.07, 0.86, 0], [-n * 0.84 + 0.085, 0.81, 0]], 0.012)); });
  });
  // Uhr über dem Portal
  r.bei(0, 8.42, z0 - 0.02, Math.PI, () => {
    r.teil('matt', M.SCHWARZ, zylinder(0.5, 0.07, 48), 0, 0, 0.035, [Q, 0, 0]); r.teil('metall', M.MESSING, ring(0.5, 0.02, 52, 8), 0, 0, 0.07); r.teil('matt', '#efe9dc', zifferblatt(0.46, 0.012), 0, 0, 0.072, [Q, 0, 0]);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; r.teil('matt', M.SCHWARZ, quader(0.022, i % 3 ? 0.06 : 0.11, 0.008, 0), Math.sin(a) * 0.38, Math.cos(a) * 0.38, 0.08, [0, 0, -a]); }
    r.teil('matt', M.SCHWARZ, quader(0.028, 0.25, 0.008, 0), 0.075, 0.075, 0.088, [0, 0, -0.785]); r.teil('matt', M.SCHWARZ, quader(0.02, 0.36, 0.008, 0), -0.12, 0.1, 0.098, [0, 0, 0.9]); r.teil('metall', M.MESSING, zylinder(0.025, 0.03, 16), 0, 0, 0.09, [Q, 0, 0]);
  });
  // Deckenlautsprecher zwischen den Balken
  for (let z = z0 - 3.5; z > z1 + 2; z -= 7) for (const s of [-1, 1]) {
    r.teil('matt', '#dcd6ca', drehteil([[0, -0.03], [0.12, -0.03], [0.14, -0.012], [0.14, 0], [0, 0]], 24), s * 3.6, H - 0.005, z); r.teil('matt', '#3a3a38', drehteil([[0, -0.032], [0.1, -0.032]], 20), s * 3.6, H - 0.005, z);
  }
  for (let i = 0; i < HALLE.raeume; i++) { const { seite, z } = raumLage(i); // Messingschwelle vor jedem Raum
    r.teil('metall', M.MESSING, quader(0.03, 0.006, 11.4, 0), seite * 4.72, 0.004, z); }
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
    ARTEN[art].forEach(([a, x, hoehe], i) => pflanzen(r, { art: a, x, y: h - 0.03, z: 0, hoehe, topf: null, wand: 0.25 }, 21 + art * 7 + i));
  });
  // Wandleuchte über den Lamellen: Messingrohr, Licht nach oben und unten
  r.teil('matt', M.SCHWARZ, quader(0.12, 0.3, 0.02), 0, 4.15, 0.012);
  r.teil('metall', M.MESSING, quader(0.03, 0.03, 0.1, 0.004), 0, 4.15, 0.06);
  r.teil('metall', M.MESSING, drehteil([[0.044, -0.2], [0.05, -0.2], [0.05, 0.2], [0.044, 0.2], [0.044, 0.17]], 18), 0, 4.15, 0.15);
  for (const s of [-1, 1]) { r.teil('glimm', '#ffdca6', zylinder(0.043, 0.006, 16), 0, 4.15 + s * 0.17, 0.15); r.strahler([0, 4.15 + s * 0.22, 0.15], [0, 4.15 + s * 3, 0.12], '#ffcf96', 9, 0.85); }
  return r;
}
/** Alle Stücke mit eigener Datei. Reihenfolge = `art` der Standorte (gleich wie in src/world/hall.ts) */
export const STUECKE = ['trog1', 'trog2', 'insel1', 'insel2', 'vitrine'];
export const stuecke = (leitfarben) => [trog(0), trog(1), rundbank(), sitzgruppe(), vitrine(leitfarben)];

/** Standorte der Stücke (gleich wie in src/world/hall.ts): Tröge an den Wandstücken zwischen den Räumen, an langen Wänden alle 4 m,
 *  Sitzinseln in der Mitte zwischen zwei Bodenmarken, die Vitrine an der Stirnwand */
export function troege() {
  const aus = [];
  for (const s of [-1, 1]) {
    const o = Array.from({ length: HALLE.raeume }, (_, i) => raumLage(i)).filter((b) => b.seite === s).map((b) => [b.z - 6, b.z + 6]).sort((a, b) => b[0] - a[0]);
    let c = HALLE.z0; const stuecke = [];
    for (const [lo, hi] of o) { stuecke.push([c, hi]); c = lo; }
    stuecke.push([c, HALLE.z1]);
    for (const [a, b] of stuecke) { const len = a - b - 0.5; if (len <= 0.8) continue; const n = Math.max(1, Math.floor(len / 4)); for (let j = 0; j < n; j++) aus.push({ x: s * HALLE.x, ry: -s * Math.PI / 2, z: (a + b) / 2 + (j - (n - 1) / 2) * 4 }); }
  }
  for (const s of [-1, 1]) aus.push({ x: s * 3.95, ry: 0, z: HALLE.z1, art: 1 });
  for (let i = 1; i < HALLE.raeume - 1; i++) aus.push({ x: (i % 4 < 2 ? 1 : -1) * 2.95, ry: 0, z: -7 * i - 3.5, art: i % 2 ? 2 : 3 });
  aus.push({ x: 0, ry: 0, z: HALLE.z1, art: 4 });
  return aus;
}
