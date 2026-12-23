// Werkzeug für die Raumausstattung: Grundformen, Möbelteile und das Sammeln je Oberfläche.
// Raumkoordinaten wie in der Ausstellung: Boden y = 0, Öffnung bei z = 0, Rückwand z = -11, Seitenwände x = ±6.
import * as THREE from 'three';

export const B = 6, T = 11, H = 7.6;
/** Oberlicht in der Decke */
export const OBERLICHT = { x: 4.3, z0: -5.35, z1: -4.25 };

/** Oberflächen mit Textur-Koordinaten (Kachel in Metern); alle übrigen kommen ohne Textur aus */
export const KACHEL = { holz: 1.2, putz: 3.6, stein: 2.4, ziegel: 1.6, fliese: 1.2, loch: 0.4, stoff: 0.6, teppich: 0.5, diele: 2.4, schiefer: 2.6, spielteppich: 2.2 };

export function zufall(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

/** Quader mit gefasten Kanten. Die Fasen teilen sich die Punkte der Flächen: runde Kante ohne zusätzliche Punkte. */
export function quader(w, h, d, fase = Math.min(0.012, Math.min(w, h, d) * 0.22), raster = 0.9) {
  const dim = [w, h, d], half = dim.map((v) => v / 2), seg = dim.map((v) => Math.max(1, Math.ceil(v / raster - 0.2)));
  const P = [], N = [], I = [];
  const at = new Map();
  // Je Achse und Vorzeichen eine Fläche als Raster; die Ränder sind um die Fase eingerückt
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    for (let i = 0; i <= seg[u]; i++) for (let j = 0; j <= seg[v]; j++) {
      const p = [0, 0, 0], n = [0, 0, 0];
      p[a] = s * half[a]; n[a] = s;
      p[u] = (i / seg[u] * 2 - 1) * (half[u] - fase); p[v] = (j / seg[v] * 2 - 1) * (half[v] - fase);
      at.set(`${a}${s}|${i}|${j}`, P.length / 3); P.push(...p); N.push(...n);
    }
    const q = (i, j) => at.get(`${a}${s}|${i}|${j}`);
    for (let i = 0; i < seg[u]; i++) for (let j = 0; j < seg[v]; j++) {
      const [A, C, D, E] = [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)];
      if (s > 0) I.push(A, C, D, A, D, E); else I.push(A, D, C, A, E, D);
    }
  }
  const tri = (a, b, c) => {
    // Umlaufsinn nach aussen: Der Quader ist konvex, der Schwerpunkt zeigt von der Mitte weg
    const g = (k) => new THREE.Vector3(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
    const pa = g(a), pb = g(b), pc = g(c), n = pb.clone().sub(pa).cross(pc.clone().sub(pa));
    if (n.dot(pa.add(pb).add(pc)) >= 0) I.push(a, b, c); else I.push(a, c, b);
  };
  if (fase > 0) {
    const idx = (axis, sign, coord) => { const u = (axis + 1) % 3, v = (axis + 2) % 3; return at.get(`${axis}${sign}|${coord[u]}|${coord[v]}`); };
    for (let e = 0; e < 3; e++) {
      const u = (e + 1) % 3, v = (e + 2) % 3;
      for (const su of [-1, 1]) for (const sv of [-1, 1]) for (let i = 0; i < seg[e]; i++) {
        const c = (k) => { const r = [0, 0, 0]; r[e] = k; r[u] = su > 0 ? seg[u] : 0; r[v] = sv > 0 ? seg[v] : 0; return r; };
        const a1 = idx(u, su, c(i)), a2 = idx(u, su, c(i + 1)), b1 = idx(v, sv, c(i)), b2 = idx(v, sv, c(i + 1));
        tri(a1, a2, b2); tri(a1, b2, b1);
      }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const c = [x > 0 ? seg[0] : 0, y > 0 ? seg[1] : 0, z > 0 ? seg[2] : 0];
      tri(idx(0, x, c), idx(1, y, c), idx(2, z, c));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setIndex(I);
  return g;
}

export const zylinder = (r, h, n = 20, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n, Math.max(1, Math.ceil(h / 0.9)));
export const kugel = (r, n = 16) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7));
export const drehteil = (punkte, n = 24) => new THREE.LatheGeometry(punkte.map(([r, y]) => new THREE.Vector2(r, y)), n);
/** Zifferblatt mit mehreren Ringen: Das Licht sitzt in den Eckpunkten, eine einzelne Mitte unter der Zeigernabe färbte alles dunkel */
export const zifferblatt = (R, d, n = 48) => drehteil([[0, d / 2], ...[0.09, 0.14, 0.3, 0.5, 0.75, 1].map((k) => [R * k, d / 2]), [R, -d / 2]].reverse(), n);
export const ring = (R, r, n = 32, m = 8, bogen = Math.PI * 2) => new THREE.TorusGeometry(R, r, m, n, bogen);
export function rohr(punkte, r, n = 8, seg = punkte.length * 5, zu = false) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punkte.map((p) => new THREE.Vector3(...p)), zu, 'centripetal'), seg, r, n, zu);
}
/** Vieleck in der xy-Ebene, nach z auf Dicke d gezogen, mittig */
export function platte(punkte, d, fase = 0.004, loecher = []) {
  const s = new THREE.Shape(punkte.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const l of loecher) s.holes.push(new THREE.Path(l.map(([x, y]) => new THREE.Vector2(x, y))));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0005, d - 2 * fase), bevelEnabled: fase > 0, bevelThickness: fase, bevelSize: fase, bevelOffset: -fase, bevelSegments: 1, curveSegments: 12 });
  g.translate(0, 0, -d / 2 + fase);
  return g;
}
/** Leiste mit Profil (Punkte [Abstand von der Wand, Höhe]) entlang x, Länge l */
export function leiste(profil, l) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(profil.map(([x, y]) => new THREE.Vector2(x, y))), { depth: l, bevelEnabled: false, steps: Math.max(1, Math.ceil(l / 0.9)), curveSegments: 6 });
  // Profil liegt in xy und wird entlang z gezogen → Länge auf x, Abstand auf z
  g.translate(0, 0, -l / 2).rotateY(-Math.PI / 2);
  return g;
}

