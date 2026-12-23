// Gliederung der Halle: Rundbank mit Pflanzen, Sitzgruppe mit Teppich und die Vitrine an der Stirnwand.
// Jedes Stück hat seinen Ursprung am Boden in der Mitte, die Vitrine an der Wandfläche (+z in den Gang).
import * as M from './moebel.mjs';
import { pflanzen } from './pflanzen.mjs';
import { Raum, drehteil, kugel, platte, quader, ring, rohr, zylinder } from './werkzeug.mjs';

const Q = Math.PI / 2, FILZ = '#4d5f57', FILZ2 = '#8a5a3c', EICHE = '#d8bd97';
const bogen = (R, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [Math.cos(a) * R, Math.sin(a) * R]; });
/** Ringstück zwischen zwei Radien, liegend */
const segment = (r0, r1, a0, a1, d, fase, n = 10) => platte([...bogen(r1, a0, a1, n), ...bogen(r0, a1, a0, n)], d, fase);

/** Rundbank um einen Pflanzkübel */
export function rundbank() {
  const r = new Raum('insel1'), h = 0.52, R = 0.46;
  r.teil('matt', M.SCHWARZ, zylinder(R - 0.05, 0.06, 40), 0, 0.03, 0);
  r.teil('holz', '#6f5540', zylinder(R - 0.02, h - 0.08, 40), 0, h / 2 + 0.02, 0);
  const stab = zylinder(0.02, h - 0.1, 8);
  for (let i = 0; i < 64; i++) { const a = i / 64 * 6.2832; r.teil('holz', i % 3 ? EICHE : '#c8aa82', stab, Math.cos(a) * R, h / 2 + 0.03, Math.sin(a) * R); }
  r.teil('metall', M.MESSING, ring(R, 0.016, 64, 8), 0, h, 0, [Q, 0, 0]);
  r.teil('matt', '#2b2018', zylinder(R - 0.02, 0.02, 40), 0, h - 0.04, 0);
  [['strelitzie', 0, 0.02, 1.22], ['monstera', -0.2, -0.16, 0.86], ['farn', 0.24, 0.12, 0.46], ['farn', -0.06, 0.27, 0.42]].forEach(([art, x, z, hoehe], i) => pflanzen(r, { art, x, y: h - 0.03, z, hoehe, topf: null }, 61 + i));
  // Sitzfläche: sechs Ringstücke aus Eiche, darauf Filzpolster mit einer offenen Fuge, Messingkufen darunter
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + 0.02, b = a + Math.PI / 3 - 0.04, m = (a + b) / 2;
    r.teil('holz', EICHE, segment(0.53, 1.04, a, b, 0.045, 0.008), 0, 0.4, 0, [-Q, 0, 0]);
    r.teil('stoff', i % 3 === 1 ? FILZ2 : FILZ, segment(0.56, 1.02, a + 0.015, b - 0.015, 0.075, 0.024), 0, 0.458, 0, [-Q, 0, 0]);
    // Die liegende Platte spiegelt z: Winkel m liegt bei (cos m, -sin m)
    for (const q of [m - 0.3, m + 0.3]) r.bei(Math.cos(q) * 0.8, 0, -Math.sin(q) * 0.8, q, () => {
      for (const x of [-0.16, 0.16]) r.teil('metall', M.MESSING, quader(0.03, 0.36, 0.03, 0.005), x, 0.198, 0);
      r.teil('metall', M.MESSING, quader(0.35, 0.025, 0.03, 0.005), 0, 0.014, 0);
    });
  }
  return r;
}

