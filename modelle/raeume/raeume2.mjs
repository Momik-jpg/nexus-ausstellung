// Ausstattung der Räume 07 bis 11
import { H, Raum, T, drehteil, kugel, platte, quader, ring, rohr, zifferblatt, zufall, zylinder } from './werkzeug.mjs';
import * as M from './moebel.mjs';
const { HINTEN, MESSING, NUSS, EICHE, SCHWARZ, SEITE, STAHL, WEISS } = M;

/** 07 Schulhaus: Spinde, Pinnwand, Garderobe, Sideboard, Akustikdecke */
export function classroom() {
  const r = new Raum('classroom'), z = zufall(71);
  r.huelle = { wand: [{ bis: 1.35, stoff: 'putz', ton: '#5f8a7e' }, { bis: H, stoff: 'putz', ton: '#d6d0c2' }], decke: { stoff: 'putz', ton: '#d3cfc5' }, boden: { stoff: 'teppich', ton: '#75877f' }, ziffer: '#2b332f' };
  M.abschluesse(r, { sockel: ['holz', EICHE], gesims: null, hoehe: 0.12 });
  M.waende(r, (l) => r.teil('holz', EICHE, quader(l, 0.07, 0.03), 0, 1.38, 0.015));
  // Spinde links
  const sp = ['#3f8f80', '#e0dccf', '#d59a45', '#e0dccf', '#4f7fa3', '#e0dccf'];
  r.bei(-SEITE, 0, -6.1, Math.PI / 2, () => {
    r.teil('matt', '#39433f', quader(6.4, 0.1, 0.36), 0, 0.05, 0.19); r.teil('matt', '#39433f', quader(6.38, 1.88, 0.3), 0, 1.04, 0.2);
    for (let i = 0; i < 16; i++) for (let k = 0; k < 2; k++) r.bei(-3 + i * 0.4, 0.1 + k * 0.95, 0, 0, () => { r.teil('glanz', sp[(i * 5 + k * 2) % 6], quader(0.39, 0.93, 0.38, 0.008), 0, 0.47, 0.2); for (let q = 0; q < 3; q++) r.teil('matt', '#39433f', quader(0.2, 0.014, 0.004, 0), 0, 0.76 + q * 0.035, 0.392); r.teil('metall', STAHL, quader(0.022, 0.1, 0.02), 0.13, 0.46, 0.395); });
    r.teil('holz', EICHE, quader(6.44, 0.03, 0.42), 0, 2.02, 0.2);
    for (const [x, f] of [[-2.6, '#b5533f'], [-1.5, '#4f7fa3'], [2.2, '#d59a45']]) { r.teil('stoff', f, quader(0.32, 0.38, 0.2, 0.06), x, 2.23, 0.2); r.teil('stoff', f, quader(0.22, 0.2, 0.08, 0.03), x, 2.18, 0.32); }
    for (let i = 0; i < 3; i++) M.schachtel(r, -0.3 + i * 0.46, 2.035, 0.2, 0.4, 0.26, 0.32, ['#c5b48f', '#8ea39b', '#c5b48f'][i]);
    r.teil('matt', SCHWARZ, zylinder(0.3, 0.04, 36), 0, 3.6, 0.03, [Math.PI / 2, 0, 0]); r.teil('matt', '#f0ede4', zifferblatt(0.275, 0.01), 0, 3.6, 0.051, [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; r.teil('matt', SCHWARZ, quader(0.012, i % 3 ? 0.03 : 0.055, 0.003, 0), Math.sin(a) * 0.235, 3.6 + Math.cos(a) * 0.235, 0.058, [0, 0, -a]); }
    r.teil('matt', SCHWARZ, quader(0.016, 0.15, 0.003, 0), -0.045, 3.655, 0.06, [0, 0, 0.7]); r.teil('matt', SCHWARZ, quader(0.011, 0.21, 0.003, 0), 0.06, 3.675, 0.063, [0, 0, -0.65]);
  });
  // Pinnwand und Garderobe rechts
  r.bei(SEITE, 0, -6.2, -Math.PI / 2, () => {
    r.teil('holz', EICHE, quader(5.2, 1.7, 0.03), 0, 2.75, 0.02); r.teil('stoff', '#b58a5a', quader(5.06, 1.56, 0.02, 0), 0, 2.75, 0.03);
    const t = ['#efe9da', '#f0d98c', '#b9d5cc', '#e8b7a4', '#efe9da', '#c4d3e6'];
    for (let i = 0; i < 21; i++) { const x = -2.25 + (i % 7) * 0.74 + (z() - 0.5) * 0.16, y = 3.26 - Math.floor(i / 7) * 0.5 + (z() - 0.5) * 0.08, a = (z() - 0.5) * 0.14, hoch = z() < 0.5; r.teil('matt', t[Math.floor(z() * 6)], quader(hoch ? 0.29 : 0.42, hoch ? 0.42 : 0.3, 0.003, 0), x, y, 0.044 + (i % 3) * 0.002, [0, 0, a]); for (let q = 0; q < 4; q++) r.teil('matt', '#6d706c', quader((hoch ? 0.2 : 0.32) * (0.55 + z() * 0.45), 0.01, 0.001, 0), x, y + 0.09 - q * 0.055, 0.051, [0, 0, a]); r.teil('glanz', ['#b5533f', '#3f8f80', '#d59a45'][i % 3], kugel(0.013, 8), x, y + 0.13, 0.056); }
    r.teil('holz', EICHE, quader(5.2, 0.12, 0.03), 0, 1.62, 0.02);
    for (let i = 0; i < 13; i++) { const x = -2.4 + i * 0.4; r.teil('metall', STAHL, rohr([[x, 1.62, 0.03], [x, 1.6, 0.1], [x, 1.64, 0.13]], 0.008, 6, 8)); if ([1, 2, 5, 8, 9, 11].includes(i)) { const f = ['#4f7fa3', '#b5533f', '#39433f', '#d59a45', '#3f8f80'][i % 5]; r.teil('stoff', f, drehteil([[0, 0], [0.12, 0], [0.14, 0.2], [0.1, 0.46], [0.03, 0.55], [0, 0.55]], 12), x, 1.06, 0.13); } }
    r.teil('holz', EICHE, quader(5.2, 0.05, 0.34), 0, 0.43, 0.2); for (const x of [-2.4, 0, 2.4]) r.teil('matt', '#39433f', quader(0.05, 0.41, 0.3), x, 0.2, 0.2);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) r.teil('matt', ['#e0dccf', '#b5533f', '#39433f'][i % 3], quader(0.09, 0.08, 0.25, 0.03), -2 + i * 0.95 + s * 0.06, 0.05, 0.22);
  });
  // Sideboard an der Rückwand
  r.bei(0.9, 0, HINTEN, 0, () => {
    r.teil('holz', EICHE, quader(6.4, 0.06, 0.5), 0, 0.98, 0.26); r.teil('holz', EICHE, quader(6.4, 0.05, 0.5), 0, 0.1, 0.26); for (let i = 0; i <= 6; i++) r.teil('holz', EICHE, quader(0.03, 0.86, 0.48), -3.18 + i * 1.06, 0.53, 0.25); r.teil('matt', '#e0dccf', quader(6.3, 0.86, 0.01, 0), 0, 0.53, 0.03);
    const f = ['#3f8f80', '#b5533f', '#4f7fa3', '#d59a45', '#e0dccf', '#6b5d7a'];
    for (let i = 0; i < 6; i++) r.bei(-2.65 + i * 1.06, 0.125, 0.25, 0, () => { if (i % 3 === 1) for (let k = 0; k < 2; k++) for (let q = 0; q < 2; q++) r.teil('glanz', f[(i + k + q) % 4], quader(0.46, 0.36, 0.42, 0.02), -0.25 + k * 0.5, 0.2 + q * 0.4, 0.01); else { M.buecher(r, 0.98, i * 13 + 5, f, 0.3); r.teil('holz', EICHE, quader(1.0, 0.025, 0.44), 0, 0.42, 0); M.buecher(r, 0.98, i * 17 + 9, f, 0.3, 0.435); } });
    r.teil('metall', MESSING, drehteil([[0, 0], [0.11, 0], [0.1, 0.02], [0.012, 0.03], [0.012, 0.08], [0, 0.08]], 18), -2.6, 1.01, 0.26); r.teil('glanz', '#4f7fa3', kugel(0.16, 24), -2.6, 1.27, 0.26); r.teil('metall', MESSING, ring(0.18, 0.007, 32, 6, 3.6), -2.6, 1.27, 0.26, [0, 0, -1.4]);
    for (let i = 0; i < 4; i++) r.teil('matt', f[i], quader(0.34, 0.045, 0.24, 0.004), 1.4, 1.033 + i * 0.046, 0.26, [0, (i % 2) * 0.24, 0]);
  });
  // Akustikdecke: Felder und drei Leuchten
  for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) { const x = -4.2 + i * 2.8, q = [-2.3, -7.3, -9.6][k]; r.teil('stoff', (i + k) % 3 ? '#c9c5ba' : '#7fa79c', quader(2.4, 0.06, 1.6, 0.02), x, 6.95, q); }
  for (const x of [-3.85, 0, 3.85]) M.balkenleuchte(r, x, 5.95, -5.6, 5.6, Math.PI / 2, '#fff4e0', 12, '#e0dccf');
  M.schiene(r, -8.3, -5.2, 5.2, [{ x: -4, ziel: [-4, 3, -11] }, { x: 4.9, ziel: [5.2, 1.4, -11] }].map((k) => ({ ...k, ton: '#fff0da', staerke: 34, winkel: 0.42 })), 6.7);
  for (const s of [-1, 1]) for (const q of [-4.6, -7.6]) M.strahlerkopf(r, [s * 4.5, 6.7, q], [s * 6, 2.6, q], '#fff0da', 30, 0.42, '#e0dccf');
  r.pflanze('gummibaum', -5.2, -10.2, 2.0, 'rund', '#e0dccf').pflanze('palme', 4.7, -9.75, 1.85, 'rund', '#5f8a7e').pflanze('pilea', 2.8, -10.72, 0.34, 'klein', '#b5533f', 1.01).pflanze('efeu', 0.6, -10.62, 0.5, 'klein', '#e0dccf', 1.01, [0, 0.14]);
  r.bank = null;
  return r;
}

