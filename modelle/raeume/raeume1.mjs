// Ausstattung der Räume 01 bis 06
import { B, H, Raum, T, drehteil, kugel, platte, quader, ring, rohr, zufall, zylinder } from './werkzeug.mjs';
import * as M from './moebel.mjs';
const { HINTEN, KUPFER, MESSING, NUSS, EICHE, SCHWARZ, SEITE, STAHL, WEISS } = M;

/** 01 Kreaturenlabor: Fliesen, Präparateregal, Terrarien, Labortisch-Umfeld */
export function umr() {
  const r = new Raum('umr'), z = zufall(11);
  r.huelle = { wand: [{ bis: 2.7, stoff: 'fliese', ton: '#c4cec6' }, { bis: H, stoff: 'putz', ton: '#5d7565' }], decke: { stoff: 'putz', ton: '#c9cdc6' }, boden: { stoff: 'fliese', ton: '#7c8881', kachel: 2.4 }, ziffer: '#e6ece6' };
  M.abschluesse(r, { sockel: ['matt', '#2a332e'], gesims: ['matt', '#cfd4cc'], hoehe: 0.12 });
  M.waende(r, (l) => { r.teil('matt', '#26302a', quader(l, 0.05, 0.03), 0, 2.72, 0.015); r.teil('metall', STAHL, quader(l, 0.018, 0.022), 0, 1.1, 0.011); });
  // Präparateregal an der Rückwand
  const saft = ['#6f9d4a', '#a88338', '#4f8f86', '#8a4f8c', '#9b4b3a', '#5f74a8'];
  r.bei(-3.3, 0, HINTEN, 0, () => {
    r.teil('matt', '#3b4741', quader(3.7, 0.86, 0.5), 0, 0.47, 0.27);
    r.teil('glanz', '#d9ddd6', quader(3.76, 0.04, 0.54), 0, 0.92, 0.28);
    for (let i = 0; i < 5; i++) { r.teil('matt', '#4b5a52', quader(0.7, 0.72, 0.018), -1.48 + i * 0.74, 0.48, 0.525); r.teil('metall', STAHL, quader(0.18, 0.014, 0.02), -1.48 + i * 0.74, 0.78, 0.545); }
    for (let b = 0; b < 3; b++) {
      const y = 1.42 + b * 0.56;
      r.teil('glanz', '#dfe3dc', quader(3.7, 0.03, 0.3), 0, y, 0.15);
      for (const x of [-1.7, -0.57, 0.57, 1.7]) r.teil('metall', STAHL, quader(0.03, 0.2, 0.24), x, y - 0.1, 0.12);
      let x = -1.72;
      while (x < 1.68) {
        const w = 0.055 + z() * 0.055, h = 0.16 + z() * 0.18;
        if (z() < 0.72) M.gefaess(r, x + w, y + 0.016, 0.15 + (z() - 0.5) * 0.05, w, h, saft[Math.floor(z() * 6)]);
        else if (z() < 0.5) M.schachtel(r, x + w, y + 0.016, 0.14, w * 1.9, 0.2, 0.2, '#b9b19c');
        x += w * 2 + 0.03 + z() * 0.05;
      }
    }
    r.flaeche([0, 2.5, 0.29], [1.75, 0, 0], [0, 0, 0.02], [0, -1, 0], '#f2fff4', 9);
  });
  // Terrarien an der linken Wand
  r.bei(-SEITE, 0, -5.7, Math.PI / 2, () => {
    M.tisch(r, 4.4, 0.84, 0.62, ['matt', '#39443e'], ['metall', STAHL]);
    r.bei(0, 0, 0.33, 0, () => {
      for (let i = 0; i < 3; i++) r.bei(-1.45 + i * 1.45, 0.84, 0, 0, () => {
        const w = 1.3, h = 0.78, t = 0.52;
        r.teil('matt', '#1c211e', quader(w, 0.05, t), 0, 0.025, 0); r.teil('matt', '#1c211e', quader(w, 0.09, t), 0, h + 0.02, 0);
        for (const x of [-1, 1]) for (const q of [-1, 1]) r.teil('matt', '#1c211e', quader(0.018, h, 0.018, 0), x * (w / 2 - 0.01), h / 2, q * (t / 2 - 0.01));
        r.teil('glas', '#ffffff', quader(w - 0.03, h - 0.08, 0.006, 0), 0, h / 2, t / 2 - 0.008);
        r.teil('matt', '#3c4a40', quader(w - 0.03, h - 0.06, 0.01, 0), 0, h / 2, -t / 2 + 0.012);
        r.teil('matt', ['#5b4a35', '#8d7a58', '#4a4b45'][i], quader(w - 0.03, 0.08 + i * 0.015, t - 0.03, 0.02), 0, 0.09, 0);
        for (let k = 0; k < 5; k++) { const s = 0.05 + z() * 0.1; const g = kugel(s, 7); r.teil('matt', ['#77756d', '#8c8576', '#5f655f'][k % 3], g, (z() - 0.5) * 1.05, 0.12 + s * 0.3, (z() - 0.6) * 0.28, [z() * 3, z() * 3, 0]); }
        if (i !== 1) r.teil('holz', NUSS, rohr([[-0.5, 0.14, 0.02], [-0.2, 0.3, -0.08], [0.1, 0.34, -0.05], [0.42, 0.55, -0.12]], 0.024, 7));
        for (let k = 0; k < 16; k++) { const x = (z() - 0.5) * 1.15, q = (z() - 0.65) * 0.32, hh = 0.1 + z() * 0.22; r.teil('matt', ['#4f7a3a', '#6b8f45', '#3e6b46'][k % 3], platte([[-0.012, 0], [0.012, 0], [0.016, hh * 0.5], [0, hh], [-0.016, hh * 0.5]], 0.003, 0), x, 0.12, q, [(z() - 0.5) * 0.7, z() * 3, 0]); }
        r.teil('glimm', '#e9ffe6', quader(w - 0.2, 0.012, 0.06, 0), 0, h - 0.03, 0.06);
        r.flaeche([0, h - 0.045, 0.06], [w / 2 - 0.1, 0, 0], [0, 0, 0.03], [0, -1, 0], '#e2ffe0', 14);
      });
    });
    M.bild(r, 13, -1.3, 3.6, 0.8, 1.1, SCHWARZ); M.bild(r, 1, 0, 3.6, 1.5, 1.1, SCHWARZ); M.bild(r, 13, 1.3, 3.6, 0.8, 1.1, SCHWARZ);
  });
  // Rechte Wand: Hängeschränke und Ausguss über dem Labortisch, davor Gasflaschen
  r.bei(SEITE, 0, -6.2, -Math.PI / 2, () => {
    for (let i = 0; i < 4; i++) { r.teil('matt', '#d3d8d0', quader(0.86, 0.82, 0.34), -1.35 + i * 0.9, 2.12, 0.17); r.teil('metall', STAHL, quader(0.014, 0.22, 0.02), -1.35 + i * 0.9 + 0.34, 1.86, 0.35); }
    r.flaeche([0, 1.69, 0.2], [1.7, 0, 0], [0, 0, 0.03], [0, -1, 0], '#f2fff4', 10);
    r.teil('glimm', '#f2fff4', quader(3.4, 0.012, 0.05, 0), 0, 1.703, 0.2);
    M.bild(r, 10, 0.2, 3.7, 2.2, 1.3, SCHWARZ);
  });
  for (const [i, f] of [['#3d6b4f'], ['#7b7f83']].map((a, k) => [k, a[0]])) r.bei(5.55, 0, -2.75 - i * 0.34, 0, () => {
    r.teil('glanz', f, drehteil([[0, 0], [0.13, 0], [0.14, 0.03], [0.14, 1.22], [0.1, 1.36], [0.045, 1.42], [0.045, 1.5], [0, 1.5]], 20));
    r.teil('metall', MESSING, zylinder(0.03, 0.1, 10), 0, 1.54, 0); r.teil('metall', STAHL, ring(0.05, 0.01, 16, 6), 0, 1.6, 0, [Math.PI / 2, 0, 0]);
  });
  // Lüftungsrohr unter der Decke
  for (const [a, b] of [[[-4.6, 6.75, -1], [-4.6, 6.75, -9.9]]]) r.teil('metall', '#aeb4b8', zylinder(0.24, a[2] - b[2], 24), a[0], a[1], (a[2] + b[2]) / 2, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 9; i++) r.teil('metall', '#8f969b', ring(0.245, 0.014, 26, 6), -4.6, 6.75, -1.2 - i * 1.06);
  for (const q of [-3, -6, -8.6]) { r.teil('metall', '#aeb4b8', drehteil([[0.2, 0], [0.17, 0.12], [0.11, 0.24]], 20), -4.6, 6.34, q); r.teil('matt', SCHWARZ, zylinder(0.007, 0.65, 5), -4.6, 7.3, q + 0.5); }
  for (const x of [-1.9, 1.9]) M.balkenleuchte(r, x, 5.5, -5.4, 3.6, Math.PI / 2, '#f4fff6', 11, '#d9ddd6');
  M.schiene(r, -7.6, -5, 5, [{ x: -3.9, ziel: [-4.4, 2.2, -11] }, { x: -1.4, ziel: [-1.9, 2.4, -11] }, { x: 1.2, ziel: [1.2, 3, -11] }, { x: 3.8, ziel: [4.2, 3, -11] }].map((k) => ({ ...k, ton: '#fff1dc', staerke: 46 })));
  M.schiene(r, -2.2, -5, 5, [{ x: -3.4, ziel: [-6, 2.6, -3.4] }, { x: 3.4, ziel: [6, 2.6, -3.6] }].map((k) => ({ ...k, ton: '#fff1dc', staerke: 44 })));
  r.pflanze('monstera', -5.2, -9.9, 1.5, 'rund', '#e4e1d8').pflanze('farn', 5.3, -9.9, 0.8, 'staender', '#5b7466').pflanze('sansevieria', -5.35, -1.6, 0.85, 'rund', '#3d4a43');
  r.pflanze('efeu', -4.6, -10.72, 0.8, null, null, 2.56).pflanze('efeu', -2.2, -10.72, 0.7, null, null, 2.56);
  r.bank = null;
  return r;
}