/** Sitzgruppe: Teppich, zwei Bänke über Eck, zwei Hocker und ein Beistelltisch mit Buch. Längsseite entlang z */
export function sitzgruppe() {
  const r = new Raum('insel2');
  r.teil('stoff', '#3d4a45', quader(1.9, 0.012, 2.7, 0.004), 0, 0.007, 0);
  r.teil('teppich', '#a08f79', quader(1.74, 0.012, 2.54, 0.003), 0, 0.0115, 0);
  for (const s of [-1, 1]) { r.teil('stoff', '#c79a5e', quader(1.6, 0.003, 0.018, 0), 0, 0.0185, s * 1.18); r.teil('stoff', '#c79a5e', quader(0.018, 0.003, 2.36, 0), s * 0.79, 0.0185, 0); }
  // Bank mit Eichenrahmen und zwei Polstern
  r.bei(0.5, 0.018, 0, Q, () => {
    const l = 1.8, t = 0.56;
    for (const x of [-1, 1]) for (const z of [-1, 1]) r.teil('metall', M.MESSING, zylinder(0.014, 0.24, 10, 0.02), x * (l / 2 - 0.12), 0.12, z * (t / 2 - 0.08));
    r.teil('holz', EICHE, quader(l, 0.06, t, 0.012), 0, 0.27, 0);
    for (const x of [-1, 1]) { r.teil('stoff', FILZ, quader(l / 2 - 0.02, 0.15, t - 0.04, 0.045), x * l / 4, 0.375, 0); for (const z of [-1, 1]) r.teil('stoff', '#5d7067', quader(l / 2 - 0.1, 0.006, 0.006, 0), x * l / 4, 0.449, z * (t / 2 - 0.075)); }
    r.teil('stoff', '#c8935a', quader(0.4, 0.13, 0.4, 0.06), -l / 2 + 0.26, 0.51, 0.02, [0.12, 0.3, 0.05]);
  });
  // Zwei Hocker mit Keder
  for (const [x, z, f] of [[-0.42, 0.82, FILZ2], [-0.45, -0.84, '#b98d5a']]) {
    r.teil('holz', '#8f6a45', zylinder(0.25, 0.05, 32), x, 0.045, z);
    r.teil('stoff', f, drehteil([[0, 0], [0.26, 0], [0.285, 0.03], [0.285, 0.31], [0.26, 0.35], [0.18, 0.365], [0.09, 0.368], [0, 0.368]], 36), x, 0.07, z);
    for (const y of [0.1, 0.38]) r.teil('stoff', '#2f3a36', ring(0.284, 0.006, 40, 6), x, y, z, [Q, 0, 0]);
  }
  // Beistelltisch: Messingfuss, Platte aus Stein, Buch, Schale
  r.bei(-0.42, 0.018, -0.02, 0, () => {
    r.teil('metall', M.MESSING, drehteil([[0, 0], [0.17, 0], [0.17, 0.012], [0.03, 0.02], [0.016, 0.05], [0.016, 0.42], [0.05, 0.435], [0, 0.435]], 32));
    r.teil('stein', '#d9d2c4', drehteil([[0, 0], [0.27, 0], [0.28, 0.008], [0.28, 0.022], [0.27, 0.03], [0.18, 0.03], [0.09, 0.03], [0, 0.03]], 44), 0, 0.435, 0);
    r.bei(-0.08, 0.465, 0.06, 0.5, () => { r.teil('matt', '#2f4a5f', quader(0.2, 0.004, 0.27, 0.001), 0, 0.003, 0); r.teil('matt', '#ece5d6', quader(0.19, 0.02, 0.26, 0.002), 0.003, 0.015, 0); r.teil('matt', '#2f4a5f', quader(0.2, 0.004, 0.27, 0.001), 0, 0.027, 0); r.teil('matt', '#c79a5e', quader(0.1, 0.001, 0.05, 0), 0, 0.0297, -0.05); });
    r.teil('glanz', '#7f9a90', drehteil([[0, 0], [0.04, 0], [0.075, 0.03], [0.095, 0.055], [0.089, 0.056], [0.07, 0.034], [0.035, 0.01], [0, 0.01]], 28), 0.12, 0.465, -0.1);
  });
  return r;
}