/** Kleines Holzhaus fürs Modellregal */
function haus(r, x, y, q, w, h, t, ton, dach, ry = 0) {
  r.bei(x, y, q, ry, () => {
    r.teil('matt', ton, quader(w, h, t, 0.003), 0, h / 2, 0); r.teil('matt', dach, platte([[-w / 2 - 0.012, 0], [w / 2 + 0.012, 0], [0, w * 0.42]], t + 0.03, 0.002), 0, h, 0);
    r.teil('matt', '#4b5560', quader(w * 0.2, h * 0.34, 0.004, 0), -w * 0.24, h * 0.55, t / 2 + 0.001); r.teil('matt', '#4b5560', quader(w * 0.2, h * 0.34, 0.004, 0), w * 0.24, h * 0.55, t / 2 + 0.001); r.teil('matt', NUSS, quader(w * 0.17, h * 0.56, 0.005, 0), 0, h * 0.28, t / 2 + 0.001);
  });
}
/** 08 Lernatelier: Lamellenwand, Skizzenwand, Häusermodelle, Zeichentisch */
export function ml() {
  const r = new Raum('ml'), z = zufall(83);
  r.huelle = { wand: [{ bis: H, stoff: 'putz', ton: '#c9bfae' }], hinten: [{ bis: H, stoff: 'putz', ton: '#46566e' }], decke: { stoff: 'putz', ton: '#cfc8ba' }, boden: { stoff: 'diele', ton: '#a89684' }, ziffer: '#eef1f6', lage: [0.55, 0, 0.85] };
  M.abschluesse(r, { sockel: ['holz', EICHE], gesims: null });
  // Lamellen rahmen die Rückwand
  r.bei(0, 0, HINTEN, 0, () => {
    for (const [a, b] of [[-5.9, -1.35], [4.75, 5.95]]) for (let x = a; x < b; x += 0.105) { if (x > -4.9 && x < -2.0) { r.teil('holz', '#c9a273', quader(0.055, 3.4, 0.05, 0.006, 1.6), x, 1.85, 0.03); r.teil('holz', '#c9a273', quader(0.055, 1.5, 0.05, 0.006, 1.6), x, 6.65, 0.03); } else r.teil('holz', '#c9a273', quader(0.055, 7.25, 0.05, 0.006, 1.6), x, 3.77, 0.03); }
    r.teil('holz', EICHE, quader(5.9, 0.5, 0.42), 1.75, 0.62, 0.23); for (let i = 0; i < 4; i++) { r.teil('matt', '#46566e', quader(1.4, 0.4, 0.014), -0.45 + i * 1.47, 0.62, 0.445); r.teil('metall', MESSING, quader(0.3, 0.014, 0.02), -0.45 + i * 1.47, 0.74, 0.46); }
    // Häuserzeile: Der Datensatz handelt von Hauspreisen
    const f = ['#d9cbb0', '#b9654a', '#7f9a8f', '#d7a95b', '#8aa0bd', '#efe6d6'];
    let x = -0.95; while (x < 4.4) { const w = 0.2 + z() * 0.2, h = 0.14 + z() * z() * 0.62; haus(r, x + w / 2, 0.87, 0.22, w, h, 0.22, f[Math.floor(z() * 6)], ['#5a4438', '#39424e', '#7c3f2e'][Math.floor(z() * 3)], (z() - 0.5) * 0.2); x += w + 0.07 + z() * 0.12; }
  });
  // Links: Skizzenwand und Planschrank
  r.bei(-SEITE, 0, -5.9, Math.PI / 2, () => {
    r.teil('stoff', '#5d6b7f', quader(6.4, 2.6, 0.04, 0.01), 0, 3.05, 0.02); for (const y of [1.72, 4.38]) r.teil('holz', EICHE, quader(6.5, 0.07, 0.07), 0, y, 0.03);
    [[-2.6, 3.45, 0.9, 1.2, 5], [-1.45, 3.6, 1.1, 0.8, 15], [-1.5, 2.55, 1.0, 0.75, 10], [-0.1, 3.2, 1.3, 1.6, 5], [1.25, 3.55, 1.0, 0.8, 15], [1.2, 2.55, 1.0, 0.8, 0], [2.5, 3.1, 1.0, 1.35, 10], [-2.6, 2.3, 0.8, 0.6, 15]].forEach(([x, y, w, h, n], i) => { M.bild(r, n, x, y, w, h, null, 0.045 + i * 0.001); for (const s of [-1, 1]) r.teil('glanz', ['#b9654a', '#d7a95b'][i % 2], kugel(0.014, 8), x + s * (w / 2 - 0.05), y + h / 2 - 0.05, 0.066); });
    for (let i = 0; i < 7; i++) { r.teil('holz', '#c9a273', quader(2.6, 0.105, 0.72, 0.006), -1.5, 0.16 + i * 0.112, 0.38); for (const s of [-1, 1]) r.teil('metall', MESSING, quader(0.16, 0.02, 0.02), -1.5 + s * 0.65, 0.17 + i * 0.112, 0.75); }
    r.teil('holz', EICHE, quader(2.7, 0.04, 0.78), -1.5, 0.93, 0.39);
    for (let i = 0; i < 9; i++) r.teil('matt', ['#efe6d6', '#e3d6ba', '#cfd8e0'][i % 3], zylinder(0.035, 0.9 + z() * 0.3, 12), -2.3 + (i % 5) * 0.075 + (i > 4 ? 0.04 : 0), 0.985 + (i > 4 ? 0.062 : 0), 0.4, [Math.PI / 2, 0, (z() - 0.5) * 0.1]);
    // Reliefkarte aus Schichten
    for (let i = 0; i < 6; i++) { const R = 0.44 - i * 0.065; r.teil('holz', ['#d8bd97', '#c9a273'][i % 2], platte(Array.from({ length: 18 }, (_, k) => { const a = k / 18 * 6.283; const q = R * (1 + 0.16 * Math.sin(a * 2 + 0.8 + i * 0.2) + 0.09 * Math.sin(a * 5 + i * 0.6)); return [Math.cos(a) * q * 1.35, Math.sin(a) * q * 0.7]; }), 0.022, 0.002), -0.9, 0.965 + i * 0.022, 0.4, [-Math.PI / 2, 0, 0]); }
    // Zeichentisch mit Gelenklampe
    r.bei(1.75, 0, 0.62, 0, () => { for (const s of [-1, 1]) { r.teil('holz', '#c9a273', quader(0.07, 0.95, 0.07), s * 0.68, 0.47, 0.1); r.teil('holz', '#c9a273', quader(0.07, 0.06, 0.7), s * 0.68, 0.05, 0); } r.teil('holz', '#c9a273', quader(1.3, 0.06, 0.05), 0, 0.3, 0.1); r.teil('holz', EICHE, quader(1.6, 0.035, 0.95), 0, 1.0, 0, [0.42, 0, 0]); r.teil('matt', '#efe6d6', quader(1.0, 0.003, 0.66, 0), 0, 1.022, 0.005, [0.42, 0, 0]); r.teil('holz', NUSS, quader(1.3, 0.012, 0.05), 0, 0.955, 0.17, [0.42, 0, 0]); r.teil('matt', SCHWARZ, rohr([[0.74, 1.2, -0.4], [0.7, 1.7, -0.45], [0.45, 1.95, -0.1]], 0.011, 6)); r.teil('glanz', '#b9654a', drehteil([[0.11, -0.08], [0.085, 0], [0.03, 0.07], [0, 0.07]], 18), 0.45, 1.92, -0.08); r.teil('glimm', '#ffe3b8', zylinder(0.095, 0.004, 18), 0.45, 1.85, -0.08); r.strahler([0.45, 1.83, -0.08], [0.3, 0.9, 0], '#ffdcab', 4.5, 0.9, 0.7); });
  });
  // Rechts: offenes Regal mit Schachteln, Modellen und Büchern
  r.bei(SEITE, 0, -6.4, -Math.PI / 2, () => {
    M.regal(r, 5.0, 3.5, 0.42, 6, ['holz', '#c9a273'], (i, w, h, k) => { const q = (i * 3 + k * 2) % 5, f = ['#b9654a', '#46566e', '#d7a95b', '#efe6d6', '#7f9a8f'];
      if (q < 2) M.buecher(r, w, i * 11 + k * 5, f, 0.32); else if (q === 2) for (let j = 0; j < 3; j++) M.schachtel(r, -w / 2 + 0.24 + j * 0.42, 0, 0, 0.38, 0.28, 0.32, f[(i + j) % 5]); else if (q === 3) for (let j = 0; j < 4; j++) haus(r, -w / 2 + 0.2 + j * 0.31, 0, 0, 0.2, 0.12 + z() * 0.18, 0.2, f[j], '#5a4438'); else for (let j = 0; j < 5; j++) r.teil('matt', f[j], [quader(0.17, 0.17, 0.17, 0.006), kugel(0.09, 18), drehteil([[0.1, 0], [0, 0.2]], 20), zylinder(0.07, 0.2, 18), quader(0.12, 0.26, 0.12, 0.006)][j], -w / 2 + 0.2 + j * 0.26, [0.085, 0.09, 0, 0.1, 0.13][j], 0); }, { felder: 3 });
  });
  for (const q of [-1.9, -3.7, -5.95, -7.8, -9.6]) r.teil('holz', '#c9a273', quader(11.94, 0.26, 0.16), 0, 7.42, q);
  for (const [x, y, q] of [[-2.7, 5.6, -5.2], [2.9, 5.4, -4.4]]) M.pendel(r, x, y, q, 'papier', WEISS, '#fff0d6', 15, 26);
  M.schiene(r, -7.3, -5.1, 5.1, [{ x: -3.6, ziel: [-3.6, 2.8, -11] }, { x: 1.9, ziel: [1.9, 1.3, -11] }, { x: 4.6, ziel: [5, 3.4, -11] }].map((k) => ({ ...k, ton: '#fff0d8', staerke: 46, winkel: 0.42 })));
  M.schiene(r, -2.7, -5.1, 5.1, [{ x: -2.6, ziel: [-6, 3, -4.6] }, { x: -2.0, ziel: [-6, 3, -7.6] }, { x: 2.4, ziel: [6, 2.4, -5] }, { x: 2.0, ziel: [6, 2.4, -7.8] }].map((k) => ({ ...k, ton: '#fff0d8', staerke: 48, winkel: 0.42 })));
  r.pflanze('olive', -5.1, -9.8, 2.6, 'rund', '#efe6d6').pflanze('monstera', 5.15, -9.8, 1.5, 'rund', '#46566e').pflanze('farn', -5.3, -1.9, 0.7, 'staender', '#d9cbb0').pflanze('efeu', 5.7, -5.2, 0.9, null, null, 3.5, [-Math.PI / 2, 0.14]).pflanze('aloe', 5.72, -6.3, 0.3, 'klein', '#b9654a', 3.495);
  return r;
}