/** 02 Leistungskern: Werkstatt mit Ziegelwand, Werkbank, Lochwand und Kupferrohren */
export function ferrum() {
  const r = new Raum('ferrum'), z = zufall(23);
  r.huelle = { wand: [{ bis: H, stoff: 'putz', ton: '#80705f' }], hinten: [{ bis: H, stoff: 'ziegel', ton: '#a5705a' }], decke: { stoff: 'putz', ton: '#4a433e' }, boden: { stoff: 'putz', ton: '#6d6761', kachel: 3 }, ziffer: '#f1dfcf', lage: [1.51, 0, 0.87] };
  M.abschluesse(r, { sockel: ['matt', '#201d1b'], gesims: null, hoehe: 0.16 });
  // Stahlträger mit Laufkatze und Kette
  for (const q of [-2.9, -6.6, -9.6]) r.bei(0, 7.16, q, 0, () => { for (const y of [-0.15, 0.15]) r.teil('matt', '#7b3f2a', quader(11.94, 0.03, 0.24), 0, y, 0); r.teil('matt', '#6f3826', quader(11.94, 0.28, 0.03), 0, 0, 0); });
  r.bei(2.7, 6.9, -6.6, 0, () => {
    r.teil('glanz', '#c79a2e', quader(0.46, 0.3, 0.34, 0.03), 0, -0.24, 0); for (const x of [-0.13, 0.13]) r.teil('metall', STAHL, zylinder(0.055, 0.3, 14), x, 0.0, 0, [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 13; i++) r.teil('metall', '#7d8287', ring(0.028, 0.007, 10, 5), 0, -0.43 - i * 0.058, 0, [0, i % 2 ? Math.PI / 2 : 0, 0]);
    r.teil('metall', '#7d8287', rohr([[0, -1.18, 0], [0, -1.28, 0], [0.07, -1.36, 0], [0, -1.45, 0], [-0.07, -1.38, 0]], 0.018, 8, 18));
  });
  // Kupferrohre über der Rückwand, mit Flanschen, Ventilrad und Manometer
  r.bei(0, 0, HINTEN, 0, () => {
    const linien = [[[-5.6, 0.2, 0.2], [-5.6, 3.1, 0.2], [-5.4, 3.4, 0.2], [-1, 3.4, 0.2], [2.2, 3.4, 0.2], [2.5, 3.1, 0.2], [2.5, 2.2, 0.2], [2.8, 1.9, 0.2], [5.7, 1.9, 0.2]], [[-5.25, 0.2, 0.2], [-5.25, 2.75, 0.2], [-5.05, 3.02, 0.2], [-1, 3.02, 0.2], [1.75, 3.02, 0.2], [2.05, 2.75, 0.2], [2.05, 1.75, 0.2], [2.35, 1.48, 0.2], [5.7, 1.48, 0.2]]];
    for (const p of linien) r.teil('metall', KUPFER, rohr(p, 0.065, 12, 60));
    r.teil('metall', '#7f858a', rohr([[-3.9, 7.4, 0.2], [-3.9, 3.8, 0.2], [-3.9, 3.45, 0.2]], 0.05, 10));
    for (const [x, y, v] of [[-5.6, 1.2, 1], [-5.25, 1.2, 1], [-3, 3.4, 0], [-3, 3.02, 0], [0.4, 3.4, 0], [0.4, 3.02, 0], [4.3, 1.9, 0], [4.3, 1.48, 0]]) {
      r.teil('metall', MESSING, zylinder(0.095, 0.05, 18), x, y, 0.2, v ? [0, 0, 0] : [0, 0, Math.PI / 2]);
      r.teil('matt', '#2a2725', quader(v ? 0.2 : 0.05, v ? 0.05 : 0.2, 0.14), x, y + (v ? 0.12 : 0), 0.07);
    }
    for (const [x, y, s] of [[-2.2, 3.4, 0.16], [3.4, 1.9, 0.14]]) { r.teil('glanz', '#9c2f1f', ring(s, 0.018, 26, 8), x, y, 0.42); for (let i = 0; i < 3; i++) r.teil('glanz', '#9c2f1f', quader(s * 2, 0.02, 0.014), x, y, 0.42, [0, 0, i * Math.PI / 3]); r.teil('metall', STAHL, zylinder(0.018, 0.2, 10), x, y, 0.33, [Math.PI / 2, 0, 0]); }
    for (const x of [-1.2, -0.75]) { r.teil('metall', MESSING, zylinder(0.13, 0.06, 26), x, 3.76, 0.22, [Math.PI / 2, 0, 0]); r.teil('matt', '#efe9dc', zylinder(0.112, 0.004, 26), x, 3.76, 0.252, [Math.PI / 2, 0, 0]); r.teil('matt', '#9c2f1f', quader(0.012, 0.09, 0.004, 0), x + 0.02, 3.785, 0.258, [0, 0, -0.6]); r.teil('metall', MESSING, zylinder(0.02, 0.24, 8), x, 3.55, 0.2); }
  });
  // Werkbank links mit Lochwand
  r.bei(-SEITE, 0, -6.0, Math.PI / 2, () => {
    r.teil('loch', '#5a5f63', quader(5.4, 1.5, 0.03, 0.004), 0, 2.0, 0.03); for (const y of [1.24, 2.76]) r.teil('matt', SCHWARZ, quader(5.5, 0.05, 0.06), 0, y, 0.03);
    r.teil('holz', '#b08a5e', quader(5.5, 0.08, 0.78), 0, 0.9, 0.42);
    for (const x of [-2.6, -0.9, 0.9, 2.6]) r.teil('matt', '#33383c', quader(0.07, 0.86, 0.66), x, 0.43, 0.4);
    for (let k = 0; k < 4; k++) { r.teil('glanz', '#8f3b22', quader(1.5, 0.19, 0.6, 0.01), -1.75, 0.75 - k * 0.21, 0.42); r.teil('metall', STAHL, quader(0.5, 0.02, 0.03), -1.75, 0.79 - k * 0.21, 0.735); }
    r.teil('holz', '#8c6c48', quader(3.4, 0.03, 0.6), 0.88, 0.2, 0.4);
    for (let k = 0; k < 4; k++) M.schachtel(r, 0.1 + k * 0.5, 0.215, 0.4, 0.42, 0.3, 0.42, ['#6c5a45', '#4e555b', '#7c4a35', '#59503f'][k]);
    // Werkzeug an der Lochwand
    const w = (x, f) => r.bei(x, 2.05, 0.05, 0, f);
    for (let i = 0; i < 6; i++) w(-2.45 + i * 0.17, () => { const l = 0.5 - i * 0.045; r.teil('metall', '#b9bec2', quader(0.026, l, 0.01, 0.003), 0, 0.3 - l / 2, 0.02); for (const s of [0, 1]) r.teil('metall', '#b9bec2', ring(0.028, 0.011, 14, 6, 5), 0, 0.3 - l * s, 0.02, [0, 0, s ? 0.6 : 2.2]); });
    for (let i = 0; i < 5; i++) w(-1.2 + i * 0.15, () => { r.teil('glanz', ['#b3452a', '#c79a2e'][i % 2], drehteil([[0, 0], [0.02, 0.005], [0.024, 0.06], [0.017, 0.12], [0, 0.13]], 10), 0, 0.16, 0.03); r.teil('metall', '#c3c7ca', zylinder(0.006, 0.22, 6), 0, 0.06, 0.03); });
    w(-0.2, () => { r.teil('holz', '#a9835a', zylinder(0.017, 0.4, 10), 0, 0, 0.03); r.teil('metall', '#6d7276', quader(0.2, 0.065, 0.065), 0, 0.2, 0.03); });
    w(0.25, () => { r.teil('holz', '#a9835a', quader(0.16, 0.13, 0.03), 0.17, 0.02, 0.02); r.teil('metall', '#c3c7ca', platte([[0.1, 0.09], [-0.36, 0.02], [-0.36, -0.02], [0.1, -0.05]], 0.006, 0.001), 0, 0.02, 0.02); });
    for (let i = 0; i < 4; i++) w(0.95 + i * 0.36, () => { r.teil('metall', [KUPFER, '#aeb3b7', KUPFER, MESSING][i], ring(0.1, 0.034, 24, 8), 0, 0.12, 0.05); for (let k = 0; k < 1; k++) r.teil('matt', SCHWARZ, zylinder(0.012, 0.14, 8), 0, 0.2, 0.07, [Math.PI / 2, 0, 0]); });
    // Auf der Bank: Schraubstock, Kühlkörper, Oszilloskop, Lötstation
    r.bei(2.2, 0.94, 0.52, 0, () => { r.teil('glanz', '#2f5d78', quader(0.2, 0.1, 0.24), 0, 0.05, 0); r.teil('glanz', '#2f5d78', quader(0.24, 0.12, 0.07), 0, 0.14, -0.05); r.teil('glanz', '#2f5d78', quader(0.24, 0.12, 0.07), 0, 0.14, 0.09); r.teil('metall', STAHL, zylinder(0.014, 0.26, 10), 0, 0.12, 0.2, [Math.PI / 2, 0, 0]); r.teil('metall', STAHL, zylinder(0.008, 0.22, 8), 0, 0.12, 0.32, [0, 0, Math.PI / 2]); });
    r.bei(0.9, 0.94, 0.36, 0, () => { r.teil('matt', '#d3cfc4', quader(0.46, 0.28, 0.24), 0, 0.15, 0); M.bild(r, 8, -0.07, 0.16, 0.27, 0.2, null, 0.112); for (let k = 0; k < 6; k++) r.teil('matt', '#4a4d50', zylinder(0.014, 0.02, 10), 0.13 + (k % 2) * 0.05, 0.22 - Math.floor(k / 2) * 0.06, 0.128, [Math.PI / 2, 0, 0]); });
    for (const [x, n] of [[0.15, 12], [-0.45, 9]]) r.bei(x, 0.94, 0.5, 0.2, () => { r.teil('metall', KUPFER, quader(n * 0.026, 0.03, 0.2), 0, 0.015, 0); for (let i = 0; i < n; i++) r.teil('metall', '#c3c7ca', quader(0.004, 0.12, 0.2, 0), (i - (n - 1) / 2) * 0.026, 0.09, 0); });
    r.bei(-1.6, 0.94, 0.4, 0, () => { r.teil('matt', '#2d4a5c', quader(0.24, 0.16, 0.2), 0, 0.08, 0); r.teil('matt', SCHWARZ, rohr([[0.12, 0.05, 0.05], [0.24, 0.02, 0.1], [0.34, 0.1, 0.05], [0.36, 0.16, 0]], 0.008)); r.teil('metall', STAHL, drehteil([[0.05, 0], [0.03, 0.06], [0.018, 0.16]], 12), 0.36, 0, 0); });
    // Gelenklampe über der Bank
    r.teil('matt', SCHWARZ, rohr([[1.55, 2.8, 0.05], [1.5, 2.95, 0.3], [1.4, 2.7, 0.55]], 0.012)); r.teil('glanz', '#c79a2e', drehteil([[0.12, -0.08], [0.09, 0], [0.03, 0.06], [0, 0.06]], 18), 1.4, 2.66, 0.55);
    r.teil('glimm', '#ffd9a6', zylinder(0.1, 0.004, 18), 1.4, 2.592, 0.55); r.strahler([1.4, 2.58, 0.55], [1.4, 0, 0.55], '#ffd2a0', 9, 0.9, 0.7);
  });
  // Rechts: Schwerlastregal mit Kühlern, Rohren und Spulen
  r.bei(SEITE, 0, -6.6, -Math.PI / 2, () => {
    M.regal(r, 4.2, 3.1, 0.6, 4, ['matt', '#3a4046'], (i, w, h, k) => {
      const q = (i * 2 + k) % 5;
      if (q === 0) for (let j = 0; j < 4; j++) { r.teil('metall', [KUPFER, MESSING][j % 2], drehteil([[0.05, 0], [0.17, 0], [0.17, 0.02], [0.13, 0.025], [0.13, 0.17], [0.17, 0.175], [0.17, 0.2], [0.05, 0.2]], 20), -w / 2 + 0.25 + j * 0.44, 0, 0); }
      else if (q === 1) for (let j = 0; j < 3; j++) M.schachtel(r, -w / 2 + 0.34 + j * 0.62, 0, 0, 0.54, 0.34, 0.46, ['#7a6a52', '#5b6167', '#8a5a3f'][j]);
      else if (q === 2) for (let j = 0; j < 9; j++) r.teil('metall', [KUPFER, '#9aa0a6'][j % 2], zylinder(0.045, 0.56, 14), -w / 2 + 0.3 + (j % 5) * 0.12 + (j > 4 ? 0.06 : 0), 0.05 + (j > 4 ? 0.08 : 0), 0, [Math.PI / 2, 0, 0]);
      else if (q === 3) for (let j = 0; j < 2; j++) r.bei(-w / 2 + 0.45 + j * 0.85, 0, 0, 0, () => { r.teil('matt', '#22262a', quader(0.62, 0.36, 0.12), 0, 0.18, 0); r.teil('matt', '#3c4248', ring(0.14, 0.012, 24, 6), 0, 0.18, 0.065); for (let b = 0; b < 7; b++) r.teil('matt', '#4c535a', quader(0.13, 0.05, 0.008, 0.002), Math.cos(b * 0.8976) * 0.07, 0.18 + Math.sin(b * 0.8976) * 0.07, 0.066, [0.5, 0, b * 0.8976]); });
      else { r.teil('glanz', '#8f3b22', quader(0.9, 0.3, 0.34, 0.02), -0.3, 0.15, 0); r.teil('metall', STAHL, rohr([[-0.55, 0.3, 0], [-0.5, 0.38, 0], [-0.1, 0.38, 0], [-0.05, 0.3, 0]], 0.014)); }
    }, { felder: 2, rueck: false });
    M.bild(r, 2, 0, 4.3, 2.1, 1.5, '#2b2725');
  });
  for (const x of [-2.2, 0, 2.2]) M.pendel(r, x, 4.55, -5.6, 'glocke', '#2f3b38', '#ffd7a4', 30);
  M.schiene(r, -7.9, -5.2, 5.2, [{ x: -4, ziel: [-4.2, 2.6, -11] }, { x: -1.3, ziel: [-1.3, 3, -11] }, { x: 1.4, ziel: [1.4, 3, -11] }, { x: 4.1, ziel: [4.3, 2.2, -11] }].map((k) => ({ ...k, ton: '#ffd9ae', staerke: 58 })), 6.6);
  M.schiene(r, -3, -5.2, 5.2, [{ x: 2.6, ziel: [6, 2.8, -4] }, { x: 3.2, ziel: [6, 2.4, -7] }, { x: -3, ziel: [-6, 2.6, -5] }].map((k) => ({ ...k, ton: '#ffd9ae', staerke: 54 })), 6.6);
  for (const s of [-1, 1]) M.strahlerkopf(r, [s * 3.2, 6.6, -4.2], [s * 6, 2.4, -6.2], '#ffd9ae', 52, 0.5);
  M.feuerloescher(r, 5.86, -2.0, -Math.PI / 2);
  r.pflanze('gummibaum', 5.2, -10.1, 2.0, 'rund', '#8a5a3f').pflanze('sansevieria', -5.3, -10.0, 0.9, 'kegel', '#3b3a38').pflanze('aloe', -5.5, -7.8, 0.32, 'klein', '#a5603f', 0.94);
  return r;
}

/** 03 Leitstand: Akustikfelder, Ladenischen, Pult mit Bildschirmen, Ringleuchte */
export function agentdock() {
  const r = new Raum('agentdock');
  r.huelle = { wand: [{ bis: H, stoff: 'putz', ton: '#43506f' }], decke: { stoff: 'putz', ton: '#323a4e' }, boden: { stoff: 'teppich', ton: '#4a5878' }, ziffer: '#dfe7fb' };
  M.abschluesse(r, { sockel: ['matt', '#1c2130'], gesims: null });
  // Sechseckige Akustikfelder an der Rückwand
  const toene = ['#38466b', '#4a5b8a', '#5b6fa6', '#2e3956', '#6f86c2'], z = zufall(7), R = 0.46;
  const hex = Array.from({ length: 6 }, (_, i) => [Math.cos(i / 6 * Math.PI * 2) * (R - 0.012), Math.sin(i / 6 * Math.PI * 2) * (R - 0.012)]);
  r.bei(0, 0, HINTEN, 0, () => {
    for (let i = -8; i <= 8; i++) for (let j = 0; j < 7; j++) {
      const x = i * R * 1.5, y = 3.25 + j * R * 1.732 + (i & 1 ? R * 0.866 : 0);
      if (Math.abs(x) > 5.5 || y > 6.9 || (x < -0.8 && x > -5.4 && y > 3.9 && y < 5.9) || z() < 0.16) continue;
      const d = [0.03, 0.05, 0.075][Math.floor(z() * 3)];
      r.teil('stoff', toene[Math.floor(z() * 5)], platte(hex, d, 0.012), x, y, d / 2);
    }
    // Ladenischen: gepolsterte Rückenschale, seitliche Lichtlinien, Bodenplatte
    for (let k = -2; k <= 2; k++) r.bei(k * 2.15, 0, 0, 0, () => {
      r.teil('matt', '#222a3d', quader(1.6, 2.62, 0.2, 0.05), 0, 1.33, 0.1);
      r.teil('stoff', '#52628f', quader(1.2, 2.1, 0.06, 0.03), 0, 1.36, 0.21);
      for (const s of [-1, 1]) { r.teil('matt', '#c9cedb', quader(0.1, 2.62, 0.42, 0.03), s * 0.78, 1.33, 0.2); r.teil('glimm', '#9fbcff', quader(0.014, 2.1, 0.014, 0), s * 0.715, 1.36, 0.36); r.flaeche([s * 0.7, 1.36, 0.36], [0, 1.05, 0], [0, 0, 0.012], [-s, 0, 0], '#8fb0ff', 7); }
      r.teil('matt', '#c9cedb', quader(1.66, 0.12, 0.44, 0.03), 0, 2.68, 0.21); r.teil('metall', STAHL, zylinder(0.34, 0.05, 28), 0, 0.045, 0.46);
      r.teil('glanz', '#11151f', quader(0.4, 0.12, 0.02), 0, 2.2, 0.245);
    });
  });
  // Pult links
  r.bei(-4.95, 0, -4.7, Math.PI / 2, () => {
    r.teil('matt', '#c9cedb', quader(3.6, 0.05, 0.86, 0.018), 0, 0.77, 0); for (const s of [-1, 1]) r.teil('matt', '#c9cedb', quader(0.06, 0.75, 0.8, 0.02), s * 1.72, 0.38, 0);
    r.teil('matt', '#2b3550', quader(3.4, 0.55, 0.04), 0, 0.46, -0.36);
    for (const [x, ry, nr] of [[-1.12, 0.32, 0], [0, 0, 9], [1.12, -0.32, 0]]) M.monitor(r, x, 0.795, -0.16 + Math.abs(ry) * 0.35, ry, 1.02, 0.6, nr);
    for (const x of [-0.7, 0.75]) { r.teil('matt', '#1b2030', quader(0.5, 0.022, 0.17, 0.006), x, 0.806, 0.2); for (let q = 0; q < 4; q++) r.teil('matt', '#8f98ad', quader(0.46, 0.008, 0.026, 0.002), x, 0.821, 0.145 + q * 0.035); r.teil('matt', '#1b2030', kugel(0.034, 12), x + 0.36, 0.8, 0.2); }
    r.teil('glanz', '#c9cedb', drehteil([[0, 0], [0.036, 0], [0.042, 0.1], [0.037, 0.1], [0.032, 0.01]], 18), 1.55, 0.796, 0.2);
    M.drehstuhl(r, -0.6, 0.75, Math.PI + 0.3, '#53669a'); M.drehstuhl(r, 0.75, 0.8, Math.PI - 0.25, '#53669a');
  });
  // Seitenwände: senkrechte Filzrippen und Geräteschränke
  M.waende(r, (l, s) => {
    const n = Math.floor(l / 0.3);
    for (let i = 0; i < n; i++) { const x = -l / 2 + 0.15 + i * (l - 0.3) / (n - 1); r.teil('stoff', i % 4 === 1 ? '#6f86c2' : '#3b4868', quader(0.09, 3.3, 0.09, 0.03, 1.2), x, 4.3 + Math.sin(i * 0.5) * 0.35, 0.05); }
    r.teil('matt', '#1c2130', quader(l, 0.05, 0.12), 0, 2.45, 0.06);
    if (s === 'rechts') r.bei(1.6, 0, 0, 0, () => { for (let k = 0; k < 4; k++) { r.teil('matt', '#c9cedb', quader(0.82, 1.9, 0.5, 0.02), -1.3 + k * 0.86, 0.98, 0.26); for (let q = 0; q < 6; q++) r.teil('matt', '#2b3550', quader(0.6, 0.022, 0.008, 0), -1.3 + k * 0.86, 1.45 + q * 0.055, 0.512); r.teil('metall', STAHL, quader(0.02, 0.24, 0.03), -1.3 + k * 0.86 + 0.32, 1.02, 0.52); r.teil('glimm', '#9fbcff', quader(0.16, 0.012, 0.004, 0), -1.3 + k * 0.86 - 0.24, 1.84, 0.512); } });
    else M.bild(r, 0, -3.4, 1.65, 1.3, 1.1, '#1c2130');
  }, ['links', 'rechts']);
  // Ringleuchte über dem Kern
  for (const [R2, y] of [[1.9, 5.3], [1.2, 5.75]]) { r.teil('matt', '#c9cedb', ring(R2, 0.05, 64, 8), 0, y, -5.4, [Math.PI / 2, 0, 0]); r.teil('glimm', '#dfe8ff', ring(R2, 0.022, 64, 6), 0, y - 0.045, -5.4, [Math.PI / 2, 0, 0]); for (let i = 0; i < 3; i++) { const a = i * 2.094 + R2; r.teil('matt', SCHWARZ, zylinder(0.004, H - y, 5), Math.cos(a) * R2, (H + y) / 2, -5.4 + Math.sin(a) * R2); } for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; r.strahler([Math.cos(a) * R2, y - 0.08, -5.4 + Math.sin(a) * R2], [Math.cos(a) * R2 * 1.2, 0, -5.4 + Math.sin(a) * R2 * 1.2], '#dfe8ff', 11, 1.3, 0.8); } }
  M.schiene(r, -7.7, -5.2, 5.2, [-4.3, -2.15, 0, 2.15, 4.3].map((x) => ({ x, ziel: [x, 3.2, -11], ton: '#eaf0ff', staerke: 52, winkel: 0.4 })));
  M.schiene(r, -3.2, -5.2, 5.2, [{ x: -3.2, ziel: [-6, 2.5, -4.4] }, { x: 3.2, ziel: [6, 2.5, -4.6] }].map((k) => ({ ...k, ton: '#eaf0ff', staerke: 50, winkel: 0.5 })));
  r.pflanze('strelitzie', 5.1, -9.9, 2.3, 'rund', '#c9cedb').pflanze('monstera', -5.15, -8.6, 1.4, 'rund', '#c9cedb').pflanze('sansevieria', 5.3, -2.3, 0.95, 'kegel', '#2e3956');
  // Unter der Tafel; neben dem Eingang stehen Schränke und Pflanze
  r.bank = { x: B - 0.65, z: -7.85 };
  return r;
}

