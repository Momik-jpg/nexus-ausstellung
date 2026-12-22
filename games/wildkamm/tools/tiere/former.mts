// Werkbank für organische Tierkörper: weiche Röhren und Ellipsoide werden zu einem Distanzfeld verschmolzen,
// mit Marching Cubes vernetzt, eingefärbt, mit Umgebungsverdeckung abgedunkelt und gewichtet an die Gelenke
// gehängt. Harte Teile (Hörner, Krallen, Zähne, Augen, Federn, Platten) entstehen als eigene Netze im selben Topf.
// Läuft nur beim Backen (tools/tiere/backen.mts), nicht im Spiel.
import * as THREE from 'three';
import * as MC from 'three/examples/jsm/objects/MarchingCubes.js';

const edgeTable = (MC as unknown as { edgeTable: Int32Array }).edgeTable;
const triTable = (MC as unknown as { triTable: Int32Array }).triTable;

export type V3 = [number, number, number];
/** Oberflächenart: steuert im Shader Relief, Rauheit und Leuchten */
export const FELL = 0, SCHUPPEN = 1, GLATT = 2, AUGE = 3, GLUT = 4, FEDER = 5;

/** Ein Stück Röhre zwischen zwei Punkten mit elliptischem Querschnitt */
interface Seg {
  ax: number; ay: number; az: number; vx: number; vy: number; vz: number; l2: number;
  /** Seite und Höhe des Querschnitts */
  s: V3; u: V3;
  rx0: number; rx1: number; ry0: number; ry1: number;
  j0: number; j1: number;
}
interface Prim { segs: Seg[]; k: number; group: string; col: THREE.Color; mat: number; cx: number; cy: number; cz: number; rad: number }
export interface Opt { k?: number; g?: string; m?: number; n?: number }
/** Punkt einer Röhre: x, y, z, halbe Breite, halbe Höhe */
export type Pt = [number, number, number, number, number?];
export type Malen = (p: V3, n: V3, c: THREE.Color, mat: number) => void;