/** Truhe aus Bohlen mit Eisenbändern */
function truhe(r, x, y, q, ry, w = 0.8) {
  r.bei(x, y, q, ry, () => { const t = 0.55; r.teil('holz', '#8a6038', quader(w, 0.42, t), 0, 0.21, 0); r.teil('holz', '#9a6d42', quader(w + 0.02, 0.2, t + 0.02, 0.03), 0, 0.53, 0); for (const s of [-1, 0, 1]) r.teil('metall', '#5d5f61', quader(0.05, 0.66, t + 0.035, 0.006), s * (w / 2 - 0.06), 0.33, 0); r.teil('metall', MESSING, quader(0.1, 0.13, 0.04), 0, 0.43, t / 2 + 0.03); });
}
function fass(r, x, y, q, R = 0.3, h = 0.8) {
  r.teil('holz', '#8a6038', drehteil([[0, 0.02], [R * 0.82, 0.02], [R * 0.84, 0], [R * 0.95, h * 0.22], [R, h * 0.5], [R * 0.95, h * 0.78], [R * 0.84, h], [R * 0.8, h], [R * 0.79, h - 0.03], [0, h - 0.03]], 22), x, y, q);
  for (const [k, f] of [[0.1, 0.9], [0.32, 0.975], [0.68, 0.975], [0.9, 0.9]]) r.teil('metall', '#5d5f61', zylinder(R * f + 0.008, 0.045, 22), x, y + h * k, q);
}
/** Laterne: Eisenrahmen mit leuchtendem Kern */
function laterne(r, x, y, q, kette) {
  r.bei(x, y, q, 0, () => { r.teil('metall', '#4a4c4f', quader(0.24, 0.03, 0.24), 0, 0, 0); r.teil('metall', '#4a4c4f', quader(0.24, 0.03, 0.24), 0, 0.3, 0); r.teil('metall', '#4a4c4f', quader(0.14, 0.06, 0.14), 0, 0.34, 0); for (const s of [-1, 1]) for (const u of [-1, 1]) r.teil('metall', '#4a4c4f', quader(0.022, 0.3, 0.022, 0), s * 0.1, 0.15, u * 0.1); r.teil('glimm', '#ffb765', quader(0.13, 0.2, 0.13, 0.01), 0, 0.14, 0); if (kette) for (let i = 0; i < kette / 0.075; i++) r.teil('metall', '#4a4c4f', ring(0.026, 0.007, 8, 5), 0, 0.4 + i * 0.075, 0, [0, i % 2 ? Math.PI / 2 : 0, 0]); });
  r.lampe([x, y + 0.15, q], '#ffb060', 9, 0.1);
}
/** 09 Rüstkammer: Quaderwände, Balken, Getriebe des Create-Mods, Truhen und Laternen */
export function cvp() {
  const r = new Raum('cvp'), z = zufall(97);
  r.huelle = { wand: [{ bis: H, stoff: 'stein', ton: '#a39a90' }], decke: { stoff: 'holz', ton: '#5e4430' }, boden: { stoff: 'schiefer', ton: '#a0968c' }, ziffer: '#f3dfc2' };
  M.abschluesse(r, { sockel: ['matt', '#4b4540'], gesims: null, hoehe: 0.2 });
  // Pfeiler und Kopfbänder
  const holz = '#7b5434';
  M.waende(r, (l, s) => { const p = s === 'hinten' ? [-5.8, -1.72, 1.9, 5.8] : [-4.95, -1.6, 1.75, 4.95]; for (const x of p) { if (s === 'hinten' && Math.abs(x) < 3) continue; r.teil('holz', holz, quader(0.3, 7.5, 0.24, 0.02), x, 3.76, 0.12); r.teil('holz', '#6a472b', quader(0.42, 0.24, 0.34, 0.02), x, 0.12, 0.17); r.teil('holz', '#6a472b', quader(0.4, 0.2, 0.34, 0.02), x, 6.5, 0.17); }
    r.teil('holz', holz, quader(l, 0.32, 0.26, 0.02), 0, 6.8, 0.13); });
  for (const q of [-1.4, -3.6, -6.2, -8.4, -10.4]) r.teil('holz', holz, quader(11.94, 0.34, 0.26, 0.02), 0, 7.36, q);
  for (const x of [-3.2, 3.2]) r.teil('holz', '#6a472b', quader(0.22, 0.2, 10.2, 0.02), x, 7.12, -5.85);
  // Holztafel hinter den Waffen
  r.bei(0, 0, HINTEN, 0, () => { for (let i = 0; i < 4; i++) r.teil('holz', '#8a6038', quader(7.5, 0.56, 0.05, 0.012), 1.95, 3.55 + i * 0.58, 0.03); for (const x of [-1.6, 5.5]) r.teil('metall', '#4a4c4f', quader(0.1, 2.5, 0.08), x, 4.42, 0.04); });
  // Getriebe links: grosse Holz- und Messingräder, Welle, Andesit-Gehäuse
  r.bei(-SEITE, 0, -5.9, Math.PI / 2, () => {
    const Z = 0.26;
    M.zahnrad(r, 'holz', '#a5784c', -1.1, 3.3, Z, 1.25, 24, 0.16, 0, 6); M.zahnrad(r, 'metall', '#c08d45', 0.86, 2.42, Z, 0.86, 16, 0.14, 0.18, 5); M.zahnrad(r, 'holz', '#a5784c', 2.02, 3.55, Z, 1.02, 20, 0.16, 0.1, 5); M.zahnrad(r, 'metall', '#c08d45', 0.42, 4.55, Z, 0.55, 12, 0.14, 0.1, 0); M.zahnrad(r, 'metall', '#c08d45', 3.3, 4.55, Z, 0.55, 12, 0.14, 0.24, 0);
    r.teil('metall', '#8d9092', zylinder(0.055, 5.6, 14), 0.3, 1.2, 0.34, [0, 0, Math.PI / 2]);
    for (const x of [-2.2, 0.86, 2.9]) { r.teil('matt', '#7d8078', quader(0.56, 0.56, 0.56, 0.02), x, 1.2, 0.34); for (const s of [-1, 1]) for (const u of [-1, 1]) r.teil('matt', '#5b5e58', quader(0.1, 0.1, 0.02, 0.004), x + s * 0.2, 1.2 + u * 0.2, 0.625); r.teil('metall', MESSING, zylinder(0.11, 0.03, 18), x, 1.2, 0.63, [Math.PI / 2, 0, 0]); r.teil('holz', '#6a472b', quader(0.62, 0.9, 0.56), x, 0.47, 0.34); }
    // Riemen
    const b = [[0.86, 1.5, 0.52], [1.02, 2.35, 0.52], [0.86, 2.62, 0.52], [0.7, 2.35, 0.52]]; r.teil('stoff', '#3a332d', rohr(b, 0.035, 5, 40, true));
  });
  // Rechts: Banner, Amboss, Fässer, Truhen
  r.bei(SEITE, 0, -5.9, -Math.PI / 2, () => {
    for (const [x, f, g] of [[-3.2, '#8f2f27', '#d0a045'], [0.1, '#2f5a63', '#d0a045'], [3.4, '#8f2f27', '#d0a045']]) r.bei(x, 0, 0, 0, () => { r.teil('holz', '#6a472b', zylinder(0.03, 1.3, 10), 0, 5.5, 0.2, [0, 0, Math.PI / 2]); const p = [[-0.5, 0], [0.5, 0], [0.5, -2.1], [0.25, -1.85], [0, -2.25], [-0.25, -1.85], [-0.5, -2.1]]; r.teil('stoff', f, platte(p, 0.02, 0), 0, 5.46, 0.2); r.teil('stoff', g, platte([[0, 0.34], [0.26, 0], [0, -0.34], [-0.26, 0]], 0.012, 0), 0, 4.5, 0.216); r.teil('stoff', f, platte([[0, 0.18], [0.14, 0], [0, -0.18], [-0.14, 0]], 0.012, 0), 0, 4.5, 0.224); for (const s of [-1, 1]) r.teil('stoff', g, quader(0.035, 1.9, 0.008, 0), s * 0.42, 4.45, 0.214); });
    fass(r, 3.7, 0, 0.55); fass(r, 3.05, 0, 0.48, 0.27, 0.72); fass(r, 3.45, 0.8, 0.52, 0.24, 0.6); truhe(r, 1.75, 0, 0.45, 0.06, 1.0); truhe(r, 0.55, 0, 0.45, -0.05); truhe(r, 1.7, 0.63, 0.44, -0.1, 0.72);
    r.bei(-1.0, 0, 0.75, 0.25, () => { r.teil('holz', '#7b5434', zylinder(0.32, 0.5, 18), 0, 0.25, 0); r.teil('metall', '#55585b', quader(0.36, 0.1, 0.3), 0, 0.55, 0); r.teil('metall', '#55585b', quader(0.18, 0.16, 0.18), 0, 0.67, 0); r.teil('metall', '#6d7174', quader(0.62, 0.16, 0.24, 0.02), 0, 0.82, 0); r.teil('metall', '#6d7174', drehteil([[0.09, 0], [0.012, 0.3]], 12), 0.3, 0.83, 0, [0, 0, -Math.PI / 2]); r.teil('holz', '#a5784c', zylinder(0.015, 0.4, 8), -0.08, 0.95, 0.02, [0, 0.4, 1.45]); r.teil('metall', '#8d9092', quader(0.09, 0.09, 0.18), 0.1, 0.96, 0.0); });
    // Schleifstein
    r.bei(-2.5, 0, 0.6, 0, () => { for (const s of [-1, 1]) r.teil('holz', '#7b5434', quader(0.08, 0.72, 0.5), s * 0.2, 0.36, 0); r.teil('matt', '#8b877f', zylinder(0.36, 0.2, 26), 0, 0.72, 0, [0, 0, Math.PI / 2]); r.teil('metall', '#55585b', zylinder(0.03, 0.56, 10), 0, 0.72, 0, [0, 0, Math.PI / 2]); });
  });
  for (const [x, y, q, k] of [[-3.2, 4.7, -3.6, 2.2], [3.2, 4.7, -3.6, 2.2], [-4.3, 5.75, -8.4, 1.1], [4.3, 5.75, -8.4, 1.1]]) laterne(r, x, y, q, k);
  M.schiene(r, -7.2, -4.9, 4.9, [{ x: -4, ziel: [-4, 3, -11] }, { x: 0, ziel: [0.2, 4.3, -11] }, { x: 3.4, ziel: [3.6, 4.3, -11] }].map((k) => ({ ...k, ton: '#ffd2a0', staerke: 54, winkel: 0.44 })), 6.6);
  M.schiene(r, -3.4, -4.9, 4.9, [{ x: -2.2, ziel: [-6, 3, -5.6] }, { x: 2.2, ziel: [6, 3, -5.6] }].map((k) => ({ ...k, ton: '#ffd2a0', staerke: 52, winkel: 0.56 })), 6.6);
  r.bank = null; // Fässer und Säcke stehen neben dem Eingang
  r.pflanze('farn', -5.2, -1.9, 0.8, 'fass', '#8a6038').pflanze('monstera', 5.2, -10.0, 1.2, 'fass', '#8a6038');
  return r;
}