/** 04 Spielhalle: Leuchtlinien, Planetenmobile, Flipper, Gewinnregal */
export function orbit() {
  const r = new Raum('orbit'), z = zufall(41);
  r.huelle = { wand: [{ bis: 1.15, stoff: 'stoff', ton: '#38306a' }, { bis: H, stoff: 'putz', ton: '#3a4378' }], decke: { stoff: 'putz', ton: '#262b52' }, boden: { stoff: 'spielteppich', ton: '#c4cce0' }, ziffer: '#cfe0ff', lage: [-1.89, 0.15, 0.41] };
  M.abschluesse(r, { sockel: ['matt', '#12142a'], gesims: null });
  M.waende(r, (l) => { r.teil('metall', '#8a93b8', quader(l, 0.05, 0.04), 0, 1.17, 0.02); });
  const roehre = (ton, p, zu = false, q = 0.016) => { r.teil('glimm', ton, rohr(p, q, 7, p.length * 6, zu)); };
  const kreis = (x, y, zz, a, b, n = 20, dreh = 0) => Array.from({ length: n }, (_, i) => { const w = i / n * 6.283; const u = Math.cos(w) * a, v = Math.sin(w) * b; return [x + u * Math.cos(dreh) - v * Math.sin(dreh), y + u * Math.sin(dreh) + v * Math.cos(dreh), zz]; });
  // Leuchtlinien: Ringplanet links, Rakete rechts, Linien neben dem Bildschirm
  r.bei(-SEITE, 0, -5.2, Math.PI / 2, () => {
    r.teil('matt', '#1a1d38', drehteil([[0, 0], [1.45, 0], [1.45, 0.03], [0, 0.03]], 48), 0, 3.6, 0.02, [Math.PI / 2, 0, 0]);
    roehre('#79b8ff', kreis(0, 3.6, 0.1, 0.78, 0.78), true); roehre('#ff8fc4', kreis(0, 3.6, 0.13, 1.42, 0.34, 26, 0.35), true); roehre('#79b8ff', [[-0.6, 3.95, 0.1], [0, 4.05, 0.1], [0.55, 3.98, 0.1]]); 
    for (const [x, y] of [[-2.2, 4.6], [2.3, 4.3], [1.9, 2.6], [-2, 2.5], [2.9, 3.3], [-3.1, 3.5]]) { for (const a of [0, 1.5708]) r.teil('glimm', '#ffe08a', quader(0.24, 0.018, 0.018, 0.004), x, y, 0.06, [0, 0, a]); }
    r.lampe([0, 3.6, 0.35], '#7fb4ff', 1.6, 0.5); r.lampe([0, 3.3, 0.35], '#ff86bd', 0.9, 0.5);
  });
  r.bei(SEITE, 0, -5.8, -Math.PI / 2, () => {
    const p = [[0, 5.2, 0.1], [-0.36, 4.55, 0.1], [-0.38, 3.6, 0.1], [-0.38, 3.2, 0.1], [0.38, 3.2, 0.1], [0.38, 3.6, 0.1], [0.36, 4.55, 0.1]];
    roehre('#a8d4ff', p, true); roehre('#ff8fc4', kreis(0, 4.35, 0.1, 0.16, 0.16, 14), true); for (const s of [-1, 1]) roehre('#ff8fc4', [[s * 0.38, 3.75, 0.1], [s * 0.78, 3.3, 0.1], [s * 0.78, 2.95, 0.1], [s * 0.38, 3.25, 0.1]]);
    roehre('#ffe08a', [[-0.2, 3.1, 0.1], [-0.12, 2.75, 0.1], [0, 2.55, 0.1], [0.12, 2.75, 0.1], [0.2, 3.1, 0.1]]);
    r.lampe([0, 3.9, 0.35], '#8fc0ff', 1.8, 0.5); r.lampe([0, 2.9, 0.35], '#ffb0a0', 0.8, 0.4);
    // Gewinnregal
    r.bei(2.9, 0, 0, 0, () => M.regal(r, 1.9, 2.3, 0.4, 4, ['matt', '#4a3f86'], (i, w) => {
      for (let k = 0; k < 4; k++) { const x = -w / 2 + 0.22 + k * 0.46, f = ['#d9a93c', '#4fa8d8', '#d8639a', '#66b98a'][(i + k) % 4];
        if ((i + k) % 3 === 0) { r.teil('metall', MESSING, drehteil([[0, 0], [0.07, 0], [0.06, 0.03], [0.016, 0.06], [0.016, 0.12], [0.07, 0.17], [0.09, 0.29], [0.08, 0.29], [0.05, 0.18], [0, 0.14]], 18), x, 0, 0); for (const s of [-1, 1]) r.teil('metall', MESSING, ring(0.04, 0.007, 14, 6), x + s * 0.1, 0.23, 0); }
        else if ((i + k) % 3 === 1) { r.teil('stoff', f, kugel(0.1, 14), x, 0.11, 0); r.teil('stoff', f, kugel(0.075, 14), x, 0.26, 0.01); for (const s of [-1, 1]) { r.teil('stoff', f, kugel(0.03, 8), x + s * 0.055, 0.325, 0); r.teil('matt', SCHWARZ, kugel(0.009, 6), x + s * 0.028, 0.275, 0.078); } }
        else { r.teil('matt', f, quader(0.24, 0.3, 0.12), x, 0.15, 0); r.teil('matt', WEISS, quader(0.18, 0.1, 0.002, 0), x, 0.2, 0.062); } }
    }));
  });
  r.bei(0, 0, HINTEN, 0, () => { for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { roehre(['#79b8ff', '#b79bff', '#ff8fc4'][k], [[s * (3.75 + k * 0.22), 1.5, 0.08], [s * (3.75 + k * 0.22), 3, 0.08], [s * (3.75 + k * 0.22), 4.6 + k * 0.25, 0.08]], false, 0.013); r.flaeche([s * (3.75 + k * 0.22), 3.1, 0.1], [0, 1.6, 0], [0.012, 0, 0], [0, 0, 1], ['#79b8ff', '#b79bff', '#ff8fc4'][k], 5); r.lampe([s * (3.75 + k * 0.22), 2.4 + k * 0.7, 0.28], ['#79b8ff', '#b79bff', '#ff8fc4'][k], 0.9, 0.2); } });
  // Flipperautomat rechts vorn
  r.bei(4.7, 0, -3.35, -Math.PI / 2 + 0.25, () => {
    for (const x of [-1, 1]) for (const q of [-1, 1]) r.teil('metall', STAHL, quader(0.05, 0.75, 0.05), x * 0.29, 0.37, q * 0.58);
    r.teil('glanz', '#3b2a78', quader(0.68, 0.3, 1.34, 0.02), 0, 0.86, 0, [0.08, 0, 0]); r.teil('matt', '#1d4d7a', quader(0.58, 0.01, 1.2, 0), 0, 1.02, 0, [0.08, 0, 0]);
    for (const x of [-1, 1]) r.teil('metall', STAHL, quader(0.03, 0.04, 1.34), x * 0.33, 1.045, 0, [0.08, 0, 0]);
    for (const [x, q, f] of [[-0.12, -0.3, '#ff8fc4'], [0.12, -0.34, '#79b8ff'], [0, -0.12, '#ffe08a']]) { r.teil('glanz', WEISS, zylinder(0.055, 0.05, 18), x, 1.05 - q * 0.08, q); r.teil('glimm', f, zylinder(0.04, 0.012, 18), x, 1.082 - q * 0.08, q); }
    for (const s of [-1, 1]) r.teil('glanz', '#c23b57', quader(0.15, 0.02, 0.03, 0.008), s * 0.1, 0.995, 0.42, [0, s * 0.45, 0]);
    r.teil('glas', '#ffffff', quader(0.62, 0.006, 1.24, 0), 0, 1.09, 0, [0.08, 0, 0]);
    r.teil('glanz', '#3b2a78', quader(0.74, 0.82, 0.24, 0.02), 0, 1.5, -0.62); M.bild(r, 12, 0, 1.55, 0.64, 0.64, null, -0.495);
  });
  // Barhocker und Wechselautomat
  for (const [x, q] of [[-1.35, -3.9], [1.35, -3.9], [3.5, -2.5]]) r.bei(x, 0, q, 0, () => { r.teil('metall', STAHL, drehteil([[0, 0], [0.2, 0], [0.2, 0.015], [0.03, 0.04], [0.03, 0.62], [0, 0.62]], 22)); r.teil('metall', STAHL, ring(0.15, 0.011, 24, 6), 0, 0.24, 0, [Math.PI / 2, 0, 0]); r.teil('glanz', ['#a83260', '#2f66b0', '#a83260'][Math.round(q * 2) & 1], drehteil([[0, 0], [0.18, 0], [0.2, 0.03], [0.19, 0.08], [0, 0.1]], 22), 0, 0.62, 0); });
  r.bei(-SEITE, 0, -8.6, Math.PI / 2, () => { r.teil('glanz', '#2f66b0', quader(0.7, 1.6, 0.5, 0.03), 0, 0.82, 0.26); r.teil('metall', STAHL, quader(0.5, 0.36, 0.02), 0, 1.2, 0.515); r.teil('matt', SCHWARZ, quader(0.02, 0.09, 0.01, 0), -0.12, 1.24, 0.528); r.teil('matt', SCHWARZ, quader(0.4, 0.14, 0.08), 0, 0.5, 0.5); r.teil('glimm', '#ffe08a', quader(0.4, 0.07, 0.01, 0), 0.0, 1.5, 0.512); });
  M.bild(r, 0, 0, 0, 0.001, 0.001, null, -3); r.bilder.pop();
  r.bei(-SEITE, 0, -2.0, Math.PI / 2, () => { M.bild(r, 3, 0, 2.6, 1.1, 1.5, '#8a93b8'); });
  // Planetenmobile unter der Decke, Sterne an der Decke
  const pl = [[-2.6, 5.7, -4.2, 0.34, '#d08a4e'], [-0.6, 6.1, -7.6, 0.24, '#5d8fd0'], [2.4, 5.8, -6.9, 0.42, '#c9a86a'], [3.6, 6.2, -3.4, 0.2, '#b05a48'], [0.9, 6.3, -3.2, 0.15, '#9aa3b5']];
  for (const [x, y, q, R, f] of pl) { r.teil('matt', f, kugel(R, 26), x, y, q); r.teil('matt', SCHWARZ, zylinder(0.003, H - y - R, 4), x, (H + y + R) / 2, q); }
  r.teil('matt', '#e0cb9a', drehteil([[0.56, 0], [0.82, 0], [0.82, 0.012], [0.56, 0.012]], 48), 2.4, 5.8, -6.9, [0.35, 0, 0.2]);
  for (let i = 0; i < 70; i++) { const x = (z() - 0.5) * 11.4, q = -0.9 - z() * 9.9; if (Math.abs(x) < 4.5 && q < -4 && q > -5.6) continue; r.teil('glimm', ['#dfe8ff', '#fff0cf'][i & 1], drehteil([[0, 0], [0.012 + z() * 0.012, 0]], 6), x, H - 0.03, q, [Math.PI, 0, 0]); }
  M.schiene(r, -7.4, -5.2, 5.2, [{ x: -4.6, ziel: [-5, 2.4, -11] }, { x: 4.6, ziel: [5, 2.4, -11] }, { x: 0, ziel: [0, 5.9, -11] }].map((k) => ({ ...k, ton: '#cddcff', staerke: 40, winkel: 0.45 })));
  M.schiene(r, -2.4, -5.2, 5.2, [{ x: -3, ziel: [-6, 2.6, -3.6] }, { x: 3, ziel: [6, 2.4, -3.8] }, { x: -1, ziel: [-1.4, 0, -4.2] }, { x: 1, ziel: [1.4, 0, -4.2] }].map((k) => ({ ...k, ton: '#dfe6ff', staerke: 46, winkel: 0.5 })));
  r.pflanze('sansevieria', 5.35, -9.9, 1.0, 'kegel', '#5a4fa0').pflanze('monstera', -5.2, -10.0, 1.3, 'rund', '#4a3f86');
  return r;
}