export const VITRINE = { b: 5.5, t: 0.62, sockel: 0.86, h: 2.02 };
/** Vitrine unter dem Schriftzug: je Raum ein Fundstück, von links nach rechts 01 bis 11 */
export function vitrine(leitfarben) {
  const r = new Raum('vitrine'), { b, t, sockel, h } = VITRINE, z0 = 0.08, zm = z0 + t / 2, feld = (b - 0.2) / 11;
  // Unterbau mit Eichenstäben, Sockelfuge und Messingleiste
  r.teil('matt', M.SCHWARZ, quader(b - 0.12, 0.09, t - 0.1), 0, 0.045, zm);
  r.teil('holz', '#6f5540', quader(b - 0.02, sockel - 0.13, t - 0.03), 0, 0.09 + (sockel - 0.13) / 2, zm);
  const stab = quader(0.036, sockel - 0.29, 0.024, 0.006), n = 100;
  for (let i = 0; i < n; i++) r.teil('holz', i % 4 ? EICHE : '#c8aa82', stab, -b / 2 + 0.03 + i * (b - 0.06) / (n - 1), 0.095 + (sockel - 0.29) / 2, z0 + t - 0.008);
  for (const s of [-1, 1]) for (let i = 0; i < 11; i++) r.teil('holz', EICHE, quader(0.024, sockel - 0.13, 0.036, 0.006), s * (b / 2), 0.09 + (sockel - 0.13) / 2, z0 + 0.05 + i * (t - 0.1) / 10);
  // Band für die Beschriftung (der Text kommt in src/world/hall.ts dazu)
  r.teil('matt', '#17181a', quader(b, 0.14, 0.03, 0.004), 0, sockel - 0.115, z0 + t - 0.002);
  r.teil('metall', M.MESSING, quader(b + 0.04, 0.03, t + 0.04, 0.006), 0, sockel - 0.02, zm);
  // Rückwand, Boden, Glas, Pfosten, Deckel mit Lichtleiste
  r.teil('matt', '#e6dfd1', quader(b - 0.04, 0.02, t - 0.04, 0), 0, sockel, zm);
  r.teil('matt', '#d3cbbb', quader(b - 0.04, h - sockel - 0.06, 0.02, 0, 0.3), 0, (sockel + h) / 2 - 0.02, z0 + 0.02);
  r.teil('glas', '#1c2326', quader(b - 0.02, h - sockel - 0.06, 0.006, 0), 0, (sockel + h) / 2 - 0.02, z0 + t - 0.02);
  for (const s of [-1, 1]) r.teil('glas', '#1c2326', quader(0.006, h - sockel - 0.06, t - 0.05, 0), s * (b / 2 - 0.015), (sockel + h) / 2 - 0.02, zm);
  for (const x of [-b / 2 + 0.015, b / 2 - 0.015]) for (const z of [z0 + 0.03, z0 + t - 0.02]) r.teil('metall', M.MESSING, quader(0.022, h - sockel - 0.05, 0.022, 0.004), x, (sockel + h) / 2 - 0.02, z);
  r.teil('matt', M.SCHWARZ, quader(b + 0.02, 0.06, t + 0.02, 0.008), 0, h - 0.02, zm);
  r.teil('metall', M.MESSING, quader(b + 0.03, 0.012, t + 0.03, 0.003), 0, h - 0.056, zm);
  r.teil('glimm', '#ffe2b8', quader(b - 0.2, 0.006, 0.02, 0), 0, h - 0.065, z0 + t - 0.075);
  for (let i = 0; i < 11; i++) r.flaeche([-b / 2 + 0.1 + (i + 0.5) * feld, h - 0.075, z0 + t - 0.1], [feld / 2, 0, 0], [0, 0, 0.03], [0, -0.94, -0.34], '#ffe6c8', 5);
  for (let i = 0; i < 11; i++) r.bei(-b / 2 + 0.1 + (i + 0.5) * feld, sockel + 0.01, zm + 0.02, 0, () => {
    const s = i % 2 ? 0.07 : 0.16;
    r.teil('matt', '#f1ebdf', quader(0.34, s, 0.34, 0.006), 0, s / 2, 0);
    r.teil('glanz', leitfarben[i], quader(0.34, 0.012, 0.006, 0.001), 0, 0.03, 0.172);
    r.bei(0, s, 0, 0, () => STUECKE[i](r));
  });
  return r;
}