/** 10 Archiv: grüne Täfelung, Archivregale mit Schachteln, Leiter, Lesepult */
export function befund() {
  const r = new Raum('befund'), z = zufall(103);
  r.bank = null;
  r.huelle = { wand: [{ bis: 3.3, stoff: 'putz', ton: '#3f5b52' }, { bis: H, stoff: 'putz', ton: '#b9b19f' }], decke: { stoff: 'putz', ton: '#a9a293' }, boden: { stoff: 'diele', ton: '#93806f' }, ziffer: '#2f3b36', lage: [-0.97, 0.6, 0.66] };
  const h = '#35503f', d = '#6d4d34';
  M.abschluesse(r, { sockel: ['matt', '#26392f'], gesims: ['matt', '#c9c2b1'], hoehe: 0.2 });
  M.waende(r, (l, s) => { if (s === 'hinten') { r.teil('matt', h, quader(l, 0.07, 0.07), 0, 3.63, 0.035); return; } M.kassetten(r, l, 0.2, 3.3, 7, ['matt', h], ['matt', '#46665a']); });
  const f = ['#b79f77', '#8d8f8a', '#9a7a55', '#a8a596', '#6f7c78'];
  const archiv = (w, felder, seed) => {
    M.regal(r, w, 4.3, 0.5, 8, ['matt', '#4a4f50'], (i, b) => { const q = zufall(seed + i * 17 + felder)(); if (q < 0.16 && i < 7) { M.buecher(r, b, seed + i * 3, ['#5d2f2a', '#2f4a44', '#8a6b3c', '#39424e'], 0.36); return; } const n = Math.floor(b / 0.31); for (let k = 0; k < n; k++) if (z() < 0.93) M.schachtel(r, -b / 2 + (k + 0.5) * b / n, 0, 0.03, b / n - 0.025, 0.36 - (z() < 0.2 ? 0.1 : 0), 0.38, f[Math.floor(z() * 5)]); }, { felder, rueck: false });
    for (let k = 0; k <= felder; k++) { const x = -w / 2 + k * (w - 0.03) / felder + 0.015; r.teil('metall', MESSING, quader(0.09, 0.06, 0.006, 0), x, 3.2, 0.505); }
    for (let k = 0; k < felder; k++) { const x = -w / 2 + (k + 0.5) * w / felder; r.teil('metall', MESSING, rohr([[x, 4.32, 0.4], [x, 4.5, 0.5], [x, 4.46, 0.7]], 0.01)); r.teil('glanz', '#2f5a45', drehteil([[0.1, -0.06], [0.08, 0.01], [0.02, 0.05], [0, 0.05]], 16), x, 4.45, 0.7); r.teil('glimm', '#ffe8c0', zylinder(0.085, 0.004, 14), x, 4.4, 0.7); r.strahler([x, 4.38, 0.72], [x, 1.8, 0.45], '#ffe2b4', 12, 0.75, 0.9); }
  };
  r.bei(-SEITE, 0, -6.2, Math.PI / 2, () => { r.bei(0, 0, 0.04, 0, () => archiv(6.6, 5, 5)); r.teil('metall', MESSING, zylinder(0.016, 6.6, 10), 0, 3.6, 0.62, [0, 0, Math.PI / 2]);
    r.bei(-1.4, 0, 0.2, 0, () => { for (const s of [-1, 1]) { r.teil('holz', d, quader(0.045, 3.7, 0.07), s * 0.22, 1.84, 0.76, [-0.17, 0, 0]); r.teil('metall', MESSING, zylinder(0.05, 0.03, 14), s * 0.22, 0.05, 1.08, [0, 0, Math.PI / 2]); } for (let i = 0; i < 11; i++) { const y = 0.3 + i * 0.32; r.teil('holz', d, quader(0.42, 0.03, 0.09), 0, y, 0.76 - (y - 1.84) * 0.1717); } }); });
  r.bei(SEITE, 0, -8.0, -Math.PI / 2, () => r.bei(0, 0, 0.04, 0, () => archiv(3.2, 2, 29)));
  // Lesepult mit grüner Tischlampe
  r.bei(4.95, 0, -4.2, -Math.PI / 2, () => {
    r.teil('holz', d, quader(1.9, 0.05, 0.85), 0, 0.77, 0); r.teil('stoff', '#35503f', quader(1.2, 0.006, 0.6, 0), 0, 0.797, 0.03); for (const s of [-1, 1]) { r.teil('holz', d, quader(0.46, 0.72, 0.76), s * 0.68, 0.37, 0); for (let i = 0; i < 3; i++) { r.teil('holz', '#7d5a3d', quader(0.4, 0.2, 0.014), s * 0.68, 0.16 + i * 0.22, 0.385); r.teil('metall', MESSING, kugel(0.014, 8), s * 0.68, 0.17 + i * 0.22, 0.4); } }
    r.bei(-0.62, 0.8, -0.1, 0, () => { r.teil('metall', MESSING, drehteil([[0, 0], [0.09, 0], [0.09, 0.015], [0.012, 0.03], [0.012, 0.34], [0, 0.34]], 20)); r.teil('glanz', '#2f7a55', platte([[-0.16, 0], [-0.13, 0.08], [0.13, 0.08], [0.16, 0]], 0.14, 0.012), 0, 0.31, 0.02); r.teil('glimm', '#ffe2b0', quader(0.26, 0.006, 0.1, 0), 0, 0.308, 0.02); }); r.strahler([-0.62, 1.09, -0.08], [-0.55, 0.78, 0], '#ffdca4', 1.6, 1.15, 0.6);
    for (let i = 0; i < 3; i++) r.teil('matt', ['#efe6d0', '#e6dcc4', '#efe6d0'][i], quader(0.21, 0.004, 0.297, 0), 0.05 + i * 0.14, 0.803 + i * 0.004, 0.02 + i * 0.03, [0, 0.12 - i * 0.16, 0]); M.schachtel(r, 0.66, 0.795, -0.12, 0.3, 0.12, 0.4, f[0]);
    r.teil('metall', MESSING, ring(0.05, 0.007, 22, 6), 0.12, 0.83, 0.2, [-1.4, 0, 0]); r.teil('holz', NUSS, zylinder(0.011, 0.11, 8), 0.2, 0.822, 0.26, [Math.PI / 2, 0, -0.8]);
    M.drehstuhl(r, 0, 0.78, Math.PI, '#46665a');
  });
  M.laeufer(r, 0, -4.4, 5.4, 1.9, '#3f5b52', '#b79f77');
  for (const q of [-1.8, -3.7, -6.0, -8.0, -9.9]) r.teil('matt', '#c9c2b1', quader(11.94, 0.2, 0.18), 0, 7.46, q);
  for (const [x, q] of [[-2.6, -4.0], [2.6, -4.0], [-2.8, -8.8]]) M.pendel(r, x, 5.3, q, 'teller', '#2f5a45', '#ffeccb', 34, 30);
  M.schiene(r, -7.6, -5.1, 5.1, [{ x: -3.4, ziel: [-3.2, 1.8, -11] }, { x: 0.2, ziel: [0, 2.6, -11] }, { x: 3.1, ziel: [3.1, 2.4, -11] }].map((k) => ({ ...k, ton: '#fff2dc', staerke: 58, winkel: 0.44 })));
  r.pflanze('farn', 5.2, -10.1, 0.85, 'staender', '#35503f').pflanze('gummibaum', 5.1, -1.9, 1.9, 'rund', '#35503f').pflanze('pilea', 5.4, -3.55, 0.34, 'klein', '#9a7a55', 0.8);
  return r;
}