const hash = (x: number, y: number, z: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function rausch(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const L = (a: number, b: number, t: number) => a + (b - a) * t;
  const q = (a: number, b: number) => L(hash(xi, yi + a, zi + b), hash(xi + 1, yi + a, zi + b), u);
  return L(L(q(0, 0), q(1, 0), v), L(q(0, 1), q(1, 1), v), w);
}
export const fbm = (x: number, y: number, z: number) => rausch(x, y, z) * 0.6 + rausch(x * 2.1 + 7, y * 2.1, z * 2.1) * 0.28 + rausch(x * 4.3, y * 4.3 + 3, z * 4.3) * 0.12;
export const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const tmpC = new THREE.Color();
export const misch = (c: THREE.Color, hex: number, t: number) => { if (t > 0) c.lerp(tmpC.setHex(hex), Math.min(1, t)); };

export interface Netz { pos: number[]; nor: number[]; col: number[]; mat: number[]; si: number[]; sw: number[]; idx: number[] }

export class Tier {
  prims: Prim[] = [];
  hart: (() => void)[] = [];
  out: Netz = { pos: [], nor: [], col: [], mat: [], si: [], sw: [], idx: [] };
  augen: { p: V3; n: V3; r: number; c: number }[] = [];
  joints: string[];
  pivots: Map<string, V3>;
  constructor(joints: string[], pivots: Map<string, V3>) { this.joints = joints; this.pivots = pivots; }
  ji(n: string): number {
    const i = this.joints.indexOf(n);
    if (i < 0) throw new Error('Gelenk fehlt: ' + n);
    return i;
  }

  /** Röhre durch Punkte (Catmull-Rom); j = ein Gelenk für alles oder eines pro Punkt */
  T(j: string | string[], pts: Pt[], c: number, o: Opt = {}): this {
    const n = o.n ?? 5;
    const js = pts.map((_, i) => this.ji(typeof j === 'string' ? j : j[Math.min(i, j.length - 1)]));
    const get = (i: number) => { const p = pts[Math.max(0, Math.min(pts.length - 1, i))]; return [p[0], p[1], p[2], p[3], p[4] ?? p[3]]; };
    const cr = (i: number, t: number) => {
      const a = get(i - 1), b = get(i), d = get(i + 1), e = get(i + 2);
      return b.map((_, q) => {
        const v = 0.5 * (2 * b[q] + (d[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * d[q] - e[q]) * t * t + (3 * b[q] - a[q] - 3 * d[q] + e[q]) * t * t * t);
        return q > 2 ? Math.max(0.004, Math.min(Math.max(b[q], d[q]) * 1.06, Math.max(Math.min(b[q], d[q]) * 0.94, v))) : v;
      });
    };
    const segs: Seg[] = [];
    for (let i = 0; i < pts.length - 1; i++)
      for (let q = 0; q < n; q++) {
        const a = cr(i, q / n), b = cr(i, (q + 1) / n);
        const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const l2 = v.lengthSq() || 1e-9;
        const d = v.clone().normalize();
        const s = new THREE.Vector3(1, 0, 0);
        if (Math.abs(d.x) > 0.8) s.set(0, 0, 1);
        s.addScaledVector(d, -s.dot(d)).normalize();
        const u = d.clone().cross(s).normalize();
        segs.push({ ax: a[0], ay: a[1], az: a[2], vx: v.x, vy: v.y, vz: v.z, l2, s: s.toArray(), u: u.toArray(), rx0: a[3], rx1: b[3], ry0: a[4], ry1: b[4], j0: js[i] + (js[i] === js[i + 1] ? 0 : 0) , j1: js[i + 1] });
        const sg = segs[segs.length - 1] as Seg & { f0: number; f1: number };
        sg.f0 = q / n;
        sg.f1 = (q + 1) / n;
      }
    this.push(segs, c, o);
    return this;
  }
  /** Ellipsoid (als kurze Röhre), rx = Neigung um x */
  E(j: string, p: V3, r: V3, c: number, o: Opt & { rx?: number } = {}): this {
    const a = o.rx ?? 0;
    const e = r[2] * 0.02 + 1e-4;
    const d: V3 = [0, -Math.sin(a) * e, Math.cos(a) * e];
    const seg = { ax: p[0] - d[0], ay: p[1] - d[1], az: p[2] - d[2], vx: d[0] * 2, vy: d[1] * 2, vz: d[2] * 2, l2: 4 * e * e, s: [1, 0, 0] as V3, u: [0, Math.cos(a), Math.sin(a)] as V3, rx0: r[0], rx1: r[0], ry0: r[1], ry1: r[1], j0: this.ji(j), j1: this.ji(j), f0: 0, f1: 1, rl: r[2] } as Seg;
    this.push([seg], c, o);
    return this;
  }
  private push(segs: Seg[], c: number, o: Opt) {
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], R = 0;
    for (const s of segs) {
      R = Math.max(R, s.rx0, s.rx1, s.ry0, s.ry1, (s as { rl?: number }).rl ?? 0);
      for (const p of [[s.ax, s.ay, s.az], [s.ax + s.vx, s.ay + s.vy, s.az + s.vz]]) { mn = mn.map((v, i) => Math.min(v, p[i])); mx = mx.map((v, i) => Math.max(v, p[i])); }
    }
    this.prims.push({ segs, k: o.k ?? 0.08, group: o.g ?? '', col: new THREE.Color(c), mat: o.m ?? this.haut, cx: (mn[0] + mx[0]) / 2, cy: (mn[1] + mx[1]) / 2, cz: (mn[2] + mx[2]) / 2, rad: Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / 2 + R });
  }
  haut = FELL;

  private best = { d: 0, j0: 0, j1: 0, f: 0 };
  /** Abstand zu einer Röhre; merkt sich das Gelenk am nächsten Punkt */
  private pd(p: Prim, x: number, y: number, z: number): number {
    let bd = Infinity;
    for (const s of p.segs) {
      const px = x - s.ax, py = y - s.ay, pz = z - s.az;
      let t = (px * s.vx + py * s.vy + pz * s.vz) / s.l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = px - s.vx * t, qy = py - s.vy * t, qz = pz - s.vz * t;
      const rx = s.rx0 + (s.rx1 - s.rx0) * t, ry = s.ry0 + (s.ry1 - s.ry0) * t;
      const l = Math.sqrt(s.l2);
      const a = qx * s.s[0] + qy * s.s[1] + qz * s.s[2], b = qx * s.u[0] + qy * s.u[1] + qz * s.u[2], c = (qx * s.vx + qy * s.vy + qz * s.vz) / l;
      const rl = (s as { rl?: number }).rl ?? Math.min(rx, ry);
      const k0 = Math.sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rl) ** 2);
      const k1 = Math.sqrt((a / (rx * rx)) ** 2 + (b / (ry * ry)) ** 2 + (c / (rl * rl)) ** 2);
      const d = k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rl);
      if (d < bd) {
        bd = d;
        const f = s as unknown as { f0: number; f1: number };
        this.best = { d, j0: s.j0, j1: s.j1, f: f.f0 + (f.f1 - f.f0) * t };
      }
    }
    return bd;
  }
  field(x: number, y: number, z: number, lim = Infinity): number {
    const gs = new Map<string, number>();
    for (const p of this.prims) {
      const far = Math.hypot(x - p.cx, y - p.cy, z - p.cz) - p.rad;
      const old = gs.get(p.group);
      if (far > lim && far > (old ?? Infinity) + p.k) continue;
      const d = far > 0.6 + p.rad ? far : this.pd(p, x, y, z);
      if (old === undefined) gs.set(p.group, d);
      else {
        const h = Math.max(p.k - Math.abs(old - d), 0) / p.k;
        gs.set(p.group, Math.min(old, d) - h * h * p.k * 0.25);
      }
    }
    let o = Infinity;
    for (const v of gs.values()) o = Math.min(o, v);
    return o;
  }
  /** Gelenkgewichte und Farbe an einem Punkt der Haut */
  haften(x: number, y: number, z: number, wj: number, wc: number): { j: Map<number, number>; c: THREE.Color; m: number } {
    const all: { d: number; j0: number; j1: number; f: number; p: Prim }[] = [];
    let dm = Infinity;
    for (const p of this.prims) {
      this.pd(p, x, y, z);
      all.push({ ...this.best, p });
      dm = Math.min(dm, this.best.d);
    }
    const j = new Map<number, number>();
    const c = new THREE.Color(0, 0, 0);
    let cw = 0, m = 0, md = Infinity;
    for (const a of all) {
      const w = Math.exp(-(a.d - dm) / wj);
      if (w > 0.01) {
        const f = ss(0.15, 0.85, a.f);
        j.set(a.j0, (j.get(a.j0) ?? 0) + w * (1 - f));
        j.set(a.j1, (j.get(a.j1) ?? 0) + w * f);
      }
      const q = Math.exp(-(a.d - dm) / wc);
      if (q > 0.01) { c.r += a.p.col.r * q; c.g += a.p.col.g * q; c.b += a.p.col.b * q; cw += q; }
      if (a.d < md) { md = a.d; m = a.p.mat; }
    }
    c.multiplyScalar(1 / cw);
    return { j, c, m };
  }
  private vert(p: V3, n: V3, c: THREE.Color, m: number, j: Map<number, number>) {
    const o = this.out;
    o.pos.push(...p);
    o.nor.push(...n);
    o.col.push(c.r, c.g, c.b);
    o.mat.push(m);
    const e = [...j.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = e.reduce((s, q) => s + q[1], 0) || 1;
    for (let i = 0; i < 4; i++) { o.si.push(e[i]?.[0] ?? 0); o.sw.push((e[i]?.[1] ?? 0) / sum); }
  }

  /** Haut vernetzen */
  haeuten(h: number, malen: Malen, wj: number) {
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const p of this.prims) for (const s of p.segs) for (const e of [0, 1]) {
      const q = [s.ax + s.vx * e, s.ay + s.vy * e, s.az + s.vz * e];
      const R = Math.max(s.rx0, s.rx1, s.ry0, s.ry1, (s as { rl?: number }).rl ?? 0) + 3 * h;
      q.forEach((v, i) => { mn[i] = Math.min(mn[i], v - R); mx[i] = Math.max(mx[i], v + R); });
    }
    const N = [0, 1, 2].map((i) => Math.ceil((mx[i] - mn[i]) / h) + 1);
    const [nx, ny, nz] = N;
    const F = new Float32Array(nx * ny * nz);
    const id = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
    const S = 4;
    const cN = N.map((n) => Math.ceil(n / S) + 1);
    const co = new Float32Array(cN[0] * cN[1] * cN[2]);
    for (let k = 0; k < cN[2]; k++) for (let j = 0; j < cN[1]; j++) for (let i = 0; i < cN[0]; i++) co[(k * cN[1] + j) * cN[0] + i] = this.field(mn[0] + i * S * h, mn[1] + j * S * h, mn[2] + k * S * h);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = co[(Math.round(k / S) * cN[1] + Math.round(j / S)) * cN[0] + Math.round(i / S)];
      F[id(i, j, k)] = Math.abs(c) > 6 * h ? c : this.field(mn[0] + i * h, mn[1] + j * h, mn[2] + k * h);
    }
    const CO = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
    const ED = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    const pos: number[] = [], idx: number[] = [];
    const cache = new Map<number, number>();
    const vt = new Array<number>(12);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let ci = 0;
      for (let c = 0; c < 8; c++) if (F[id(i + CO[c][0], j + CO[c][1], k + CO[c][2])] < 0) ci |= 1 << c;
      const em = edgeTable[ci];
      if (!em) continue;
      for (let e = 0; e < 12; e++) {
        if (!(em & (1 << e))) continue;
        const A = CO[ED[e][0]], B = CO[ED[e][1]];
        const ia = id(i + A[0], j + A[1], k + A[2]), ib = id(i + B[0], j + B[1], k + B[2]);
        const lo = Math.min(ia, ib), df = Math.abs(ia - ib);
        const key = lo * 3 + (df === 1 ? 0 : df === nx ? 1 : 2);
        let v = cache.get(key);
        if (v === undefined) {
          const t = F[ia] / (F[ia] - F[ib]);
          pos.push(mn[0] + (i + A[0] + (B[0] - A[0]) * t) * h, mn[1] + (j + A[1] + (B[1] - A[1]) * t) * h, mn[2] + (k + A[2] + (B[2] - A[2]) * t) * h);
          cache.set(key, (v = pos.length / 3 - 1));
        }
        vt[e] = v;
      }
      // Bourkes Tabelle dreht falsch herum für unser Vorzeichen: Reihenfolge tauschen
      for (let t = ci * 16; triTable[t] !== -1; t += 3) idx.push(vt[triTable[t]], vt[triTable[t + 2]], vt[triTable[t + 1]]);
    }
    const base = this.out.pos.length / 3;
    const e = h * 0.5;
    let agree = 0;
    for (let v = 0; v < pos.length; v += 3) {
      const x = pos[v], y = pos[v + 1], z = pos[v + 2];
      const n = new THREE.Vector3(this.field(x + e, y, z) - this.field(x - e, y, z), this.field(x, y + e, z) - this.field(x, y - e, z), this.field(x, y, z + e) - this.field(x, y, z - e)).normalize();
      const { j, c, m } = this.haften(x, y, z, wj, h * 0.35);
      const nn = n.toArray() as V3;
      malen([x, y, z], nn, c, m);
      c.multiplyScalar(this.ao([x, y, z], nn, h));
      this.vert([x, y, z], nn, c, m, j);
    }
    for (let t = 0; t < Math.min(idx.length, 3000); t += 3) {
      const P = (q: number) => new THREE.Vector3(pos[idx[q] * 3], pos[idx[q] * 3 + 1], pos[idx[q] * 3 + 2]);
      const f = P(t + 1).sub(P(t)).cross(P(t + 2).sub(P(t)));
      const q = (base + idx[t]) * 3;
      agree += Math.sign(f.x * this.out.nor[q] + f.y * this.out.nor[q + 1] + f.z * this.out.nor[q + 2]);
    }
    for (let t = 0; t < idx.length; t += 3) this.out.idx.push(base + idx[t], base + idx[t + (agree < 0 ? 2 : 1)], base + idx[t + (agree < 0 ? 1 : 2)]);
  }
  /** Umgebungsverdeckung: wie viel Körper liegt vor der Haut, dazu etwas Bodenschatten von unten */
  ao(p: V3, n: V3, h: number): number {
    let o = 0, w = 0.5;
    for (const d of [2.5 * h, 6 * h, 12 * h]) {
      const f = this.field(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d);
      o += w * Math.max(0, 1 - f / d);
      w *= 0.75;
    }
    return (1 - 0.72 * Math.min(1, o)) * (0.88 + 0.12 * ss(-0.9, 0.5, n[1]));
  }

  // -------------------------------------------------------------------------------------------------------------
  // Harte Teile

  private jw(j: string | null, p: V3): Map<number, number> {
    return j ? new Map([[this.ji(j), 1]]) : this.haften(p[0], p[1], p[2], 0.05, 0.02).j;
  }
  /** Horn, Kralle, Zahn, Stachel: spitz zulaufende Röhre durch Punkte (x, y, z, Radius); j null = Haut am Ansatz */
  horn(j: string | null, pts: Pt[], c: number, c2 = c, o: { seg?: number; ringe?: number; m?: number; flach?: number } = {}): this {
    this.hart.push(() => {
      const w = this.jw(j, [pts[0][0], pts[0][1], pts[0][2]]);
      const seg = o.seg ?? 7, m = o.m ?? GLATT;
      const curve = pts.length > 2 ? new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))) : null;
      const n = pts.length > 2 ? (pts.length - 1) * 4 : 2;
      const P = (t: number) => (curve ? curve.getPoint(t) : new THREE.Vector3(pts[0][0], pts[0][1], pts[0][2]).lerp(new THREE.Vector3(pts[1][0], pts[1][1], pts[1][2]), t));
      const R = (t: number) => { const f = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)); return pts[i][3] + (pts[i + 1][3] - pts[i][3]) * (f - i); };
      const base = this.out.pos.length / 3;
      const s = new THREE.Vector3(1, 0, 0);
      for (let i = 0; i <= n; i++) {
        const t = i / n, p = P(t), d = P(Math.min(1, t + 0.02)).sub(P(Math.max(0, t - 0.02))).normalize();
        if (i === 0 && Math.abs(d.x) > 0.8) s.set(0, 0, 1);
        s.addScaledVector(d, -s.dot(d)).normalize();
        const u = d.clone().cross(s);
        const ring = o.ringe ? 1 + 0.12 * Math.sin(t * o.ringe * Math.PI * 2) : 1;
        const r = Math.max(0.0015, R(t)) * ring;
        const col = new THREE.Color(c).lerp(new THREE.Color(c2), t).multiplyScalar((0.62 + 0.38 * ss(0, 0.25, t)) * (o.ringe ? 0.86 + 0.14 * ring : 1));
        for (let q = 0; q < seg; q++) {
          const a = (q / seg) * Math.PI * 2;
          const nn = s.clone().multiplyScalar(Math.cos(a) / (o.flach ?? 1)).addScaledVector(u, Math.sin(a)).normalize();
          const pp = p.clone().addScaledVector(s, Math.cos(a) * r * (o.flach ?? 1)).addScaledVector(u, Math.sin(a) * r);
          this.vert(pp.toArray(), nn.toArray(), col, m, w);
        }
      }
      for (let i = 0; i < n; i++) for (let q = 0; q < seg; q++) {
        const a = base + i * seg + q, b = base + i * seg + ((q + 1) % seg);
        this.out.idx.push(a, b, a + seg, b, b + seg, a + seg);
      }
    });
    return this;
  }
  /** Flaches Blatt mit Dicke: Feder, Platte, Flosse, Haarbüschel. dir = Richtung zur Spitze, n = Flächennormale */
  blatt(j: string | null, p: V3, dir: V3, n: V3, len: number, w: number, c: number, c2: number, o: { dick?: number; form?: 'feder' | 'platte' | 'strähne'; bieg?: number; m?: number; saum?: number } = {}): this {
    this.hart.push(() => {
      const jw = this.jw(j, p);
      const D = new THREE.Vector3(...dir).normalize(), Nn = new THREE.Vector3(...n);
      Nn.addScaledVector(D, -Nn.dot(D)).normalize();
      const W = D.clone().cross(Nn).normalize();
      const L = o.form === 'strähne' ? 4 : 7, th = o.dick ?? 0.012, m = o.m ?? FEDER;
      const prof = (t: number) => o.form === 'platte' ? Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * Math.pow(1 - t, 0.85) * 0.55 + 0.0)), 0.9) * Math.pow(1 - t, 0.45) : o.form === 'strähne' ? Math.pow(1 - t, 0.7) : Math.min(1, 0.35 + t * 1.9) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 3.2)));
      for (const side of [1, -1]) {
        const base = this.out.pos.length / 3;
        for (let i = 0; i <= L; i++) {
          const t = i / L, hw = w * 0.5 * Math.max(0.02, prof(t));
          const mid = new THREE.Vector3(...p).addScaledVector(D, t * len).addScaledVector(Nn, (o.bieg ?? 0) * len * t * t);
          for (const e of [-1, 0, 1]) {
            const q = mid.clone().addScaledVector(W, e * hw).addScaledVector(Nn, e === 0 ? side * th * (1 - t * 0.8) : 0);
            const nn = Nn.clone().multiplyScalar(side).addScaledVector(W, e * 0.45).normalize();
            const col = new THREE.Color(c).lerp(new THREE.Color(c2), ss(o.saum ?? 0.45, (o.saum ?? 0.45) + 0.3, t + Math.abs(e) * 0.12));
            col.multiplyScalar((0.6 + 0.4 * ss(0, 0.3, t)) * (e === 0 ? 0.9 : 1.04));
            this.vert(q.toArray(), nn.toArray(), col, m, jw);
          }
        }
        for (let i = 0; i < L; i++) for (let e = 0; e < 2; e++) {
          const a = base + i * 3 + e;
          // Richtung prüfen: W × D zeigt gegen Nn
          if (side > 0) this.out.idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
          else this.out.idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
        }
      }
    });
    return this;
  }
  /** Sucht die Haut von aussen entlang einer Richtung */
  haut_bei(p: V3, von: V3, weit = 1): V3 {
    const d = new THREE.Vector3(...von).normalize();
    for (let t = weit; t > -weit; t -= 0.004) {
      const q: V3 = [p[0] + d.x * t, p[1] + d.y * t, p[2] + d.z * t];
      if (this.field(...q) <= 0) return q;
    }
    return p;
  }
  /** Augenpaar: sitzt auf der Kopfhaut, Kugel mit Iris, Pupille (rund oder Schlitz) und dunklem Rand */
  augen2(j: string, y: number, z: number, r: number, iris: number, o: { schlitz?: boolean; glut?: number; vor?: number; hoch?: number; weiss?: boolean } = {}): this {
    this.hart.push(() => {
      for (const s of [1, -1]) {
        const dir = new THREE.Vector3(s, o.hoch ?? 0.12, o.vor ?? 0.35).normalize();
        const h = this.haut_bei([0, y, z], [s, 0, 0], 1.6);
        const c = new THREE.Vector3(...h).addScaledVector(dir, -r * 0.42);
        const jw = new Map([[this.ji(j), 1]]);
        const up = new THREE.Vector3(0, 1, 0).addScaledVector(dir, -dir.y).normalize();
        const side = up.clone().cross(dir);
        const RINGS: [number, number, boolean][] = [[0, 0x050505, true], [0.3, 0x050505, true], [0.33, iris, false], [0.62, iris, false], [0.72, 0x0c0a08, false], [0.95, o.weiss ? 0xe8e0d0 : 0x1a1410, false], [1.5, 0x120e0a, false]];
        const base = this.out.pos.length / 3, seg = 14;
        const cc = new THREE.Color();
        RINGS.forEach(([a, col, pup], ri) => {
          for (let q = 0; q < seg; q++) {
            const f = (q / seg) * Math.PI * 2;
            const sx = o.schlitz && (pup || ri === 2) ? 0.35 : 1, sy = o.schlitz && (pup || ri === 2) ? 1.6 : 1;
            const ax = Math.cos(f) * a * sx, ay = Math.sin(f) * a * sy, aa = Math.hypot(ax, ay);
            const n = dir.clone().multiplyScalar(Math.cos(aa));
            if (aa > 0) n.addScaledVector(side, (Math.sin(aa) * ax) / aa).addScaledVector(up, (Math.sin(aa) * ay) / aa);
            const p = c.clone().addScaledVector(n, r);
            cc.setHex(col);
            // Glanzlicht oben
            if (ri === 3 && ay > 0.2) cc.multiplyScalar(0.7);
            this.vert(p.toArray(), n.toArray(), cc, AUGE, jw);
          }
        });
        for (let i = 0; i < RINGS.length - 1; i++) for (let q = 0; q < seg; q++) {
          const a = base + i * seg + q, b = base + i * seg + ((q + 1) % seg);
          this.out.idx.push(a, a + seg, b, b, a + seg, b + seg);
        }
        if (o.glut) this.augen.push({ p: c.toArray(), n: dir.toArray(), r: r * 1.05, c: o.glut });
      }
    });
    return this;
  }
  /** Zehen mit Krallen: n Stück ab (x, z) nach vorn gefächert */
  zehen(j: string, x: number, y: number, z: number, n: number, breit: number, len: number, r: number, c: number, kc: number, kl = 0.5): this {
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0 : i / (n - 1) - 0.5;
      const x0 = x + f * breit * 0.6, x1 = x + f * breit * 1.25, z1 = z + len * (1 - Math.abs(f) * 0.35);
      this.T(j, [[x0, y + r * 0.7, z, r * 1.05], [(x0 + x1) / 2, r * 1.5, (z + z1) / 2, r], [x1, r * 0.95, z1, r * 0.85]], c, { k: r * 0.8, n: 3 });
      if (kl) this.horn(j, [[x1, r * 1.25, z1 + r * 0.3, r * 0.62], [x1 + f * kl * r, r * 1.2, z1 + r * (0.9 + kl), r * 0.42], [x1 + f * 2 * kl * r, r * 0.3, z1 + r * (1.2 + 2.2 * kl), 0.002]], kc, kc, { seg: 6 });
    }
    return this;
  }
  /** Zahnreihe entlang z beidseits; dn = nach unten */
  zaehne(j: string, x0: number, x1: number, y: number, y1: number, z0: number, z1: number, n: number, len: number, dn = true, c = 0xf0e8d4): this {
    for (let i = 0; i < n; i++) for (const s of [1, -1]) {
      const t = n === 1 ? 1 : i / (n - 1);
      const x = s * (x0 + (x1 - x0) * t * t), z = z0 + (z1 - z0) * t, yy = y + (y1 - y) * t;
      const l = len * (0.7 + 0.5 * hash(i, 3, 7)) * (dn ? -1 : 1);
      this.horn(j, [[x, yy - l * 0.35, z, len * 0.24], [x, yy + l, z - len * 0.1, 0.002]], c, c, { seg: 5 });
    }
    return this;
  }
}