/** Quaderpunkte aus Zeilen (oben zuerst): Buchstabe → Farbe, `d` Tiefe in Punkten */
function punktbild(r, zeilen, farben, k, d = 1) {
  zeilen.forEach((z, j) => [...z].forEach((c, i) => { if (farben[c]) r.teil('matt', farben[c], quader(k, k, k * d, 0), (i - (z.length - 1) / 2) * k, (zeilen.length - j - 0.5) * k, 0); }));
}
const stange = (r, a, b, d, f, stoff = 'metall') => r.teil(stoff, f, rohr([a, a.map((v, i) => (v + b[i]) / 2), b], d, 8, 4));

const STUECKE = [
  // 01 Kreaturen: gesprenkeltes Ei im Nest
  (r) => {
    for (let i = 0; i < 26; i++) { const a = i * 2.4, q = 0.085 + (i % 5) * 0.008; r.teil('holz', ['#8a6844', '#a8845a', '#6b4e34'][i % 3], rohr([[Math.cos(a) * q, 0.01 + (i % 4) * 0.011, Math.sin(a) * q], [Math.cos(a + 0.55) * (q + 0.012), 0.018 + (i % 4) * 0.011, Math.sin(a + 0.55) * (q + 0.012)], [Math.cos(a + 1.1) * q, 0.012 + (i % 3) * 0.014, Math.sin(a + 1.1) * q]], 0.0055, 5, 6)); }
    const R = (y) => 0.098 * Math.sqrt(Math.max(0, 1 - (y / 0.13) ** 2)) * (1 - 0.18 * y / 0.13), P = Array.from({ length: 19 }, (_, i) => { const y = -0.13 + i * 0.26 / 18; return [Math.max(0, R(y)), y]; });
    r.teil('glanz', '#8fd9b0', drehteil(P, 36), 0, 0.145, 0);
    for (let i = 0; i < 22; i++) { const y = -0.07 + ((i * 0.618) % 1) * 0.17, a = i * 2.39996, q = R(y); r.teil('glanz', i % 3 ? '#2f7a55' : '#1f5a40', kugel(0.008 + (i % 4) * 0.0035, 10), Math.cos(a) * (q - 0.003), 0.145 + y, Math.sin(a) * (q - 0.003)); }
  },
  // 02 Ferrum: rostrotes Zahnrad auf Stahlgabel
  (r) => {
    r.teil('metall', '#5a5d61', quader(0.18, 0.02, 0.12, 0.004), 0, 0.01, 0); for (const z of [-0.045, 0.045]) r.teil('metall', '#5a5d61', quader(0.03, 0.19, 0.012, 0.003), 0, 0.105, z);
    M.zahnrad(r, 'glanz', '#b85a34', 0, 0.2, 0, 0.165, 18, 0.045, 0.1, 5);
  },
  // 03 AgentDock: kleiner Roboter
  (r) => {
    r.teil('glanz', '#e9edf5', quader(0.17, 0.15, 0.13, 0.03), 0, 0.155, 0); r.teil('glanz', '#2c3654', quader(0.1, 0.06, 0.01, 0.004), 0, 0.165, 0.065); for (let i = 0; i < 3; i++) r.teil('glimm', ['#7aa2ff', '#7aa2ff', '#ffc56b'][i], kugel(0.007, 8), -0.028 + i * 0.028, 0.165, 0.071);
    r.teil('metall', M.STAHL, zylinder(0.022, 0.04, 14), 0, 0.245, 0); r.teil('glanz', '#e9edf5', quader(0.2, 0.13, 0.14, 0.035), 0, 0.325, 0); r.teil('glanz', '#141a2c', quader(0.165, 0.08, 0.012, 0.005), 0, 0.325, 0.068);
    for (const s of [-1, 1]) { r.teil('glimm', '#8fb4ff', quader(0.022, 0.034, 0.004, 0), s * 0.036, 0.326, 0.076); r.teil('metall', M.STAHL, zylinder(0.018, 0.02, 14), s * 0.108, 0.325, 0, [0, 0, Q]); r.teil('glanz', '#7aa2ff', rohr([[s * 0.09, 0.2, 0], [s * 0.125, 0.16, 0.01], [s * 0.115, 0.1, 0.03]], 0.014, 10)); r.teil('glanz', '#2c3654', quader(0.055, 0.075, 0.09, 0.015), s * 0.048, 0.04, 0.01); }
    r.teil('metall', M.STAHL, zylinder(0.004, 0.06, 8), 0, 0.418, 0); r.teil('glanz', '#ffc56b', kugel(0.014, 12), 0, 0.452, 0);
  },
  // 04 Orbit Defender: Planet mit Ring und Schiff
  (r) => {
    r.teil('metall', M.MESSING, drehteil([[0, 0], [0.075, 0], [0.075, 0.012], [0.008, 0.02], [0.006, 0.14], [0, 0.14]], 24));
    r.teil('glanz', '#3f7fd0', kugel(0.105, 32), 0, 0.235, 0); for (const [y, q, f] of [[0.05, 0.0935, '#86b9f0'], [-0.02, 0.104, '#2f62ab'], [-0.06, 0.087, '#86b9f0']]) r.teil('glanz', f, ring(q, 0.005, 36, 6), 0, 0.235 + y, 0, [Q, 0, 0]);
    r.teil('glanz', '#d9b36c', ring(0.155, 0.006, 48, 8), 0, 0.235, 0, [Q - 0.35, 0.22, 0]);
    r.bei(0.1, 0.375, 0.07, -0.6, () => { r.teil('glanz', '#f0f2f6', drehteil([[0, -0.04], [0.014, -0.034], [0.018, 0], [0.01, 0.035], [0, 0.05]], 14), 0, 0, 0, [0, 0, 0.9]); for (const s of [-1, 1]) r.teil('glanz', '#e4573d', quader(0.022, 0.024, 0.003, 0.001), 0.022 + s * 0.012, -0.02 - s * 0.014, 0, [0, 0, 0.9]); });
    stange(r, [0.03, 0.32, 0.02], [0.1, 0.375, 0.07], 0.0015, M.STAHL);
  },
  // 05 Server: Einschubgehäuse
  (r) => {
    r.teil('matt', '#1d2126', quader(0.24, 0.36, 0.22, 0.008), 0, 0.19, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) r.teil('matt', M.SCHWARZ, zylinder(0.012, 0.014, 10), x * 0.09, 0.006, z * 0.08);
    for (let i = 0; i < 5; i++) { const y = 0.055 + i * 0.067; r.teil('metall', '#8d949c', quader(0.21, 0.056, 0.012, 0.002), 0, y, 0.112); for (let k = 0; k < 7; k++) r.teil('matt', '#101317', quader(0.012, 0.034, 0.003, 0), -0.085 + k * 0.018, y, 0.1185); for (let k = 0; k < 3; k++) r.teil('glimm', k === 2 && i === 3 ? '#ffb45a' : i % 2 ? '#6fb6ff' : '#7fe0a8', quader(0.007, 0.007, 0.003, 0), 0.055 + k * 0.016, y, 0.119); }
  },
  // 06 Countdown: Sanduhr
  (r) => {
    for (const y of [0.012, 0.348]) r.teil('holz', '#a8784e', zylinder(0.1, 0.024, 32), 0, y, 0); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; r.teil('metall', M.MESSING, zylinder(0.006, 0.32, 10), Math.cos(a) * 0.082, 0.18, Math.sin(a) * 0.082); }
    r.teil('glas', '#ffffff', drehteil([[0.05, 0.026], [0.066, 0.06], [0.062, 0.11], [0.03, 0.155], [0.009, 0.18], [0.03, 0.205], [0.062, 0.25], [0.066, 0.3], [0.05, 0.334]], 28));
    r.teil('matt', '#e0b06a', drehteil([[0, 0.026], [0.05, 0.027], [0.062, 0.05], [0.045, 0.07], [0.02, 0.095], [0, 0.11]], 24)); r.teil('matt', '#e0b06a', drehteil([[0, 0.186], [0.012, 0.19], [0.029, 0.208], [0.055, 0.245], [0.03, 0.24], [0, 0.232]], 24)); r.teil('matt', '#e0b06a', zylinder(0.0016, 0.09, 6), 0, 0.145, 0);
  },
  // 07 Classroom Internet: grosser Kippschalter
  (r) => {
    r.bei(0, 0, 0, 0, () => { r.teil('matt', '#dfe5e2', quader(0.22, 0.3, 0.09, 0.014), 0, 0.15, 0); r.teil('matt', '#2d3a37', quader(0.11, 0.17, 0.008, 0.004), 0, 0.14, 0.046); r.teil('metall', M.STAHL, ring(0.026, 0.008, 24, 8), 0, 0.14, 0.052); r.teil('metall', M.STAHL, zylinder(0.011, 0.1, 14, 0.015), 0, 0.172, 0.08, [0.75, 0, 0]); r.teil('glanz', '#c23b2e', kugel(0.022, 16), 0, 0.209, 0.114); r.teil('glimm', '#5fe0a8', zylinder(0.012, 0.006, 16), 0, 0.26, 0.047, [Q, 0, 0]); r.teil('metall', M.STAHL, ring(0.014, 0.003, 20, 6), 0, 0.26, 0.047); for (const x of [-1, 1]) for (const y of [0.025, 0.275]) r.teil('metall', M.STAHL, zylinder(0.006, 0.004, 10), x * 0.09, y, 0.046, [Q, 0, 0]); });
  },
  // 08 Machine Learning: kleines Netz aus Kugeln und Stäben
  (r) => {
    r.teil('holz', '#8f6a45', quader(0.3, 0.022, 0.1, 0.005), 0, 0.011, 0); for (const x of [-0.11, 0, 0.11]) r.teil('metall', M.STAHL, zylinder(0.003, x ? 0.1 : 0.05, 6), x, x ? 0.07 : 0.045, 0);
    const S = [[-0.11, [0.12, 0.2, 0.28], '#8fb8ff'], [0, [0.08, 0.16, 0.24, 0.32], '#ffc56b'], [0.11, [0.15, 0.25], '#e4573d']];
    for (let l = 0; l < 2; l++) for (const a of S[l][1]) for (const b of S[l + 1][1]) stange(r, [S[l][0], a, 0], [S[l + 1][0], b, 0], 0.0022, '#aeb4bb');
    for (const [x, ys, f] of S) for (const y of ys) r.teil('glanz', f, kugel(0.021, 18), x, y, 0);
  },
  // 09 Create Vanilla Plus: Würfelschwert auf Ständer
  (r) => {
    r.teil('holz', '#5e4632', quader(0.2, 0.03, 0.11, 0.005), 0, 0.015, 0); for (const x of [-1, 1]) r.teil('holz', '#5e4632', quader(0.02, 0.05, 0.05, 0.004), x * 0.035, 0.05, 0);
    r.bei(0, 0.032, 0, 0, () => punktbild(r, ['...w...', '..wcd..', '..wcd..', '..wcd..', '..wcd..', '..wcd..', '..wcd..', '..wcd..', '..wcd..', '..wcd..', 'g.wcd.g', 'ggghggg', '.g.b.g.', '...a...', '...b...', '...a...', '..ghg..'], { w: '#d8fbf4', c: '#63d6c6', d: '#2f9c93', g: '#c9913e', h: '#f0c56a', a: '#6b4a2e', b: '#8a6340' }, 0.0245, 1.1));
  },
  // 10 Befund: Akten, darauf eine Lupe
  (r) => {
    [['#6f8f9c', 0.05], ['#e6dfcf', -0.08], ['#b98d5a', 0.02], ['#8aa6b3', -0.03]].forEach(([f, w], i) => r.bei(0, 0.004 + i * 0.036, -0.01, w, () => { r.teil('matt', f, quader(0.24, 0.004, 0.3, 0.001), 0, 0.002, 0); r.teil('matt', '#f3eee2', quader(0.228, 0.024, 0.288, 0.002), -0.002, 0.016, 0); r.teil('matt', f, quader(0.24, 0.004, 0.3, 0.001), 0, 0.03, 0); r.teil('matt', f, quader(0.004, 0.032, 0.3, 0.001), -0.119, 0.016, 0); r.teil('matt', '#fbf8f0', quader(0.07, 0.014, 0.002, 0), 0.05, 0.016, 0.145); }));
    r.bei(-0.02, 0.153, 0.03, 0.8, () => { r.teil('glanz', '#c99a4e', ring(0.058, 0.008, 36, 8), 0, 0.004, 0, [Q, 0, 0]); r.teil('glas', '#ffffff', zylinder(0.054, 0.005, 32), 0, 0.004, 0); r.teil('glanz', '#5e3f2a', zylinder(0.009, 0.1, 14, 0.012), 0, 0.006, 0.115, [Q, 0, 0]); });
  },
  // 11 Umbra: Kerze und Schattenfigur
  (r) => {
    r.teil('metall', M.MESSING, drehteil([[0, 0], [0.07, 0], [0.078, 0.012], [0.07, 0.014], [0.03, 0.008], [0.026, 0.035], [0, 0.035]], 28), 0.06, 0, 0.05); r.teil('metall', M.MESSING, ring(0.02, 0.004, 18, 6), 0.148, 0.018, 0.05, [Q, 0, 0]);
    r.teil('matt', '#efe4cc', drehteil([[0, 0.02], [0.02, 0.02], [0.02, 0.13], [0.017, 0.138], [0.008, 0.134], [0, 0.132]], 20), 0.06, 0, 0.05); r.teil('matt', '#1b1512', zylinder(0.0016, 0.014, 6), 0.06, 0.138, 0.05); r.teil('glimm', '#ffc070', drehteil([[0, 0], [0.006, 0.006], [0.0075, 0.014], [0.004, 0.028], [0, 0.042]], 14), 0.06, 0.142, 0.05);
    // Hase aus Karton am Stab
    r.teil('holz', '#8f6a45', zylinder(0.0035, 0.16, 8), -0.05, 0.08, -0.04);
    r.teil('matt', '#1c1a1d', platte([[-0.07, 0.1], [0.045, 0.1], [0.06, 0.12], [0.045, 0.16], [0.05, 0.19], [0.085, 0.2], [0.095, 0.225], [0.075, 0.25], [0.06, 0.255], [0.066, 0.33], [0.05, 0.345], [0.036, 0.265], [0.02, 0.335], [0.004, 0.33], [0.014, 0.25], [0, 0.215], [-0.05, 0.195], [-0.078, 0.15], [-0.095, 0.145], [-0.095, 0.125]], 0.006, 0.001), -0.05, 0, -0.04);
  }
];