/** 05 Serverraum: gelochte Wandbleche, Klimagerät, Kabelpritschen, Verteilerschrank */
export function server() {
  const r = new Raum('server'), z = zufall(55);
  r.bank = null;
  r.huelle = { wand: [{ bis: 3.4, stoff: 'loch', ton: '#a9b1b8' }, { bis: H, stoff: 'putz', ton: '#5c6772' }], decke: { stoff: 'putz', ton: '#4b545e' }, boden: null, ziffer: '#eef3f8', lage: [0, 0.85, 0.9] };
  M.abschluesse(r, { sockel: ['matt', '#22272c'], gesims: null });
  M.waende(r, (l, s) => {
    r.teil('metall', '#8b949c', quader(l, 0.06, 0.05), 0, 3.42, 0.025);
    const n = Math.round(l / 1.2); for (let i = 0; i <= n; i++) r.teil('matt', '#7d868e', quader(0.05, 3.3, 0.035, 0.006), -l / 2 + 0.025 + i * (l - 0.05) / n, 1.72, 0.018);
    // Kabelpritsche rundum mit Bündeln
    for (const q of [0.12, 0.5]) r.teil('metall', '#9aa2a9', quader(l - 0.3, 0.07, 0.02), 0, 4.35, q);
    for (let i = 0; i < l / 0.35; i++) r.teil('metall', '#9aa2a9', quader(0.03, 0.02, 0.38), -l / 2 + 0.3 + i * 0.35, 4.33, 0.31);
    for (let i = 0; i < 4; i++) r.teil('matt', '#7d868e', quader(0.04, 0.4, 0.5), -l / 2 + 0.7 + i * (l - 1.4) / 3, 4.16, 0.26);
    M.buendel(r, [[-l / 2 + 0.2, 4.4, 0.3], [-l / 5, 4.4, 0.27], [l / 5, 4.4, 0.33], [l / 2 - 0.2, 4.4, 0.3]], 0.022, ['#2c62a8', '#2c62a8', '#c9a13a', '#3a3f45', '#3a3f45', '#a8412f', '#2c62a8'], [0, 0.004, 0.046]);
    if (s === 'hinten') for (const x of [-3, 0, 3]) M.buendel(r, [[x - 0.4, 4.4, 0.35], [x - 0.1, 4.36, 0.6], [x, 4.0, 1.5], [x, 3.4, 2.9], [x, 3.12, 3.5]], 0.02, ['#2c62a8', '#c9a13a', '#3a3f45', '#2c62a8'], [0.045, 0, 0]);
  });
  // Klimagerät links
  r.bei(-SEITE, 0, -4.6, Math.PI / 2, () => {
    r.teil('glanz', '#d5d9dc', quader(2.4, 2.3, 0.8, 0.02), 0, 1.2, 0.42);
    for (const s of [-1, 1]) { for (let i = 0; i < 11; i++) r.teil('matt', '#3c4349', quader(0.98, 0.035, 0.03, 0.004), s * 0.58, 0.3 + i * 0.075, 0.82, [0.5, 0, 0]); r.teil('matt', '#c3c8cc', quader(1.06, 0.95, 0.02), s * 0.58, 1.72, 0.825); r.teil('metall', STAHL, quader(0.02, 0.18, 0.03), s * 0.16, 1.66, 0.84); }
    r.teil('glanz', '#11161b', quader(0.32, 0.2, 0.012), 0.58, 1.95, 0.838); r.teil('glimm', '#8fd0ff', quader(0.2, 0.012, 0.004, 0), 0.58, 1.93, 0.846);
    for (const x of [-0.7, -0.45]) r.teil('matt', x < -0.5 ? '#2f6fa8' : '#a8412f', rohr([[x, 2.3, 0.4], [x, 3.4, 0.4], [x, 3.8, 0.35], [x, 4.6, 0.3], [x, 7.5, 0.3]], 0.055, 10));
  });
  // Batterieschrank und Ersatzregal links hinten
  r.bei(-SEITE, 0, -8.4, Math.PI / 2, () => M.regal(r, 2.4, 2.3, 0.5, 4, ['matt', '#4c555d'], (i, w) => { for (let k = 0; k < (i ? 5 : 3); k++) { const b = w / (i ? 5 : 3); if (i === 0) { r.teil('matt', '#24292e', quader(b - 0.06, 0.34, 0.4), -w / 2 + (k + 0.5) * b, 0.17, 0); r.teil('matt', '#a8412f', quader(0.05, 0.03, 0.05), -w / 2 + (k + 0.5) * b - 0.1, 0.355, 0); } else M.schachtel(r, -w / 2 + (k + 0.5) * b, 0, 0, b - 0.05, 0.2 + z() * 0.16, 0.38, ['#7e6d53', '#5a646d', '#3d6186'][Math.floor(z() * 3)]); } }));
  // Verteilerschrank rechts: Patchfelder mit farbigen Kabeln
  r.bei(SEITE, 0, -7.6, -Math.PI / 2, () => {
    r.teil('matt', '#1e2226', quader(1.9, 2.2, 0.12), 0, 1.75, 0.08);
    for (let q = 0; q < 6; q++) { const y = 2.6 - q * 0.33; r.teil('metall', '#8e969d', quader(1.7, 0.12, 0.05), 0, y, 0.165); for (let i = 0; i < 20; i++) r.teil('matt', '#0f1113', quader(0.045, 0.04, 0.01, 0), -0.76 + i * 0.08, y, 0.187); }
    for (let i = 0; i < 26; i++) { const a = Math.floor(z() * 5), x0 = -0.76 + Math.floor(z() * 20) * 0.08, x1 = -0.76 + Math.floor(z() * 20) * 0.08, y0 = 2.6 - a * 0.33, y1 = y0 - 0.33, d = 0.1 + z() * 0.1; r.teil('matt', ['#2c62a8', '#c9a13a', '#a8412f', '#4f8f5a', '#8e969d'][Math.floor(z() * 5)], rohr([[x0, y0, 0.19], [x0, y0 - 0.05, 0.19 + d], [(x0 + x1) / 2, (y0 + y1) / 2 - 0.05, 0.2 + d], [x1, y1 + 0.04, 0.19 + d], [x1, y1, 0.19]], 0.008, 5, 14)); }
    M.feuerloescher(r, 1.7, 0.02, 0);
  });
  // Rechts vorn: Werkzeugwagen und Leiter
  r.bei(5.3, 0.04, -5.75, -Math.PI / 2, () => { r.teil('glanz', '#2f5d8c', quader(0.7, 0.72, 0.42, 0.012), 0, 0.5, 0); for (let i = 0; i < 4; i++) { r.teil('glanz', '#386da3', quader(0.64, 0.15, 0.02), 0, 0.25 + i * 0.165, 0.215); r.teil('metall', STAHL, quader(0.4, 0.014, 0.02), 0, 0.3 + i * 0.165, 0.235); } for (const x of [-1, 1]) for (const q of [-1, 1]) r.teil('matt', SCHWARZ, zylinder(0.05, 0.03, 12), x * 0.28, 0.07, q * 0.15, [0, 0, Math.PI / 2]); r.teil('matt', SCHWARZ, quader(0.62, 0.012, 0.36), 0, 0.87, 0); r.teil('metall', '#c3c7ca', quader(0.24, 0.02, 0.04), -0.1, 0.89, 0.04, [0, 0.4, 0]); });
  r.bei(SEITE - 0.18, 0.04, -9.6, -Math.PI / 2, () => { for (const s of [-1, 1]) r.teil('metall', '#b3b9be', quader(0.06, 3.0, 0.03), s * 0.21, 1.48, 0.12, [-0.09, 0, 0]); for (let i = 0; i < 9; i++) r.teil('metall', '#b3b9be', quader(0.4, 0.025, 0.05), 0, 0.25 + i * 0.3, 0.12 + (1.23 - i * 0.3) * 0.09, [0, 0, 0]); });
  for (const x of [-1.5, 1.5]) M.balkenleuchte(r, x, 5.6, -5.4, 6.2, Math.PI / 2, '#eaf4ff', 9, '#c3c9ce');
  M.schiene(r, -8.2, -5.2, 5.2, [-4, -1.4, 1.4, 4].map((x) => ({ x, ziel: [x, 2.2, -11], ton: '#e6f1ff', staerke: 44, winkel: 0.42 })));
  for (const s of [-1, 1]) for (const q of [-3.4, -7.4]) M.strahlerkopf(r, [s * 3.4, 6.9, q], [s * 6, 2.4, q - 0.4], '#e6f1ff', 42, 0.48);
  r.pflanze('sansevieria', -5.4, -2.2, 0.9, 'kegel', '#d5d9dc').pflanze('gummibaum', 5.2, -2.3, 1.7, 'rund', '#d5d9dc');
  return r;
}

