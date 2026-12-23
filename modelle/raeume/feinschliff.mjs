// Feinschliff je Raum: Bildleuchten über den Waffen (09), offener Server auf einem Wagen (05), gestaffelte Kulissen vor der
// Leinwand (11), eine Leitfarbe je Agent (03). Läuft nach den Kleinteilen (details.mjs).
import { drehteil, kugel, platte, quader, ring, rohr, zifferblatt, zufall, zylinder } from './werkzeug.mjs';
import * as M from './moebel.mjs';
const { HINTEN, MESSING, STAHL } = M;
const Q = Math.PI / 2;

/** Leitfarben der fünf Agenten (gedämpft für die Polster), gleich wie AGENT_TON in src/exhibits/agentdock.ts */
export const AGENTEN = ['#e08a4a', '#4fae8a', '#d9b34a', '#c9669a', '#5b9bd6'], POLSTER = ['#b06a3c', '#3f8069', '#a88b3e', '#94517a', '#48779f'];

/** Stufige Silhouette aus Pappe von x0 bis x1: `hoehe(x)` = Oberkante */
function silhouette(r, ton, x0, x1, z, hoehe, d = 0.025) {
  const n = 56, p = [[x0, 0], [x1, 0]];
  for (let i = n; i >= 0; i--) { const x = x0 + (x1 - x0) * i / n; p.push([x, hoehe(x)]); }
  r.teil('matt', ton, platte(p, d, 0.004), 0, 0.01, z);
}