/** Vorhang mit weichen Falten, Breite b, Höhe h, Oberkante y */
function vorhang(r, b, h, ton, seed, tiefe = 0.09) {
  const z = zufall(seed), n = Math.round(b / 0.045), k = Math.round(b / 0.27), N = Math.ceil(h / 0.8), ph = Array.from({ length: 4 }, () => z() * 6);
  const g = platte([[0, 0], [1, 0], [1, 1]], 0.01, 0); const pos = [], idx = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / N; const a = u * k * 6.283; pos.push((u - 0.5) * b, v * h, 0.11 + tiefe * (Math.sin(a + ph[0]) + 0.35 * Math.sin(a * 0.43 + ph[1] + v * 0.7) + 0.16 * Math.sin(a * 2.1 + ph[2]))); if (i < n && j < N) { const q = j * (n + 1) + i; idx.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); } }
  const geo = g.clone(); geo.deleteAttribute('uv'); geo.deleteAttribute('normal'); geo.setAttribute('position', new (g.attributes.position.constructor)(new Float32Array(pos), 3)); geo.setIndex(idx); geo.computeVertexNormals(); r.teil('stoff', ton, geo);
}
/** 11 Schattentheater: Samtvorhänge, Bühnenboden, Traverse, Rampe, Seilzüge */
export function umbra() {
  const r = new Raum('umbra');
  r.bank = null;
  r.huelle = { wand: [{ bis: H, stoff: 'putz', ton: '#2c2524' }], decke: { stoff: 'putz', ton: '#1f1c1c' }, boden: { stoff: 'diele', ton: '#8a7361' }, ziffer: '#d9c6a6' };
  const rot = '#7a1f26', gold = '#b98f4e';
  M.abschluesse(r, { sockel: ['matt', '#141213'], gesims: null, oberlicht: false });
  M.waende(r, (l, s) => {
    r.bei(0, 0, 0, 0, () => { r.bei(0, 0.05, 0.02, 0, () => vorhang(r, l - 0.1, 5.6, rot, s === 'links' ? 3 : 8)); });
    r.teil('metall', gold, zylinder(0.03, l - 0.1, 12), 0, 5.72, 0.14, [0, 0, Math.PI / 2]);
    // Bogenschabracke mit Goldborte
    const n = 7, w = l / n; for (let i = 0; i < n; i++) { const p = [[-w / 2, 0], [w / 2, 0]]; for (let q = 0; q <= 8; q++) { const u = 1 - q / 8 * 2; p.push([u * w / 2, -0.32 - 0.34 * (1 - u * u)]); } r.teil('stoff', '#8c262c', platte(p, 0.05, 0.01), -l / 2 + (i + 0.5) * w, 6.12, 0.27); const b = p.slice(2).map(([x, y]) => [x - l / 2 + (i + 0.5) * w, y + 6.13, 0.305]); r.teil('metall', gold, rohr(b, 0.018, 6, 16)); }
    r.teil('metall', gold, quader(l, 0.1, 0.12), 0, 6.17, 0.25);
  }, ['links', 'rechts']);
  // Rahmen um die Leinwand
  r.bei(0, 0, -10.36, 0, () => { for (const s of [-1, 1]) { r.teil('metall', gold, quader(0.12, 6.3, 0.16, 0.03), s * 5.86, 3.15, 0.02); r.teil('matt', '#4b1418', quader(0.05, 6.2, 0.2), s * 5.76, 3.1, 0.03); } r.teil('metall', gold, quader(11.8, 0.14, 0.18, 0.03), 0, 6.27, 0.02); });
  // Traverse mit Scheinwerfern
  for (const [y, q] of [[6.7, -4.3], [6.7, -4.0], [6.96, -4.15]]) r.teil('metall', '#8b8f93', zylinder(0.025, 11.2, 10), 0, y, q, [0, 0, Math.PI / 2]);
  for (let i = 0; i < 28; i++) { const x = -5.6 + i * 0.4; const e = [[6.7, -4.3], [6.96, -4.15], [6.7, -4.0]]; for (let k = 0; k < 3; k++) { const [a, b] = [e[k], e[(k + 1) % 3]]; r.teil('metall', '#8b8f93', rohr([[x, a[0], a[1]], [x + 0.2, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [x + 0.4, b[0], b[1]]], 0.009, 5, 2)); } }
  for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) r.bei(x, 6.35, -4.15, 0, () => { r.teil('matt', '#1c1c1e', drehteil([[0, -0.17], [0.09, -0.17], [0.12, -0.12], [0.12, 0.17], [0.105, 0.17], [0.1, 0]], 20), 0, 0, 0, [2.5, 0, 0]); r.teil('matt', '#1c1c1e', ring(0.17, 0.012, 20, 6, Math.PI), 0, 0.02, 0); for (const s of [-1, 1]) r.teil('matt', '#1c1c1e', quader(0.2, 0.004, 0.14, 0), 0, -0.16 + s * 0.1, -0.16 - s * 0.03, [0.6 + s * 0.5, 0, 0]); });
  // Muschelrampe vorn an der Bühne
  for (let i = 0; i < 11; i++) r.bei(-5 + i, 0, -9.7, 0, () => { r.teil('metall', gold, drehteil([[0.0, 0], [0.09, 0.02], [0.14, 0.1], [0.15, 0.2], [0.14, 0.2], [0.125, 0.1], [0.08, 0.03]], 18), 0, 0.02, 0.06, [-0.6, 0, 0]); r.teil('glimm', '#8a5a2c', kugel(0.028, 10), 0, 0.09, 0.02); });
  r.flaeche([0, 0.12, -9.75], [5, 0, 0], [0, 0, 0.03], [0, 0.6, -0.8], '#ffbe78', 5);
  // Seilzüge rechts, Requisitenkoffer, Stuhlreihen am Rand
  r.bei(5.35, 0, -2.4, -Math.PI / 2, () => { r.teil('holz', '#5a3f2c', quader(1.5, 0.12, 0.1), 0, 1.15, -0.2); for (let i = 0; i < 6; i++) { const x = -0.6 + i * 0.24; r.teil('holz', '#8a6038', zylinder(0.018, 0.26, 8), x, 1.17, -0.12); r.teil('stoff', '#b9a684', zylinder(0.012, 6.2, 6), x, 4.3, -0.13); r.teil('stoff', '#b9a684', ring(0.06, 0.02, 16, 6), x, 1.02, -0.11); } });
  const stuhl = (x, q, ry) => r.bei(x, 0, q, ry, () => { r.teil('stoff', rot, quader(0.5, 0.12, 0.46, 0.05), 0, 0.46, 0.03); r.teil('stoff', rot, quader(0.5, 0.62, 0.11, 0.05), 0, 0.84, -0.22, [-0.14, 0, 0]); r.teil('metall', gold, ring(0.25, 0.014, 20, 6, Math.PI), 0, 1.12, -0.27, [-0.14, 0, 0]); for (const s of [-1, 1]) { r.teil('holz', '#5a3f2c', quader(0.06, 0.62, 0.44, 0.02), s * 0.29, 0.32, 0); r.teil('holz', '#5a3f2c', quader(0.08, 0.05, 0.42, 0.02), s * 0.29, 0.65, 0.02); } });
  for (let i = 0; i < 4; i++) { stuhl(-4.8, -3.3 - i * 0.68, Math.PI - 0.5); }
  r.bei(4.75, 0, -4.6, -1.2, () => { r.teil('matt', '#3d2c22', quader(1.1, 0.5, 0.6, 0.02), 0, 0.27, 0); for (const y of [0.05, 0.5]) r.teil('metall', gold, quader(1.13, 0.04, 0.63), 0, y, 0); for (const s of [-1, 1]) for (const u of [-1, 1]) r.teil('metall', gold, quader(0.06, 0.5, 0.06), s * 0.53, 0.27, u * 0.28); r.teil('metall', gold, quader(0.12, 0.12, 0.03), 0, 0.42, 0.31); });
  M.bild(r, 11, 0, 0, 0.001, 0.001, null, -3); r.bilder.pop();
  for (const s of [-1, 1]) for (const q of [-3.4, -7.2]) { r.bei(s * SEITE, 0, q, -s * Math.PI / 2, () => { r.teil('metall', gold, drehteil([[0, 0], [0.07, 0.02], [0.05, 0.08], [0.012, 0.1], [0.012, 0.2], [0, 0.2]], 16), 0, 2.5, 0.36); r.teil('metall', gold, rohr([[0, 2.52, 0.05], [0, 2.45, 0.2], [0, 2.52, 0.36]], 0.014)); r.teil('stoff', '#c9a36c', drehteil([[0.1, 0], [0.06, 0.16]], 18), 0, 2.68, 0.36); r.teil('glimm', '#c98e4e', kugel(0.03, 10), 0, 2.72, 0.36); }); r.lampe([s * 5.55, 2.78, q], '#ffb56a', 4.2, 0.08); }
  return r;
}