/** 06 Lesesaal: Bücherwände, Kassettendecke, Leseplatz */
export function countdown() {
  const r = new Raum('countdown');
  r.huelle = { wand: [{ bis: H, stoff: 'putz', ton: '#7d5f42' }], hinten: [{ bis: H, stoff: 'putz', ton: '#5a6a5c' }], decke: { stoff: 'holz', ton: '#8d6c4c' }, boden: { stoff: 'diele', ton: '#b5a08a' }, ziffer: '#f3e6cf' };
  const h = '#96704c', d = '#7c5a3c', f = ['#7a2e26', '#2f4a5f', '#33523f', '#a5803f', '#4a3a55', '#8a5a34', '#d5c7a8', '#27313a', '#5e2a35'];
  M.abschluesse(r, { sockel: ['holz', d], gesims: ['holz', h], hoehe: 0.22 });
  r.bei(0, 0, HINTEN, 0, () => M.kassetten(r, 2 * SEITE, 0.22, 1.5, 9, ['holz', h], ['holz', '#a57d56']));
  const wand = (l0, seed, n) => {
    const w = l0 / n;
    for (let k = 0; k < n; k++) r.bei(-l0 / 2 + (k + 0.5) * w, 0, 0, 0, () => {
      r.teil('holz', h, quader(w - 0.02, 0.8, 0.46), 0, 0.42, 0.23); for (const s of [-1, 1]) { r.teil('holz', '#a57d56', quader(w / 2 - 0.1, 0.6, 0.02, 0.01), s * w / 4, 0.45, 0.465); r.teil('metall', MESSING, kugel(0.018, 10), s * 0.05, 0.5, 0.49); }
      r.bei(0, 0.8, 0, 0, () => M.regal(r, w, 3.4, 0.33, 9 - 1, ['holz', h], (i, b) => M.buecher(r, b, seed * 97 + k * 31 + i * 7, f, 0.31), { rueck: true }));
      r.teil('holz', d, quader(w + 0.02, 0.14, 0.4), 0, 4.27, 0.2);
      // Regalleuchte
      r.teil('metall', MESSING, rohr([[0, 4.34, 0.36], [0, 4.46, 0.44], [0, 4.44, 0.6]], 0.01)); r.teil('metall', MESSING, zylinder(0.035, 0.34, 14), 0, 4.42, 0.62, [0, 0, Math.PI / 2]);
      r.strahler([0, 4.38, 0.66], [0, 1.6, 0.3], '#ffd9a0', 13, 0.75, 0.9);
    });
  };
  r.bei(-SEITE, 0, -5.7, Math.PI / 2, () => wand(4.8, 3, 4));
  r.bei(SEITE, 0, -6.6, -Math.PI / 2, () => {
    wand(6.0, 5, 5);
    // Bücherleiter auf Schiene
    r.teil('metall', MESSING, zylinder(0.016, 6.0, 10), 0, 3.72, 0.4, [0, 0, Math.PI / 2]);
    r.bei(1.1, 0, 0, 0, () => { const n = -0.17; for (const s of [-1, 1]) { r.teil('holz', '#b88a5c', quader(0.045, 3.75, 0.07), s * 0.22, 1.87, 0.72, [n, 0, 0]); r.teil('metall', MESSING, zylinder(0.05, 0.03, 14), s * 0.22, 0.05, 1.04, [0, 0, Math.PI / 2]); } for (let i = 0; i < 11; i++) { const y = 0.3 + i * 0.32; r.teil('holz', '#b88a5c', quader(0.42, 0.03, 0.09), 0, y, 0.72 - (y - 1.87) * 0.1717); } });
  });
  // Leseplatz rechts vorn: Sessel, Beistelltisch, Stehlampe
  M.laeufer(r, 3.9, -4.0, 2.5, 3.2, '#7d3b32', '#c9a86a');
  r.bei(4.45, 0, -4.9, -0.95, () => {
    const t = '#5b6f55';
    r.teil('stoff', t, quader(0.86, 0.26, 0.8, 0.07), 0, 0.34, 0.02); r.teil('stoff', '#677c60', quader(0.6, 0.15, 0.66, 0.06), 0, 0.5, 0.06); r.teil('stoff', t, quader(0.8, 0.82, 0.2, 0.09), 0, 0.8, -0.34, [-0.16, 0, 0]);
    for (const s of [-1, 1]) { r.teil('stoff', t, quader(0.17, 0.46, 0.8, 0.07), s * 0.42, 0.46, 0.02); for (const q of [-0.28, 0.32]) r.teil('holz', d, drehteil([[0.03, 0.2], [0.018, 0], [0, 0]], 12), s * 0.34, 0, q); }
    r.teil('stoff', '#c9a86a', quader(0.36, 0.34, 0.12, 0.05), 0.04, 0.74, -0.16, [-0.3, 0, 0.2]);
  });
  r.bei(3.2, 0, -5.15, 0, () => { r.teil('holz', h, drehteil([[0, 0.52], [0.27, 0.52], [0.28, 0.54], [0.27, 0.56], [0, 0.56]], 30)); r.teil('metall', MESSING, drehteil([[0, 0], [0.18, 0], [0.18, 0.012], [0.02, 0.03], [0.02, 0.52], [0, 0.52]], 20)); for (let i = 0; i < 3; i++) r.teil('matt', f[i], quader(0.2, 0.03, 0.14, 0.004), -0.06, 0.578 + i * 0.031, 0.02, [0, 0.3 * i - 0.2, 0]); r.teil('glanz', WEISS, drehteil([[0, 0], [0.03, 0], [0.04, 0.07], [0.034, 0.07], [0.026, 0.01]], 16), 0.14, 0.56, 0.08); });
  r.bei(5.3, 0, -3.5, 0, () => { r.teil('metall', MESSING, drehteil([[0, 0], [0.16, 0], [0.16, 0.02], [0.014, 0.04], [0.014, 1.5], [0, 1.5]], 20)); r.teil('stoff', '#e8d7b4', drehteil([[0.25, 0], [0.16, 0.3]], 28), 0, 1.42, 0); r.teil('glimm', '#ffdca6', drehteil([[0, 0], [0.235, 0]], 24), 0, 1.44, 0); r.strahler([0, 1.4, 0], [0, 0, 0], '#ffd49a', 12, 1.1, 0.7); r.strahler([0, 1.75, 0], [0, 7, 0], '#ffd49a', 7, 0.7, 0.9); });
  // Lesepult mit Globus links vorn
  r.bei(-5.35, 0, -1.95, Math.PI / 2, () => { M.tisch(r, 1.3, 0.78, 0.6, ['holz', h], ['holz', d]); r.teil('metall', MESSING, drehteil([[0, 0], [0.12, 0], [0.11, 0.02], [0.012, 0.04], [0.012, 0.1], [0, 0.1]], 20), 0.3, 0.78, 0); r.teil('glanz', '#54748a', kugel(0.17, 24), 0.3, 1.07, 0); r.teil('metall', MESSING, ring(0.19, 0.008, 36, 6, 3.6), 0.3, 1.07, 0, [0, 0, -1.4]); for (const s of [-1, 1]) r.teil('matt', '#efe6d0', quader(0.2, 0.012, 0.28, 0.004), -0.26 + s * 0.1, 0.8, 0.02, [0, 0, s * 0.08]); r.teil('matt', f[0], quader(0.43, 0.008, 0.3, 0.002), -0.26, 0.785, 0.02); });
  // Kassettendecke und Kugelleuchten
  for (const q of [-1.0, -2.9, -3.95, -5.65, -7.4, -9.1, -10.75]) r.teil('holz', h, quader(11.94, 0.22, 0.16), 0, 7.46, q); for (const x of [-4.7, 4.7]) r.teil('holz', h, quader(0.16, 0.2, 10.2), x, 7.47, -5.85); for (const x of [-1.6, 1.6]) for (const [a, b] of [[-0.7, -4.0], [-5.6, -10.9]]) r.teil('holz', h, quader(0.16, 0.2, a - b), x, 7.47, (a + b) / 2);
  for (const [x, q] of [[-3.2, -3.4], [3.2, -3.4], [-1.9, -8.2], [2.3, -8.2]]) M.pendel(r, x, 5.35, q, 'kugel', MESSING, '#ffdfae', 11);
  M.schiene(r, -7.3, -5.1, 5.1, [{ x: -4, ziel: [-3.6, 2.4, -11] }, { x: -1.3, ziel: [-0.6, 2.9, -11] }, { x: 2.6, ziel: [2.9, 3.2, -11] }, { x: 4.4, ziel: [4.6, 3, -11] }].map((k) => ({ ...k, ton: '#ffe0b4', staerke: 50, winkel: 0.42 })));
  M.bild(r, 4, 3.85, 5.65, 1.5, 1.5, MESSING, HINTEN + 0.03);
  r.pflanze('gummibaum', -5.1, -9.9, 2.2, 'rund', '#3f5a4a').pflanze('farn', 1.55, -10.1, 0.8, 'staender', '#b98f4e').pflanze('efeu', -5.6, -4.6, 0.8, null, null, 4.36).pflanze('efeu', 5.6, -8.6, 0.9, null, null, 4.36);
  return r;
}