export const FEIN = {
  agentdock(r) {
    // Polster der Ladenischen in der Farbe des Agenten, dazu ein Namensstreifen am Sturz
    r.bei(0, 0, HINTEN, 0, () => AGENTEN.forEach((f, i) => r.bei((i - 2) * 2.15, 0, 0, 0, () => {
      r.teil('stoff', POLSTER[i], quader(0.98, 1.5, 0.05, 0.022), 0, 1.24, 0.255);
      for (let k = 1; k < 4; k++) r.teil('matt', '#1c2130', quader(0.9, 0.008, 0.004, 0), 0, 0.49 + k * 0.375, 0.2815);
      r.teil('glanz', f, quader(1.2, 0.035, 0.012, 0.003), 0, 2.68, 0.436);
    })));
    // Drei farbige Kissen und Ordner am Pult
    r.bei(-5.25, 0.796, -4.7, Q, () => ['#e08a4a', '#4fae8a', '#d9b34a', '#c9669a'].forEach((f, i) => r.teil('matt', f, quader(0.055, 0.3, 0.23, 0.004), 1.32 + i * 0.062, 0.15, -0.1, [0, 0, i === 3 ? -0.12 : 0])));
  },

  /** Server mit abgenommenem Deckel auf einem Hubwagen: Platine, Kühler, Speicher, Lüfter, Platten, Netzteile */
  server(r) {
    r.bei(1.15, 0, -4.15, -0.32, () => {
      const alu = '#8b9096';
      for (const s of [-1, 1]) { for (const q of [-1, 1]) { r.teil('matt', '#1c1e21', zylinder(0.05, 0.035, 18), s * 0.34, 0.05, q * 0.38, [0, 0, Q]); r.teil('metall', alu, quader(0.035, 0.7, 0.035), s * 0.36, 0.42, q * 0.4); } r.teil('metall', alu, quader(0.035, 0.035, 0.84), s * 0.36, 0.16, 0); }
      r.teil('matt', '#2c4d78', quader(0.8, 0.035, 0.92, 0.01), 0, 0.785, 0); r.teil('matt', '#2c4d78', quader(0.76, 0.02, 0.86, 0.006), 0, 0.18, 0);
      r.teil('metall', alu, rohr([[-0.36, 0.8, -0.44], [-0.36, 1.02, -0.52], [0.36, 1.02, -0.52], [0.36, 0.8, -0.44]], 0.014));
      // Unten: der Deckel und eine Werkzeugrolle
      r.teil('metall', '#6d7378', quader(0.44, 0.01, 0.7), -0.06, 0.2, 0, [0, 0.1, 0]); r.teil('matt', '#c8792f', quader(0.2, 0.08, 0.13, 0.02), 0.2, 0.245, 0.24, [0, 0.4, 0]);
      r.bei(0, 0.805, 0.02, 0, () => {
        const h = 0.13;
        r.teil('metall', '#5d6368', quader(0.46, 0.008, 0.74, 0), 0, 0.004, 0); for (const s of [-1, 1]) r.teil('metall', '#6d7378', quader(0.007, h, 0.74, 0.002), s * 0.23, h / 2, 0); r.teil('metall', '#6d7378', quader(0.46, h, 0.007, 0.002), 0, h / 2, -0.37);
        // Vorn acht Platten mit Griff und Lämpchen
        for (let i = 0; i < 8; i++) { const x = -0.196 + i * 0.056; r.teil('matt', '#22262a', quader(0.051, h - 0.012, 0.15, 0.003), x, h / 2, 0.29); r.teil('metall', '#9aa1a7', quader(0.036, 0.07, 0.007, 0.002), x, 0.062, 0.368); r.teil('glimm', i === 5 ? '#ffb35c' : '#6fe0a0', quader(0.006, 0.006, 0.003, 0), x, 0.112, 0.367); }
        // Lüfterwand
        for (let i = 0; i < 5; i++) { const x = -0.176 + i * 0.088; r.teil('matt', '#17191c', quader(0.082, 0.1, 0.035, 0.004), x, 0.06, 0.18); r.teil('metall', '#7b8187', ring(0.034, 0.003, 24, 6), x, 0.06, 0.199); for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; r.teil('matt', '#c8792f', quader(0.011, 0.024, 0.003, 0), x + Math.cos(a) * 0.018, 0.06 + Math.sin(a) * 0.018, 0.199, [0, 0.5, a - Q]); } }
        // Hauptplatine mit zwei Prozessorkühlern und Speicherriegeln
        r.teil('glanz', '#1f5a43', quader(0.43, 0.005, 0.34, 0), 0, 0.016, -0.02);
        for (const s of [-1, 1]) {
          r.teil('metall', '#b87345', quader(0.09, 0.01, 0.1, 0.002), s * 0.1, 0.026, 0.02); for (let i = 0; i < 15; i++) r.teil('metall', '#b9bfc4', quader(0.002, 0.062, 0.1, 0), s * 0.1 - 0.042 + i * 0.006, 0.062, 0.02);
          for (const t of [-1, 1]) r.teil('metall', '#b87345', rohr([[s * 0.1 + t * 0.02, 0.03, -0.035], [s * 0.1 + t * 0.02, 0.05, -0.045], [s * 0.1 + t * 0.02, 0.085, -0.03]], 0.0035, 6));
          for (const t of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * 0.1 + t * (0.06 + i * 0.009); r.teil('matt', '#101214', quader(0.006, 0.008, 0.13, 0), x, 0.022, 0.02); r.teil('glanz', ['#24704f', '#2c62a8'][i % 2], quader(0.0022, 0.034, 0.124, 0), x, 0.042, 0.02); for (let k = 0; k < 4; k++) r.teil('matt', '#101214', quader(0.004, 0.014, 0.022, 0), x, 0.043, -0.024 + k * 0.03); }
        }
        // Hinten: Netzteile, Steckkarte, Bausteine
        for (let i = 0; i < 2; i++) { r.teil('metall', '#9aa1a7', quader(0.085, 0.05, 0.16, 0.003), 0.175, 0.045 + i * 0.054, -0.28); r.teil('matt', '#c8792f', quader(0.03, 0.012, 0.012, 0.002), 0.175, 0.05 + i * 0.054, -0.38); }
        r.teil('glanz', '#23282e', quader(0.012, 0.09, 0.2, 0.002), -0.12, 0.066, -0.25); r.teil('metall', '#c3a04c', quader(0.003, 0.05, 0.14, 0), -0.112, 0.066, -0.25); r.teil('glanz', '#1f5a43', quader(0.004, 0.08, 0.17, 0), -0.05, 0.06, -0.26);
        const z = zufall(5); for (let i = 0; i < 26; i++) r.teil(i % 4 ? 'matt' : 'metall', ['#15181b', '#2a2e33', '#8b9096', '#c3a04c'][i % 4], quader(0.008 + z() * 0.018, 0.006 + z() * 0.008, 0.008 + z() * 0.018, 0), -0.2 + z() * 0.3, 0.023, -0.19 + z() * 0.08);
        ['#c9a13a', '#a3231d', '#17191c'].forEach((f, i) => r.teil('matt', f, rohr([[0.13, 0.05, -0.2 + i * 0.008], [0.06, 0.1, -0.15], [0, 0.07, -0.12 + i * 0.01], [-0.01, 0.02, -0.11 + i * 0.01]], 0.0035, 6)));
      });
      // Schraubendreher auf dem Wagen
      r.teil('metall', STAHL, zylinder(0.004, 0.14, 8), 0.31, 0.812, 0.2, [Q, 0, 0]); r.teil('glanz', '#a3231d', zylinder(0.013, 0.1, 14), 0.31, 0.816, 0.32, [Q, 0, 0]);
    });
  },

  /** Tasse Tee auf dem Beistelltisch; den Dampf zeichnet src/exhibits/countdown.ts */
  countdown(r) {
    r.bei(3.34, 0.56, -5.07, 0.7, () => {
      r.teil('glanz', '#e9dfc9', drehteil([[0, 0], [0.05, 0], [0.085, 0.012], [0.088, 0.016], [0.05, 0.007], [0, 0.007]], 32));
      r.teil('glanz', '#e9dfc9', drehteil([[0, 0.008], [0.028, 0.008], [0.046, 0.035], [0.051, 0.078], [0.047, 0.078], [0.042, 0.038], [0, 0.018]], 32));
      r.teil('glanz', '#e9dfc9', rohr([[0.047, 0.066, 0], [0.078, 0.062, 0], [0.074, 0.032, 0], [0.041, 0.026, 0]], 0.005, 8, 14));
      r.teil('glanz', '#7a3d18', zifferblatt(0.0445, 0.002, 28), 0, 0.066, 0);
    });
  },

  /** Bildleuchten aus Messing über den vier Waffen (Lage wie WALL in src/exhibits/cvp.ts) */
  cvp(r) {
    r.bei(0, 0, HINTEN, 0, () => [-1, 0.95, 2.9, 4.85].forEach((x) => {
      r.teil('metall', MESSING, quader(0.12, 0.08, 0.02, 0.006), x, 5.76, 0.07);
      r.teil('metall', MESSING, rohr([[x, 5.76, 0.08], [x, 5.9, 0.2], [x, 5.9, 0.38], [x, 5.8, 0.46]], 0.012));
      r.teil('metall', MESSING, zylinder(0.045, 0.62, 18), x, 5.8, 0.47, [0, 0, Q]);
      for (const s of [-1, 1]) r.teil('metall', MESSING, kugel(0.046, 12), x + s * 0.31, 5.8, 0.47);
      r.teil('glimm', '#ffdca6', quader(0.54, 0.006, 0.03, 0), x, 5.756, 0.462);
      r.strahler([x, 5.7, 0.62], [x, 4.3, 0], '#ffd9a8', 13, 0.62, 0.9);
      // Schildträger, die Schrift zeichnet die Ausstellung selbst
      r.teil('metall', MESSING, quader(1.46, 0.28, 0.024, 0.004), x, 3.06, 0.012);
    }));
  },

  /** Bodenkulissen vor der Leinwand: ferne Hügel, Wald, Häuserzeile, in der Mitte niedrig; darüber Wolken an Seilen */
  umbra(r) {
    const mulde = (x, seite, mitte) => mitte + (seite - mitte) * Math.min(1, Math.max(0, (Math.abs(x) - 1.6) / 3.4)) ** 1.4;
    silhouette(r, '#58658a', -5.65, 5.65, -10.18, (x) => mulde(x, 1.75, 0.3) + 0.13 * Math.sin(x * 1.3 + 1) + 0.06 * Math.sin(x * 3.1));
    // Tannenwald
    for (const s of [-1, 1]) silhouette(r, '#2f4a4a', s < 0 ? -5.65 : 1.9, s < 0 ? -1.9 : 5.65, -10.1, (x) => (mulde(x, 1.0, 0.1) + 0.34 * (0.35 + Math.abs(x) * 0.12) * (1 - Math.abs(((x * 2.3 + 40) % 1) * 2 - 1))) * Math.min(1, (Math.abs(x) - 1.9) / 1.1));
    // Häuser mit erleuchteten Fenstern
    const z = zufall(23);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
      const b = 0.34 + z() * 0.18, x = s * (5.4 - i * 0.56), h = 0.72 - i * 0.09 + z() * 0.14, d = 0.17 + z() * 0.1;
      r.teil('matt', i % 2 ? '#3a2430' : '#4a2c2a', platte([[-b / 2, 0], [b / 2, 0], [b / 2, h], [0, h + d + 0.05], [-b / 2, h]], 0.025, 0.003), x, 0.01, -10.01 + (i % 2) * 0.02);
      for (let k = 0; k < 2; k++) if (z() < 0.8) r.teil('glimm', '#ffc56e', quader(0.05, 0.07, 0.004, 0), x - 0.07 + k * 0.14, h * 0.62, -9.99 + (i % 2) * 0.02);
      if (i === 2) { r.teil('matt', '#3a2430', platte([[-0.1, 0], [0.1, 0], [0.1, 0.95], [0, 1.35], [-0.1, 0.95]], 0.025, 0.003), x + s * 0.28, 0.01, -10.05); }
    }
    // Wolken aus Pappe
    for (const [x, y, k, ry] of [[-4.1, 5.35, 1, 0.12], [4.2, 5.1, 0.85, -0.12], [-2.3, 5.9, 0.6, 0]]) r.bei(x, y, -9.8, ry, () => {
      [[-0.45, 0, 0.26], [-0.12, 0.13, 0.36], [0.28, 0.06, 0.3], [0.58, -0.03, 0.2]].forEach(([u, v, R], i) => r.teil('matt', i % 2 ? '#c9bfae' : '#b8b0a6', zifferblatt(R * k, 0.02, 40), u * k, v * k, i * 0.012, [Q, 0, 0]));
      r.teil('matt', '#c0b7a9', quader(1.15 * k, 0.16 * k, 0.02, 0.006), 0.05 * k, -0.17 * k, 0.05);
      for (const s of [-1, 1]) r.teil('matt', '#8f7a58', zylinder(0.005, 7.5 - y, 6), s * 0.3 * k, (7.5 - y) / 2 + 0.1, 0);
    });
  }
};
