// Zimmerpflanzen aus Formeln: jedes Blatt ein gewölbtes Netz mit Mittelrippe, Stiele als Rohre, dazu Töpfe.
// Farben sind Punktfarben; das Licht kommt wie bei den Möbeln aus der Vorberechnung (backen.mjs).
import * as THREE from 'three';
import { drehteil, quader, zufall, zylinder } from './werkzeug.mjs';

const farbe = (hex) => new THREE.Color(hex), V = (x, y, z) => new THREE.Vector3(x, y, z);
/**
 * Blatt entlang einer Mittellinie.
 * @param mitte t → Punkt der Mittelrippe
 * @param quer t → Einheitsvektor zur rechten Blattseite
 * @param breite (t, seite) → halbe Breite
 * @param o n = Abschnitte, falte = V-Form, welle = Randwelle, ton(t, rand) → Farbe
 */
function blatt(mitte, quer, breite, { n = 8, falte = 0.25, welle = 0, ton, spalten = 1 }) {
  const P = [], C = [], I = [], m = 2 * spalten + 1, hoch = V(0, 0, 0), c = new THREE.Color();
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = mitte(t), q = quer(t), d = mitte(Math.min(1, t + 0.02)).sub(mitte(Math.max(0, t - 0.02))).normalize();
    hoch.copy(q).cross(d).normalize();
    for (let j = 0; j < m; j++) {
      const s = (j - spalten) / spalten, b = breite(t, Math.sign(s)) * Math.abs(s), v = p.clone().addScaledVector(q, Math.sign(s) * b).addScaledVector(hoch, falte * b + welle * b * Math.sin(t * 17 + s * 2) * Math.abs(s));
      P.push(v.x, v.y, v.z); c.copy(ton(t, Math.abs(s))); C.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/** Stiel: Rohr durch eine Kurve, das dünner wird */
function stiel(kurve, r0, r1, ton, n = 6, k = 5) {
  const P = [], N = [], C = [], I = [], c = farbe(ton), a = V(0, 0, 0), b = V(0, 0, 0);
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = kurve(t), d = kurve(Math.min(1, t + 0.02)).sub(kurve(Math.max(0, t - 0.02))).normalize(); a.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(); b.copy(d).cross(a);
    const r = r0 + (r1 - r0) * t;
    for (let j = 0; j < k; j++) { const w = j / k * Math.PI * 2, n3 = a.clone().multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w)); N.push(...n3.toArray()); P.push(...p.clone().addScaledVector(n3, r).toArray()); C.push(c.r, c.g, c.b); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const p = i * k + j, q = i * k + (j + 1) % k; I.push(p, q, p + k, q, q + k, p + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
const bezier = (a, b, c) => (t) => a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(b, 2 * t * (1 - t)).addScaledVector(c, t * t);
const mischen = (a, b, t) => a.clone().lerp(b, Math.min(1, Math.max(0, t)));
/** Farbe eines Blatts: Rippe heller, Rand und Ansatz dunkler, je Blatt ein eigener Ton */
const gruen = (dunkel, hell, rippe, k) => { const a = farbe(dunkel), b = farbe(hell), r = farbe(rippe); return (t, s) => mischen(mischen(a, b, 0.25 + 0.5 * k + 0.35 * t - 0.15 * s), r, s < 0.01 ? 0.55 : 0); };

/** Alle Arten: (ablegen, h, z) mit h = Wuchshöhe über der Erde, z = Zufall. `ablegen(geometrie)` */
export const ARTEN = {
  monstera(ab, h, z) {
    const n = 13;
    for (let i = 0; i < n; i++) {
      const w = i * 2.4 + z() * 0.5, hoch = 0.45 + 0.55 * (i / n), weit = h * (0.52 - 0.24 * hoch + z() * 0.1), r = V(Math.cos(w), 0, Math.sin(w)), q0 = V(-Math.sin(w), 0, Math.cos(w));
      const spitze = r.clone().multiplyScalar(weit).setY(h * hoch * 0.9); ab(stiel(bezier(V(z() * 0.06 - 0.03, 0, z() * 0.06 - 0.03), V(r.x * weit * 0.25, h * hoch * 0.75, r.z * weit * 0.25), spitze), 0.011, 0.006, '#5d7f3c', 6));
      const L = h * (0.27 + z() * 0.09), ende = spitze.clone().addScaledVector(r, L * 0.86).add(V(0, -L * (0.42 + z() * 0.3), 0)), knick = spitze.clone().addScaledVector(r, L * 0.5).add(V(0, L * 0.06, 0));
      // Herzform mit tiefen Einschnitten zwischen den Lappen
      const form = (t, s) => { const g = Math.sin(Math.min(1, t * 0.93 + 0.12) * Math.PI) ** 0.62 * (1 - 0.25 * t), k = Math.abs(((t * 5.5 + (s > 0 ? 0.25 : 0)) % 1) - 0.5) * 2; return L * 0.5 * g * (t > 0.16 && t < 0.9 ? 1 - 0.55 * Math.max(0, k - 0.62) / 0.38 : 1) + 0.002; };
      ab(blatt(bezier(spitze, knick, ende), () => q0, form, { n: 44, falte: 0.16, welle: 0.05, ton: gruen('#1d4222', '#3f7a35', '#8fae62', z()) }));
    }
  },
  gummibaum(ab, h, z) {
    for (let s = 0; s < 3; s++) {
      const w = s * 2.1 + z(), H = h * (1 - s * 0.17), neig = 0.1 + s * 0.05, st = bezier(V(Math.cos(w) * 0.03, 0, Math.sin(w) * 0.03), V(Math.cos(w) * neig * 0.4, H * 0.5, Math.sin(w) * neig * 0.4), V(Math.cos(w) * neig * h * 0.7, H * 0.97, Math.sin(w) * neig * h * 0.7));
      ab(stiel(st, 0.016, 0.006, '#5b4a38', 8, 6));
      const n = Math.round(13 * H / 1.8) + 5;
      for (let i = 0; i < n; i++) {
        const t = 0.2 + 0.8 * i / (n - 1), a = i * 2.4 + s, r = V(Math.cos(a), 0, Math.sin(a)), q = V(-Math.sin(a), 0, Math.cos(a)), p = st(t), L = 0.24 + z() * 0.08 - 0.06 * Math.max(0, t - 0.8) * 5 * 0.5, steil = 0.15 + 0.75 * t ** 3 + z() * 0.2;
        const p1 = p.clone().addScaledVector(r, 0.045).add(V(0, 0.02, 0));
        ab(blatt(bezier(p1, p1.clone().addScaledVector(r, L * 0.5).add(V(0, L * steil, 0)), p1.clone().addScaledVector(r, L * 0.95).add(V(0, L * (steil - 0.45), 0))), () => q, (u) => L * 0.27 * Math.sin(Math.min(1, u * 0.97 + 0.02) * Math.PI) ** 0.7 + 0.001, { n: 16, falte: 0.22, ton: gruen('#16321d', '#2f5a2c', '#7d9a55', z()) }));
      }
      ab(stiel((t) => st(1).add(V(0, t * 0.09, 0)), 0.006, 0.001, '#a8433a', 2, 5));
    }
  },
  strelitzie(ab, h, z) {
    const n = 10;
    for (let i = 0; i < n; i++) {
      const w = i * 2.4 + z() * 0.4, hoch = 0.5 + 0.5 * (i / (n - 1)), weit = h * (0.3 - 0.2 * hoch + z() * 0.05), r = V(Math.cos(w), 0, Math.sin(w)), q = V(-Math.sin(w), 0, Math.cos(w)), H = h * hoch * 0.64;
      const spitze = r.clone().multiplyScalar(weit).setY(H); ab(stiel(bezier(r.clone().multiplyScalar(0.03), r.clone().multiplyScalar(weit * 0.35).setY(H * 0.6), spitze), 0.014, 0.008, '#6d8a4a', 6));
      // Risse sitzen genau auf einem Abschnitt, damit sie als schmale Kerbe erscheinen statt als Stufe
      const m = 44, L = h * (0.33 + z() * 0.06), risse = [0.3 + z() * 0.1, 0.55 + z() * 0.1, 0.78], neig = 0.45 + z() * 0.3, g = gruen('#27502c', '#5a8f49', '#a9c07a', z());
      const kerbe = (t, s) => risse.some((x) => Math.round(t * m) === Math.round((x + s * 0.04) * m));
      ab(blatt(bezier(spitze, spitze.clone().addScaledVector(r, L * 0.18).add(V(0, L * 0.6, 0)), spitze.clone().addScaledVector(r, L * neig).add(V(0, L * 0.82, 0))), () => q,
        (t, s) => (L * 0.23 * Math.sin(Math.min(1, t * 0.95 + 0.05) * Math.PI) ** 0.55 + 0.002) * (s && kerbe(t, s) ? 0.5 : 1),
        { n: m, spalten: 2, falte: 0.3, welle: 0.05, ton: (t, s) => g(t, s).multiplyScalar(1 + (s > 0.01 ? 0.07 * Math.sin(t * 75 - s * 5) : 0)) }));
    }
  },
  sansevieria(ab, h, z) {
    for (let i = 0; i < 15; i++) {
      const w = i * 2.4, R = 0.02 + 0.028 * Math.sqrt(i), H = h * (0.55 + 0.45 * z()), neig = 0.05 + R * 1.3, p = V(Math.cos(w) * R, 0, Math.sin(w) * R), a = w + 1.2 + z(), q = V(Math.cos(a), 0, Math.sin(a)), dunkel = farbe('#23452c'), hell = farbe('#6f9468'), rand = farbe('#c9c56e'), ph = z() * 9;
      ab(blatt(bezier(p, p.clone().add(V(Math.cos(w) * neig * 0.2, H * 0.5, Math.sin(w) * neig * 0.2)), p.clone().add(V(Math.cos(w) * neig * h, H, Math.sin(w) * neig * h))), (t) => q.clone().applyAxisAngle(V(0, 1, 0), t * 0.5), (t) => 0.034 * (0.65 + 0.7 * t) * Math.min(1, (1 - t) * 3.2) ** 0.7 + 0.0005, { n: 18, falte: 0.35, spalten: 2, ton: (t, s) => s > 0.9 ? rand : mischen(dunkel, hell, 0.5 + 0.5 * Math.sin(t * 46 + ph + s * 1.5)) }));
    }
  },
  aloe(ab, h, z) {
    for (let i = 0; i < 17; i++) {
      const w = i * 2.4, k = i / 17, r = V(Math.cos(w), 0, Math.sin(w)), q = V(-Math.sin(w), 0, Math.cos(w)), L = h * (1.05 - 0.2 * z()), steil = 0.35 + 0.65 * k;
      const g = gruen('#4f7a55', '#8fb58a', '#a9c9a0', z());
      for (const s of [1, -1]) ab(blatt(bezier(r.clone().multiplyScalar(0.012), r.clone().multiplyScalar(L * 0.5 * (1 - steil * 0.5)).setY(L * 0.4 * steil), r.clone().multiplyScalar(L * (1 - steil * 0.72)).setY(L * steil)), () => q.clone().multiplyScalar(s), (t) => h * 0.09 * (1 - t) ** 0.8 + 0.0006, { n: 6, falte: 0.35, ton: g }));
    }
  },
  olive(ab, h, z) {
    const zweig = (p, d, L, r, tiefe) => {
      const e = p.clone().addScaledVector(d, L).add(V((z() - 0.5) * L * 0.3, 0, (z() - 0.5) * L * 0.3)), k = bezier(p, p.clone().addScaledVector(d, L * 0.5).add(V((z() - 0.5) * L * 0.25, L * 0.04, (z() - 0.5) * L * 0.25)), e);
      ab(stiel(k, r, r * 0.55, tiefe > 1 ? '#7a6d5c' : '#837a63', tiefe > 2 ? 7 : 3, tiefe > 2 ? 7 : 4));
      if (tiefe <= 1) for (let i = 0; i < 9; i++) {
        const t = 0.15 + 0.85 * i / 8, a = i * 1.6 + z(), o = k(t), r2 = V(Math.cos(a), 0.55 + z() * 0.5, Math.sin(a)).normalize(), q = V(-Math.sin(a), 0, Math.cos(a)), LL = 0.05 + z() * 0.03;
        ab(blatt((u) => o.clone().addScaledVector(r2, u * LL).add(V(0, -u * u * 0.012, 0)), () => q, (u) => 0.0085 * Math.sin((u * 0.94 + 0.03) * Math.PI) + 0.0004, { n: 3, falte: 0.3, ton: gruen('#4c5e40', '#8d9c78', '#a9b48e', z()) }));
      }
      if (tiefe > 0) { const n = tiefe > 2 ? 5 : 4; for (let i = 0; i < n; i++) { const a = i * 2.4 + z() * 1.2, dd = d.clone().multiplyScalar(0.55).add(V(Math.cos(a) * 0.75, 0.25 + z() * 0.45, Math.sin(a) * 0.75)).normalize(); zweig(k(tiefe > 2 ? 0.72 + 0.28 * i / n : 0.45 + 0.55 * i / n), dd, tiefe > 2 ? h * 0.25 : L * 0.62, r * 0.5, tiefe - 1); } }
    };
    zweig(V(0, 0, 0), V(0.04, 1, 0.02).normalize(), h * 0.52, 0.024, 3);
  },
  farn(ab, h, z) {
    for (let i = 0; i < 24; i++) {
      const w = i * 2.4 + z() * 0.3, k = z(), r = V(Math.cos(w), 0, Math.sin(w)), q = V(-Math.sin(w), 0, Math.cos(w)), L = h * (0.75 + 0.35 * z()), auf = 0.5 + 0.5 * (i / 24), c = bezier(r.clone().multiplyScalar(0.02), r.clone().multiplyScalar(L * 0.35).setY(L * auf * 0.95), r.clone().multiplyScalar(L * (1.05 - 0.45 * auf)).setY(L * (auf * 0.62 - 0.22)));
      ab(stiel(c, 0.004, 0.001, '#6b7d3a', 7, 3));
      const g = gruen('#2c5526', '#6fa045', '#7fae54', k);
      for (let j = 0; j < 17; j++) { const t = 0.14 + 0.85 * j / 17, o = c(t), d = c(Math.min(1, t + 0.03)).sub(o).normalize(), l = L * 0.2 * Math.sin((t * 0.92 + 0.1) * Math.PI) ** 0.8 + 0.006;
        for (const s of [1, -1]) { const v = q.clone().multiplyScalar(s).addScaledVector(d, 0.42).normalize(); ab(blatt((u) => o.clone().addScaledVector(v, u * l).add(V(0, -u * u * l * 0.25, 0)), () => d, (u) => L * 0.017 * (1 - u * u * 0.85), { n: 2, falte: 0.1, ton: g })); } }
    }
  },
  /** Kentiapalme: lange überhängende Wedel mit schmalen Fiedern */
  palme(ab, h, z) {
    for (let i = 0; i < 11; i++) {
      const w = i * 2.4 + z() * 0.4, r = V(Math.cos(w), 0, Math.sin(w)), q = V(-Math.sin(w), 0, Math.cos(w)), H = h * (0.62 + 0.38 * z()), weit = h * (0.3 + 0.16 * z()), c = bezier(r.clone().multiplyScalar(0.03), r.clone().multiplyScalar(weit * 0.22).setY(H * 1.12), r.clone().multiplyScalar(weit * 1.25).setY(H * 0.8));
      ab(stiel(c, 0.011, 0.002, '#6f8a45', 12, 5));
      const g = gruen('#23502a', '#548c3f', '#8fb060', z()), n = 22;
      for (let j = 0; j < n; j++) { const t = 0.4 + 0.59 * j / (n - 1), o = c(t), d = c(Math.min(1, t + 0.02)).sub(c(t - 0.02)).normalize(), l = h * 0.2 * Math.sin((0.22 + 0.74 * (j / (n - 1))) * Math.PI) ** 0.7 + 0.03;
        for (const s of [1, -1]) { const v = q.clone().multiplyScalar(s).addScaledVector(d, 0.75).normalize(); ab(blatt((u) => o.clone().addScaledVector(v, u * l).add(V(0, u * l * 0.12 - u * u * l * 0.5, 0)), () => d, (u) => l * 0.055 * Math.sin((u * 0.93 + 0.06) * Math.PI) ** 0.6 + 0.0004, { n: 5, falte: 0.35, ton: g })); } }
    }
  },
  /** Ufopflanze: runde Blätter auf dünnen Stielen */
  pilea(ab, h, z) {
    for (let i = 0; i < 26; i++) {
      const w = i * 2.4, k = (i + 0.5) / 26, r = V(Math.cos(w), 0, Math.sin(w)), q = V(-Math.sin(w), 0, Math.cos(w)), weit = h * (0.62 - 0.42 * k), H = h * (0.3 + 0.66 * k), p = r.clone().multiplyScalar(weit).setY(H), R = h * (0.12 + 0.05 * z());
      ab(stiel(bezier(V(0, h * 0.1 + 0.3 * k * h, 0), r.clone().multiplyScalar(weit * 0.5).setY(H * 0.95), p), 0.0035, 0.002, '#8d9a58', 5, 4));
      const d = r.clone().multiplyScalar(0.86).add(V(0, -0.5, 0)).normalize(), a = p.clone().addScaledVector(d, -R * 0.6);
      ab(blatt((u) => a.clone().addScaledVector(d, u * 2 * R).add(V(0, -0.1 * R * (2 * u - 1) ** 2, 0)), () => q, (u) => R * Math.sqrt(Math.max(0.0004, 1 - (2 * u - 1) ** 2)), { n: 14, spalten: 2, falte: -0.06, ton: gruen('#2f6b35', '#5fa04a', '#a9cf80', z()) }));
    }
    ab(stiel((t) => V(0, t * h * 0.42, 0), 0.009, 0.006, '#7a5f42', 3, 6));
  },
  /** Säulenkaktus mit Rippen, zwei Armen und hellen Dornen */
  kaktus(ab, h, z) {
    const saeule = (kurve, R, hoch) => {
      const n = 22, k = 40, P = [], C = [], I = [], hell = farbe('#6f9a5c'), dunkel = farbe('#2f5a3a'), c = new THREE.Color(), a = V(0, 0, 0), b = V(0, 0, 0);
      for (let i = 0; i <= n; i++) { const t = i / n, p = kurve(t), d = kurve(Math.min(1, t + 0.02)).sub(kurve(Math.max(0, t - 0.02))).normalize(); a.set(1, 0, 0).addScaledVector(d, -d.x).normalize(); b.copy(d).cross(a); const kuppe = t > 0.86 ? Math.sqrt(Math.max(0, 1 - ((t - 0.86) / 0.14) ** 2)) : 1;
        for (let j = 0; j < k; j++) { const w = j / k * Math.PI * 2, rippe = 0.5 + 0.5 * Math.cos(w * 10), v = p.clone().addScaledVector(a, Math.cos(w) * R * kuppe * (0.8 + 0.2 * rippe)).addScaledVector(b, Math.sin(w) * R * kuppe * (0.8 + 0.2 * rippe)); P.push(v.x, v.y, v.z); c.copy(dunkel).lerp(hell, rippe); C.push(c.r, c.g, c.b); } }
      for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const p = i * k + j, q = i * k + (j + 1) % k; I.push(p, p + k, q, q, p + k, q + k); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); ab(g);
      for (let i = 1; i < hoch; i++) for (let j = 0; j < 10; j++) { const t = i / hoch * 0.9, w = j / 10 * Math.PI * 2, o = kurve(t), r = V(Math.cos(w), 0, Math.sin(w)); for (const s of [-0.5, 0.5]) { const e = r.clone().add(V(-r.z * s, 0.3, r.x * s)).normalize(); ab(stiel((u) => o.clone().addScaledVector(r, R * 0.98).addScaledVector(e, u * R * 0.3), 0.0012, 0.0004, '#e6dcb4', 1, 3)); } }
    };
    const R = h * 0.085; saeule((t) => V(0, t * h, 0), R, 13);
    for (const [s, y, l] of [[1, 0.42, 0.36], [-1, 0.56, 0.26]]) { const w = z() * 0.6, d = V(Math.cos(w) * s, 0, Math.sin(w) * s), o = V(0, h * y, 0); saeule((t) => t < 0.4 ? bezier(o, o.clone().addScaledVector(d, h * 0.2), o.clone().addScaledVector(d, h * 0.2).add(V(0, h * 0.12, 0)))(t / 0.4) : o.clone().addScaledVector(d, h * 0.2).add(V(0, h * (0.12 + (t - 0.4) / 0.6 * l), 0)), R * 0.68, 7); }
  },
  /** Rankt über die Kante des Regals, auf dem er steht: `vorn` = Abstand bis zur Kante in Richtung +z, `tief` = Oberkante unter der Pflanze */
  efeu(ab, h, z, { kante: [, vorn] = [0, 0.05], tief = 0 }) {
    for (let i = 0; i < 9; i++) {
      const s = (i - 4) / 4 * (0.16 + 0.05 * z()), L = h * (0.45 + 0.55 * z()), ab1 = vorn + 0.045 + z() * 0.05, bogen = 0.18 + vorn * 0.5;
      // Erst über das Brett bis vor die Kante, dann frei nach unten
      const auf = bezier(V(0, 0.02, 0), V(s * 0.4, 0.1, vorn * 0.7), V(s, 0.045 - tief, ab1)), c = (t) => t < bogen ? auf(t / bogen) : V(s * (1 + 0.35 * (t - bogen)), 0.045 - tief - L * ((t - bogen) / (1 - bogen)) ** 1.25, ab1 + 0.012 * Math.sin(t * 9 + i));
      ab(stiel(c, 0.0028, 0.0014, '#6a6a3c', 10, 3));
      const n = Math.round(L * 26) + 5;
      for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, a = Math.PI / 2 + (j % 2 ? 0.85 : -0.85) + (z() - 0.5) * 0.9, o = c(t), r = V(Math.cos(a), -0.35 - z() * 0.5, Math.sin(a)).normalize(), q = V(-Math.sin(a), 0, Math.cos(a)), g = 0.035 + z() * 0.022, zacke = [0.05, 0.95, 0.5, 0.62, 0.22, 0.01];
        ab(blatt((u) => o.clone().addScaledVector(r, 0.012 + u * g * 1.25), () => q, (u) => g * zacke[Math.round(u * 5)], { n: 5, falte: 0.2, ton: gruen('#2b4e2b', '#6d9450', '#b9c98f', z()) })); }
    }
  }
};

/** Töpfe: Aussenform (Radius, Höhe), Oberkante der Erde und Oberfläche */
const TOEPFE = {
  rund: { r: 0.21, erde: 0.36, p: [[0, 0], [0.135, 0], [0.16, 0.012], [0.2, 0.14], [0.212, 0.27], [0.205, 0.385], [0.2, 0.4], [0.188, 0.4], [0.182, 0.36], [0.182, 0.3]] },
  kegel: { r: 0.17, erde: 0.33, p: [[0, 0], [0.105, 0], [0.112, 0.008], [0.168, 0.34], [0.172, 0.37], [0.158, 0.37], [0.15, 0.32]] },
  klein: { r: 0.075, erde: 0.105, p: [[0, 0], [0.05, 0], [0.055, 0.006], [0.07, 0.1], [0.076, 0.102], [0.076, 0.122], [0.066, 0.122], [0.062, 0.1]] },
  staender: { r: 0.18, erde: 0.6, y: 0.3, p: [[0, 0.27], [0.12, 0.27], [0.16, 0.3], [0.178, 0.42], [0.17, 0.62], [0.16, 0.635], [0.15, 0.62], [0.146, 0.58]] },
  fass: { r: 0.24, erde: 0.42, p: [[0, 0], [0.19, 0], [0.225, 0.1], [0.238, 0.23], [0.225, 0.36], [0.2, 0.46], [0.18, 0.46], [0.18, 0.4]] }
};
/** Biegt Blätter und Stiele weich nach vorn, bevor sie durch die Wand hinter der Pflanze (bei z = -wand) stossen */
function vorWand(g, wand) {
  const p = g.attributes.position, a = wand * 0.35, rest = wand - a;
  for (let i = 0; i < p.count; i++) { const z = -p.getZ(i); if (z > a) p.setZ(i, -a - rest * (1 - Math.exp((a - z) / rest))); }
  g.computeVertexNormals(); return g;
}
/** Pflanze samt Topf in den Raum stellen; p.wand = Abstand zur Wand dahinter, falls sie eng steht */
export function pflanzen(r, p, samen) {
  const z = zufall(samen * 7919 + 13), t = p.topf ? TOEPFE[p.topf] : null, y = t?.erde ?? 0;
  r.bei(p.x, p.y, p.z, p.kante ? p.kante[0] : p.topf ? z() * 6.28 : 0, () => {
    if (t) {
      const holz = p.topf === 'fass';
      r.teil(holz ? 'holz' : 'matt', holz ? '#a8784e' : p.ton, drehteil(t.p, p.topf === 'klein' ? 14 : 28));
      r.teil('matt', '#2b2018', zylinder(t.p.at(-1)[0] + 0.002, 0.02, 14), 0, t.erde - 0.01, 0);
      if (holz) for (const h of [0.1, 0.36]) r.teil('metall', '#4a4743', zylinder(0.2295, 0.03, 28), 0, h, 0);
      if (p.topf === 'staender') { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; r.teil('holz', '#8f6a45', quader(0.024, 0.46, 0.024, 0.004), Math.cos(a) * 0.19, 0.23, Math.sin(a) * 0.19); } for (const a of [0, Math.PI / 2]) r.teil('holz', '#8f6a45', quader(0.38, 0.022, 0.02, 0.003), 0, 0.255, 0, [0, a, 0]); }
      // Untersetzer und einige Kiesel auf der Erde
      if (p.topf === 'rund' || p.topf === 'kegel') { for (let i = 0; i < 9; i++) { const a = z() * 6.28, R = t.r * 0.7 * Math.sqrt(z()); r.teil('matt', ['#8d857a', '#6f675d', '#a59c8e'][i % 3], quader(0.026, 0.014, 0.02, 0.005), Math.cos(a) * R, t.erde + 0.006, Math.sin(a) * R, [0, a, 0]); } }
    }
    ARTEN[p.art]((g) => r.teil('blatt', '#ffffff', p.wand ? vorWand(g, p.wand) : g, 0, y, 0), Math.max(0.12, p.hoehe - (p.topf ? y : 0)), z, { ...p, tief: y });
  });
}