const v = new THREE.Vector3(), nrm = new THREE.Matrix3(), farbe = new THREE.Color();

export class Raum {
  constructor(id) {
    this.id = id;
    /** Oberfläche → gesammelte Punkte */
    this.teile = new Map();
    /** Lichtquellen für die Lichtberechnung */
    this.lichter = [];
    this.pflanzen = [];
    /** Sitzbank neben dem Eingang; null = keine */
    this.bank = { x: B - 0.65, z: -1.9 };
    this.huelle = {};
    this.stapel = [new THREE.Matrix4()];
  }
  /** Alles, was `f` baut, wird verschoben und gedreht */
  bei(x, y, z, ry, f, scale = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(scale, scale, scale));
    this.stapel.push(this.stapel.at(-1).clone().multiply(m));
    f(this);
    this.stapel.pop();
    return this;
  }
  /** Punkt aus der aktuellen Lage in Raumkoordinaten */
  welt(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.stapel.at(-1)).toArray(); }
  /**
   * Form ablegen. `rot` in Bogenmass (XYZ).
   * @param ton Farbe (sRGB) der Oberfläche
   */
  teil(oberflaeche, ton, geo, x = 0, y = 0, z = 0, rot = [0, 0, 0]) {
    const eigen = geo.attributes.color;
    const g = geo.index ? geo : (() => { const c = geo.clone(); c.setIndex([...Array(c.attributes.position.count).keys()]); return c; })();
    const local = new THREE.Matrix4().compose(v.set(x, y, z).clone(), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1));
    const m = this.stapel.at(-1).clone().multiply(local);
    nrm.getNormalMatrix(m);
    let t = this.teile.get(oberflaeche);
    if (!t) this.teile.set(oberflaeche, t = { pos: [], nor: [], uv: [], ton: [], idx: [], glatt: [] });
    const basis = t.pos.length / 3, pos = g.attributes.position, nor = g.attributes.normal;
    farbe.set(ton);
    const [r, gr, b] = [farbe.r, farbe.g, farbe.b];
    // Maserung und Gewebe laufen entlang der längsten Seite des Bauteils
    g.computeBoundingBox();
    const size = g.boundingBox.getSize(new THREE.Vector3()).toArray();
    const k = KACHEL[oberflaeche] ?? 0;
    const laengs = oberflaeche === 'holz';
    // Jedes Bauteil bekommt seinen eigenen Ausschnitt der Maserung
    const du = laengs ? ((basis * 0.37) % 1) : 0, dv = laengs ? ((basis * 0.61) % 1) : 0;
    const spiegel = m.determinant() < 0;
    for (let i = 0; i < pos.count; i++) {
      const lp = [pos.getX(i), pos.getY(i), pos.getZ(i)], ln = [nor.getX(i), nor.getY(i), nor.getZ(i)];
      v.set(...lp).applyMatrix4(m); const wp = v.toArray(); t.pos.push(...wp);
      v.set(...ln).applyMatrix3(nrm).normalize(); const wn = v.toArray(); t.nor.push(...wn);
      // Eigene Farbe je Punkt (Blätter) oder eine Farbe für das ganze Bauteil
      if (eigen) t.ton.push(eigen.getX(i), eigen.getY(i), eigen.getZ(i)); else t.ton.push(r, gr, b);
      if (k) {
        const [P, N, S] = laengs ? [lp, ln, size] : [wp, wn, [0, 0, 0]];
        const a = N.map(Math.abs), weg = a[1] >= a[0] && a[1] >= a[2] ? 1 : a[0] >= a[2] ? 0 : 2;
        let [p, q] = weg === 1 ? [0, 2] : weg === 0 ? [2, 1] : [0, 1];
        if (laengs && S[p] > S[q]) [p, q] = [q, p];
        t.uv.push(P[p] / k + du, P[q] / k + dv);
      }
    }
    const ix = g.index;
    for (let i = 0; i < ix.count; i += 3) {
      const [a, c, d] = [ix.getX(i) + basis, ix.getX(i + 1) + basis, ix.getX(i + 2) + basis];
      if (spiegel) t.idx.push(a, d, c); else t.idx.push(a, c, d);
    }
    return this;
  }
  /** Strahler: Ort, Ziel, Farbe, Stärke (Candela), Öffnung (Bogenmass), weicher Rand 0 bis 1 */
  strahler(pos, ziel, ton, staerke, winkel = 0.6, rand = 0.8) { this.lichter.push({ art: 'strahler', pos: this.welt(...pos), ziel: this.welt(...ziel), ton: lin(ton), staerke, winkel, rand }); return this; }
  /** Lampe, die nach allen Seiten leuchtet; `r` macht die Schatten weich */
  lampe(pos, ton, staerke, r = 0.12) { this.lichter.push({ art: 'lampe', pos: this.welt(...pos), ton: lin(ton), staerke, r }); return this; }
  /** Rechteckige Leuchtfläche: Mitte, halbe Kanten u und v, Richtung n */
  flaeche(pos, u, w, n, ton, staerke) { this.lichter.push({ art: 'flaeche', pos: this.welt(...pos), u, v: w, n, ton: lin(ton), staerke }); return this; }
  pflanze(art, x, z, hoehe, topf, ton, y = 0, kante) { this.pflanzen.push({ art, x, z, y, hoehe, topf, ton, kante }); return this; }
}
function lin(ton) { const c = new THREE.Color(ton); return [c.r, c.g, c.b]; }
