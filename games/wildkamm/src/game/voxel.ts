// Tiere und Spielfigur aus Blöcken: jedes Wesen besteht aus Teilen (Rumpf, Kopf, Beine, Schwanz, Flügel …),
// die an Gelenken hängen. Bewegungen (Gehen, Rennen, Fliegen, Angriff …) rechnet VoxelAnim aus, ganz ohne Knochen.
// Die Gestalten selbst stehen in voxspecs.ts; hier entstehen daraus feine Würfel (VOX) und die Animation.
import * as THREE from 'three';
import { SPECIES, type SpeciesId } from '../logic/creatures.ts';
import { tex } from './pixels.ts';
import { SPECS, bx } from './voxspecs.ts';

export type V3 = [number, number, number];
/** Verjüngung entlang einer Achse: Querschnitt am Anfang (u0, v0) und Ende (u1, v1) als Anteil, sy = Höhenversatz am Ende */
export interface Taper { a: 0 | 1 | 2; u0: number; u1: number; v0?: number; v1?: number; sy?: number }
/**
 * Muster auf einem Kasten: Bauch, Rücken, Streifen, Flecken, Schuppen, Sprenkel, Ringe.
 * f = Abstand/Grösse in m, d = Dichte, lo/hi = Höhenbereich (0 unten … 1 oben), a = Achse
 */
export interface Pat { k: 'bauch' | 'ruecken' | 'streifen' | 'flecken' | 'schuppen' | 'sprenkel' | 'ringe' | 'spitze'; c: number; f?: number; d?: number; lo?: number; hi?: number; a?: 0 | 1 | 2 }
export interface Bx { s: V3; p: V3; c: number; glow?: boolean; eye?: boolean; tp?: Taper; pt?: Pat[]; hard?: boolean }
export type Role = 'body' | 'head' | 'neck' | 'jaw' | 'tail' | 'seg' | 'leg' | 'arm' | 'wing' | 'wingtip' | 'stalk' | 'shin' | 'foot' | 'ear' | 'hand';
export interface PartSpec { n: string; at: V3; role: Role; parent?: string; front?: boolean; i?: number; b: Bx[] }
export interface Spec {
  parts: PartSpec[];
  seat?: { part: string; at: V3; w: number };
  mouth: V3;
  glowEyes?: boolean;
  biped?: boolean;
  anims: string[];
  /** Flügel in Ruhe nach hinten angelegt */
  foldBack?: boolean;
  /** Fell: Anteil der Würfel, die aus grossen Flächen herausstehen (Standard 0.12) */
  fur?: number;
}

// ---------------------------------------------------------------------------------------------------------------
// Geometrie

const UV_PER_M = 3;

function boxGeometry(boxes: Bx[], origin: V3): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  for (const b of boxes) {
    const [w, h, d] = b.s;
    const x0 = b.p[0] - w / 2 - origin[0];
    const y0 = b.p[1] - h / 2 - origin[1];
    const z0 = b.p[2] - d / 2 - origin[2];
    const x1 = x0 + w;
    const y1 = y0 + h;
    const z1 = z0 + d;
    c.setHex(b.c);
    const minD = Math.min(w, h, d);
    // Abgerundete Kanten: grössere Kästen bekommen eine Fase, kleine Details (Augen, Krallen) bleiben scharf
    void minD;
    const bv = 0; // harte Blockkanten (Momiks Wunsch), Detail kommt aus feinen Würfeln (voxelGeometry)
    const xi0 = x0 + bv, xi1 = x1 - bv, yi0 = y0 + bv, yi1 = y1 - bv, zi0 = z0 + bv, zi1 = z1 - bv;
    // Gegenschattierung: oben heller, unten dunkler (wie Licht von oben und Schatten am Bauch)
    const tone = (y: number, shade: number) => (b.glow ? 1 : shade * (0.78 + 0.24 * ((y - y0) / Math.max(0.01, h))));
    const tmp = new THREE.Vector3();
    const tmp2 = new THREE.Vector3();
    const poly = (vs: number[][], n: number[], shade: number, uL: number, vL: number) => {
      // Windung prüfen: Dreiecke müssen von aussen gegen den Uhrzeigersinn laufen
      tmp.set(vs[1][0] - vs[0][0], vs[1][1] - vs[0][1], vs[1][2] - vs[0][2]);
      tmp2.set(vs[2][0] - vs[0][0], vs[2][1] - vs[0][1], vs[2][2] - vs[0][2]);
      const flip = tmp.cross(tmp2).dot(new THREE.Vector3(n[0], n[1], n[2])) < 0;
      const order = flip ? [...vs].reverse() : vs;
      const base = pos.length / 3;
      const u = Math.max(1, Math.round(uL * UV_PER_M * 4)) / 4;
      const vv = Math.max(1, Math.round(vL * UV_PER_M * 4)) / 4;
      const uvs = [[0, 0], [u, 0], [u, vv], [0, vv]];
      order.forEach((v, k) => {
        pos.push(v[0], v[1], v[2]);
        nor.push(n[0], n[1], n[2]);
        uv.push(uvs[k][0], uvs[k][1]);
        const t = tone(v[1], shade);
        col.push(c.r * t, c.g * t, c.b * t);
      });
      if (order.length === 4) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else idx.push(base, base + 1, base + 2);
    };
    // Sechs Hauptflächen (um die Fase verkleinert)
    poly([[xi0, y1, zi1], [xi1, y1, zi1], [xi1, y1, zi0], [xi0, y1, zi0]], [0, 1, 0], 1, w, d);
    poly([[xi0, y0, zi0], [xi1, y0, zi0], [xi1, y0, zi1], [xi0, y0, zi1]], [0, -1, 0], 0.62, w, d);
    poly([[xi0, yi0, z1], [xi1, yi0, z1], [xi1, yi1, z1], [xi0, yi1, z1]], [0, 0, 1], 0.92, w, h);
    poly([[xi1, yi0, z0], [xi0, yi0, z0], [xi0, yi1, z0], [xi1, yi1, z0]], [0, 0, -1], 0.92, w, h);
    poly([[x1, yi0, zi1], [x1, yi0, zi0], [x1, yi1, zi0], [x1, yi1, zi1]], [1, 0, 0], 0.84, d, h);
    poly([[x0, yi0, zi0], [x0, yi0, zi1], [x0, yi1, zi1], [x0, yi1, zi0]], [-1, 0, 0], 0.84, d, h);
    if (bv > 0) {
      const r2 = Math.SQRT1_2;
      const r3 = 1 / Math.sqrt(3);
      // Zwölf Kantenstreifen
      for (const sy of [1, -1])
        for (const sz of [1, -1]) {
          const y = sy > 0 ? y1 : y0, yi = sy > 0 ? yi1 : yi0, z = sz > 0 ? z1 : z0, zi = sz > 0 ? zi1 : zi0;
          poly([[xi0, y, zi], [xi1, y, zi], [xi1, yi, z], [xi0, yi, z]], [0, sy * r2, sz * r2], sy > 0 ? 0.97 : 0.74, w, bv);
        }
      for (const sy of [1, -1])
        for (const sx of [1, -1]) {
          const y = sy > 0 ? y1 : y0, yi = sy > 0 ? yi1 : yi0, x = sx > 0 ? x1 : x0, xi = sx > 0 ? xi1 : xi0;
          poly([[xi, y, zi0], [xi, y, zi1], [x, yi, zi1], [x, yi, zi0]], [sx * r2, sy * r2, 0], sy > 0 ? 0.93 : 0.7, d, bv);
        }
      for (const sx of [1, -1])
        for (const sz of [1, -1]) {
          const x = sx > 0 ? x1 : x0, xi = sx > 0 ? xi1 : xi0, z = sz > 0 ? z1 : z0, zi = sz > 0 ? zi1 : zi0;
          poly([[x, yi0, zi], [x, yi1, zi], [xi, yi1, z], [xi, yi0, z]], [sx * r2, 0, sz * r2], 0.88, h, bv);
        }
      // Acht Eckdreiecke
      for (const sx of [1, -1])
        for (const sy of [1, -1])
          for (const sz of [1, -1]) {
            const x = sx > 0 ? x1 : x0, xi = sx > 0 ? xi1 : xi0, y = sy > 0 ? y1 : y0, yi = sy > 0 ? yi1 : yi0, z = sz > 0 ? z1 : z0, zi = sz > 0 ? zi1 : zi0;
            poly([[x, yi, zi], [xi, y, zi], [xi, yi, z]], [sx * r3, sy * r3, sz * r3], sy > 0 ? 0.92 : 0.7, bv, bv);
          }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Kantenlänge der feinen Würfel, aus denen Tiere und Spielfigur bestehen */
/** Kantenlänge der feinen Würfel, aus denen Tiere und Spielfigur bestehen */
export const VOX = 1 / 16;

function vhash(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const PERP: [number, number][] = [[1, 2], [0, 2], [0, 1]];

/** Farbe eines Würfels nach den Mustern seines Kastens (n = Lage im Kasten 0…1 je Achse, g = Würfelindex) */
function patColor(b: Bx, n: V3, g: V3): number {
  let c = b.c;
  if (!b.pt) return c;
  const S = VOX;
  for (const p of b.pt) {
    const lo = p.lo ?? 0, hi = p.hi ?? 1;
    const a = p.a ?? 2;
    if (p.k !== 'spitze' && (n[1] < lo || n[1] > hi)) continue;
    const f = p.f ?? 0.3;
    const cells = Math.max(1, Math.round(f / S));
    let on = false;
    switch (p.k) {
      case 'bauch':
        on = n[1] < f + (vhash(g[0], 5, g[2]) - 0.5) * 0.1;
        break;
      case 'ruecken':
        on = n[1] > 1 - f + (vhash(g[0], 9, g[2]) - 0.5) * 0.1;
        break;
      case 'streifen': {
        const wob = (vhash(g[a === 1 ? 0 : 1] >> 1, a, g[a === 0 ? 2 : 0] >> 2) - 0.5) * 0.35;
        on = ((((g[a] / cells + wob) % 1) + 1) % 1) < (p.d ?? 0.4);
        break;
      }
      case 'flecken': {
        const q = (x: number) => Math.floor(x / cells);
        const jx = vhash(g[1], g[2], 3) < 0.25 ? 1 : 0;
        on = vhash(q(g[0] + jx), q(g[1]), q(g[2]) + 77) < (p.d ?? 0.25);
        break;
      }
      case 'schuppen':
        on = ((Math.floor(g[1] / cells) + Math.floor((g[0] + g[2] + (Math.floor(g[1] / cells) % 2) * cells) / (cells * 2))) % 2) === 0 && vhash(g[0], g[1], g[2]) < 0.85;
        break;
      case 'sprenkel':
        on = vhash(g[0], g[1], g[2] + 13) < (p.d ?? 0.15);
        break;
      case 'ringe':
        on = Math.floor(g[a] / cells) % 2 === 0;
        break;
      case 'spitze':
        on = n[a] >= lo && n[a] <= hi;
        break;
    }
    if (on) c = p.c;
  }
  return c;
}

/**
 * Baut die Kästen eines Teils aus vielen kleinen Würfeln (VOX). Grosse Kästen verlieren ihre äussersten
 * Kantenwürfel (Stufenkante statt Rundung), verjüngte Kästen werden Würfel für Würfel abgestuft, Muster färben
 * einzelne Würfel. Danach entstehen nur Flächen, die nach aussen zeigen, und gleiche Nachbarflächen werden zu
 * grossen Vierecken zusammengefasst (Greedy-Meshing); das Würfelrauschen rechnet der Shader (voxNoise).
 * origin muss auf dem Würfelraster liegen.
 */
function voxelGeometry(boxes: Bx[], origin: V3, fur = 0.12): THREE.BufferGeometry {
  const S = VOX;
  let mnx = Infinity, mny = Infinity, mnz = Infinity, mxx = -Infinity, mxy = -Infinity, mxz = -Infinity;
  for (const b of boxes) {
    const hx = Math.max(b.s[0], S) / 2, hy = Math.max(b.s[1], S) / 2 + Math.abs(b.tp?.sy ?? 0) / 2, hz = Math.max(b.s[2], S) / 2;
    mnx = Math.min(mnx, b.p[0] - hx); mxx = Math.max(mxx, b.p[0] + hx);
    mny = Math.min(mny, b.p[1] - hy); mxy = Math.max(mxy, b.p[1] + hy);
    mnz = Math.min(mnz, b.p[2] - hz); mxz = Math.max(mxz, b.p[2] + hz);
  }
  const i0 = Math.floor(mnx / S) - 1, j0 = Math.floor(mny / S) - 1, k0 = Math.floor(mnz / S) - 1;
  const nx = Math.ceil(mxx / S) - i0 + 2, ny = Math.ceil(mxy / S) - j0 + 2, nz = Math.ceil(mxz / S) - k0 + 2;
  const box = new Int32Array(nx * ny * nz).fill(-1);
  const colr = new Int32Array(nx * ny * nz);
  const id = (gi: number, gj: number, gk: number) => (gk * ny + gj) * nx + gi;
  const solid = (gi: number, gj: number, gk: number) => gi >= 0 && gj >= 0 && gk >= 0 && gi < nx && gj < ny && gk < nz && box[id(gi, gj, gk)] >= 0;
  const put = (b: Bx, bi: number, i: number, j: number, k: number, n: V3) => {
    const gi = i - i0, gj = j - j0, gk = k - k0;
    if (gi < 0 || gj < 0 || gk < 0 || gi >= nx || gj >= ny || gk >= nz) return;
    const q = id(gi, gj, gk);
    box[q] = bi;
    colr[q] = patColor(b, n, [i, j, k]);
  };
  boxes.forEach((b, bi) => {
    // Dünne Teile (Augen, Streifen) mindestens einen Würfel dick, damit sie nicht verschwinden
    const h: V3 = [Math.max(b.s[0], S * 1.01) / 2, Math.max(b.s[1], S * 1.01) / 2, Math.max(b.s[2], S * 1.01) / 2];
    if (b.tp) {
      const t = b.tp;
      const [u, v] = PERP[t.a];
      const sy = t.a === 1 ? 0 : t.sy ?? 0;
      const lo = [0, 1, 2].map((ax) => Math.floor((b.p[ax] - h[ax] - (ax === 1 ? Math.abs(sy) / 2 : 0)) / S));
      const hi = [0, 1, 2].map((ax) => Math.ceil((b.p[ax] + h[ax] + (ax === 1 ? Math.abs(sy) / 2 : 0)) / S));
      const d: V3 = [0, 0, 0];
      for (let k = lo[2]; k < hi[2]; k++)
        for (let j = lo[1]; j < hi[1]; j++)
          for (let i = lo[0]; i < hi[0]; i++) {
            d[0] = (i + 0.5) * S - b.p[0];
            d[1] = (j + 0.5) * S - b.p[1];
            d[2] = (k + 0.5) * S - b.p[2];
            const f = (d[t.a] + h[t.a]) / (2 * h[t.a]);
            if (f < 0 || f > 1) continue;
            d[1] -= (f - 0.5) * sy;
            const su = t.u0 + (t.u1 - t.u0) * f;
            const sv = (t.v0 ?? t.u0) + ((t.v1 ?? t.u1) - (t.v0 ?? t.u0)) * f;
            const eu = Math.max(h[u] * su, S * 0.5), ev = Math.max(h[v] * sv, S * 0.5);
            if (Math.abs(d[u]) > eu + 1e-6 || Math.abs(d[v]) > ev + 1e-6) continue;
            const n: V3 = [0, 0, 0];
            n[t.a] = f;
            n[u] = (d[u] + eu) / (2 * eu);
            n[v] = (d[v] + ev) / (2 * ev);
            put(b, bi, i, j, k, n);
          }
      return;
    }
    const big = !b.hard && Math.min(b.s[0], b.s[1], b.s[2]) >= 0.3 && !b.eye;
    const a0 = Math.round((b.p[0] - h[0]) / S), a1 = Math.max(a0, Math.round((b.p[0] + h[0]) / S) - 1);
    const b0 = Math.round((b.p[1] - h[1]) / S), b1 = Math.max(b0, Math.round((b.p[1] + h[1]) / S) - 1);
    const c0 = Math.round((b.p[2] - h[2]) / S), c1 = Math.max(c0, Math.round((b.p[2] + h[2]) / S) - 1);
    for (let k = c0; k <= c1; k++)
      for (let j = b0; j <= b1; j++)
        for (let i = a0; i <= a1; i++) {
          if (big) {
            // Stufenkante: Würfel, die auf zwei Achsen am Rand liegen, fallen weg
            const ex = i === a0 || i === a1 ? 1 : 0, ey = j === b0 || j === b1 ? 1 : 0, ez = k === c0 || k === c1 ? 1 : 0;
            if (ex + ey + ez >= 2) continue;
          }
          put(b, bi, i, j, k, [(i - a0 + 0.5) / (a1 - a0 + 1), (j - b0 + 0.5) / (b1 - b0 + 1), (k - c0 + 0.5) / (c1 - c0 + 1)]);
        }
  });
  // Fell, Schuppen und Moos: einzelne Würfel stehen aus der Fläche grosser Kästen heraus
  const bumps: number[] = [];
  if (fur > 0)
    for (let gk = 1; gk < nz - 1; gk++)
      for (let gj = 1; gj < ny - 1; gj++)
        for (let gi = 1; gi < nx - 1; gi++) {
          const q = id(gi, gj, gk);
          const bi = box[q];
          if (bi < 0 || boxes[bi].eye || boxes[bi].glow || boxes[bi].hard) continue;
          const bs = boxes[bi].s;
          if (Math.min(bs[0], bs[2]) < 0.3) continue;
          const hh = vhash(gi + i0 + 7, gj + j0, gk + k0 + 3);
          const up = id(gi, gj + 1, gk);
          if (box[up] < 0 && hh < fur) bumps.push(up, q);
          else if (hh > 0.985 && Math.min(...bs) >= 0.3) {
            for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const o = id(gi + dx, gj, gk + dz);
              if (box[o] < 0) { bumps.push(o, q); break; }
            }
          }
        }
  for (let t = 0; t < bumps.length; t += 2) {
    box[bumps[t]] = box[bumps[t + 1]];
    colr[bumps[t]] = colr[bumps[t + 1]];
  }

  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  const yLo = mny, yHi = Math.max(mny + 0.01, mxy);
  const dims = [nx, ny, nz];
  const g0 = [i0, j0, k0];
  const AO = [1, 0.86, 0.72, 0.58];
  const cell = [0, 0, 0];
  const corner = [0, 0, 0];
  const v4 = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3, w = (d + 2) % 3;
    const W = dims[u], H = dims[w];
    const key = new Float64Array(W * H);
    const aoq = new Int8Array(W * H * 4);
    for (const dir of [1, -1]) {
      const n = [0, 0, 0];
      n[d] = dir;
      const shade = d === 1 ? (dir > 0 ? 1 : 0.62) : d === 0 ? 0.82 : 0.9;
      for (let s = 0; s < dims[d]; s++) {
        key.fill(-1);
        for (let b = 0; b < H; b++)
          for (let a = 0; a < W; a++) {
            cell[d] = s; cell[u] = a; cell[w] = b;
            const q = id(cell[0], cell[1], cell[2]);
            if (box[q] < 0) continue;
            const o = [cell[0], cell[1], cell[2]];
            o[d] += dir;
            if (solid(o[0], o[1], o[2])) continue;
            // Würfel-Verdeckung je Ecke: Nachbarn in der Schicht vor der Fläche dunkeln Kerben und Ränder ab
            let same = true;
            for (let k = 0; k < 4; k++) {
              const su = k === 1 || k === 2 ? 1 : -1, sw = k >= 2 ? 1 : -1;
              const p1 = [o[0], o[1], o[2]]; p1[u] += su;
              const p2 = [o[0], o[1], o[2]]; p2[w] += sw;
              const p3 = [o[0], o[1], o[2]]; p3[u] += su; p3[w] += sw;
              const s1 = solid(p1[0], p1[1], p1[2]) ? 1 : 0, s2 = solid(p2[0], p2[1], p2[2]) ? 1 : 0, s3 = solid(p3[0], p3[1], p3[2]) ? 1 : 0;
              const occ = s1 && s2 ? 3 : s1 + s2 + s3;
              aoq[(b * W + a) * 4 + k] = occ;
              if (k && occ !== aoq[(b * W + a) * 4]) same = false;
            }
            const glowish = boxes[box[q]].glow ? 1 : 0;
            key[b * W + a] = same ? colr[q] * 8 + aoq[(b * W + a) * 4] * 2 + glowish : -2 - q;
          }
        for (let b = 0; b < H; b++)
          for (let a = 0; a < W; ) {
            const m = key[b * W + a];
            if (m === -1) { a++; continue; }
            let wa = 1, hb = 1;
            const ao4 = [aoq[(b * W + a) * 4], aoq[(b * W + a) * 4 + 1], aoq[(b * W + a) * 4 + 2], aoq[(b * W + a) * 4 + 3]];
            if (m >= 0) {
              while (a + wa < W && key[b * W + a + wa] === m) wa++;
              outer: while (b + hb < H) {
                for (let k = 0; k < wa; k++) if (key[(b + hb) * W + a + k] !== m) break outer;
                hb++;
              }
            }
            for (let y = 0; y < hb; y++) for (let k = 0; k < wa; k++) key[(b + y) * W + a + k] = -1;
            cell[d] = s; cell[u] = a; cell[w] = b;
            const q = id(cell[0], cell[1], cell[2]);
            c.setHex(colr[q]);
            const glow = boxes[box[q]].glow;
            for (let k = 0; k < 4; k++) {
              corner[d] = s + (dir > 0 ? 1 : 0);
              corner[u] = a + (k === 1 || k === 2 ? wa : 0);
              corner[w] = b + (k >= 2 ? hb : 0);
              const vv = v4[k];
              for (let ax = 0; ax < 3; ax++) vv[ax] = (corner[ax] + g0[ax]) * S - origin[ax];
            }
            // Windung gegen den Uhrzeigersinn von aussen
            const e1 = [v4[1][0] - v4[0][0], v4[1][1] - v4[0][1], v4[1][2] - v4[0][2]];
            const e2 = [v4[3][0] - v4[0][0], v4[3][1] - v4[0][1], v4[3][2] - v4[0][2]];
            const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
            const flip = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0;
            const base = pos.length / 3;
            const aov = ao4.map((o) => AO[o]);
            for (let k = 0; k < 4; k++) {
              const vv = v4[k];
              pos.push(vv[0], vv[1], vv[2]);
              nor.push(n[0], n[1], n[2]);
              // Oben heller als am Bauch (Gegenschattierung)
              const hgt = glow ? 1 : 0.8 + 0.26 * ((vv[1] + origin[1] - yLo) / (yHi - yLo));
              const t = shade * aov[k] * hgt;
              col.push(c.r * t, c.g * t, c.b * t);
            }
            // Diagonale so legen, dass die Abdunklung nicht verzerrt
            const rot = aov[0] + aov[2] < aov[1] + aov[3];
            const tri = rot ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
            if (flip) tri.reverse();
            for (const t of tri) idx.push(base + t);
            a += wa;
          }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2).fill(0.5), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Fertige Würfelgeometrie je Tierart und Teil: alle Tiere einer Art teilen sie sich */
const voxCache = new Map<string, THREE.BufferGeometry>();

/** Würfelrauschen im Shader: jeder feine Würfel bekommt seine eigene Helligkeit, grössere Flecken etwas dunkler */
function voxNoise(m: THREE.Material, glow: boolean): void {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vVoxP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvVoxP = (position - normal * ${(VOX * 0.5).toFixed(5)}) * ${(1 / VOX).toFixed(1)};`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vVoxP;\nfloat hashV(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 vc = floor(vVoxP + 0.001);
          float r = hashV(vc);
          ${glow ? 'diffuseColor.rgb *= 0.85 + r * 0.3;' : 'float sp = hashV(floor(vc * 0.25) + 17.0) < 0.18 ? 0.88 : 1.0;\n          diffuseColor.rgb *= (0.84 + r * 0.3) * sp;'}
        }`
      );
  };
  m.customProgramCacheKey = () => (glow ? 'vox-noise-glow' : 'vox-noise');
}

let litBase: THREE.MeshStandardMaterial | null = null;
let glowMat: THREE.MeshBasicMaterial | null = null;
function materials() {
  if (!litBase) {
    litBase = new THREE.MeshStandardMaterial({ map: tex('rauschen'), vertexColors: true, roughness: 0.68, metalness: 0 });
    litBase.color.setScalar(1.35);
    voxNoise(litBase, false);
    glowMat = new THREE.MeshBasicMaterial({ map: tex('rauschen'), vertexColors: true });
    glowMat.toneMapped = false;
    glowMat.color.setScalar(1.3);
    voxNoise(glowMat, true);
  }
  return { lit: litBase, glow: glowMat! };
}

// ---------------------------------------------------------------------------------------------------------------
// Animation

/** Gemeinsame Schnittstelle der Animation (Spielfigur und Tiere) */
export interface AnimLike {
  current: string;
  loop(name: string, timeScale?: number, fade?: number): void;
  once(name: string, timeScale?: number): void;
  has(name: string): boolean;
  update(dt: number): void;
}

interface Joint { obj: THREE.Object3D; role: Role; side: number; front: boolean; i: number; rest: THREE.Vector3; name: string }

const SPEED: Record<string, number> = { stehen: 1.6, gehen: 7, rennen: 11, fliegen: 6.5, fressen: 2.2, schwimmen: 4.5, reiten: 1.5 };
const ONCE: Record<string, number> = { angriff: 0.6, bruellen: 1.3, feuer: 1.1, schlag: 0.42, sprung: 0.6 };
const N = 6; // rx, ry, rz, dx, dy, dz

export class VoxelAnim implements AnimLike {
  current = '';
  private prev = '';
  private ph = Math.random() * 10;
  private prevPh = 0;
  private ts = 1;
  private fade = 0;
  private fadeLen = 0.25;
  private shot = '';
  private shotT = 0;
  private shotTs = 1;
  private a: Float32Array;
  private b: Float32Array;
  private o: Float32Array;

  constructor(private joints: Joint[], private names: Set<string>, private spec: Spec) {
    this.a = new Float32Array(joints.length * N);
    this.b = new Float32Array(joints.length * N);
    this.o = new Float32Array(joints.length * N);
  }

  has(name: string): boolean {
    return this.names.has(name);
  }

  loop(name: string, timeScale = 1, fade = 0.25): void {
    if (!this.names.has(name)) name = 'stehen';
    this.ts = timeScale;
    if (name === this.current) return;
    this.prev = this.current;
    this.prevPh = this.ph;
    this.current = name;
    this.fade = fade;
    this.fadeLen = fade;
  }

  once(name: string, timeScale = 1): void {
    if (!this.names.has(name)) return;
    this.shot = name;
    this.shotT = 0;
    this.shotTs = timeScale;
  }

  update(dt: number): void {
    const sp = SPEED[this.current] ?? 2;
    this.ph += dt * sp * this.ts;
    this.pose(this.current || 'stehen', this.ph, this.a);
    if (this.fade > 0 && this.prev) {
      this.fade = Math.max(0, this.fade - dt);
      this.prevPh += dt * (SPEED[this.prev] ?? 2) * this.ts;
      this.pose(this.prev, this.prevPh, this.b);
      const k = this.fade / this.fadeLen;
      for (let i = 0; i < this.a.length; i++) this.a[i] = this.a[i] * (1 - k) + this.b[i] * k;
    }
    if (this.shot) {
      const dur = ONCE[this.shot] ?? 0.6;
      this.shotT += (dt * this.shotTs) / dur;
      if (this.shotT >= 1) this.shot = '';
      else {
        this.o.fill(0);
        this.oncePose(this.shot, this.shotT, this.o);
        const w = Math.min(1, this.shotT / 0.08, (1 - this.shotT) / 0.15);
        for (let i = 0; i < this.a.length; i++) this.a[i] += this.o[i] * w;
      }
    }
    this.joints.forEach((j, k) => {
      const v = this.a.subarray(k * N, k * N + N);
      j.obj.rotation.set(v[0], v[1], v[2]);
      j.obj.position.set(j.rest.x + v[3], j.rest.y + v[4], j.rest.z + v[5]);
    });
  }

  private pose(name: string, ph: number, out: Float32Array): void {
    out.fill(0);
    const biped = this.spec.biped;
    const fold = this.spec.foldBack;
    const walk = name === 'gehen' ? 1 : name === 'rennen' ? 1.7 : 0;
    this.joints.forEach((j, k) => {
      const o = k * N;
      const s = j.side;
      const legPh = (s >= 0 ? 0 : Math.PI) + (biped || j.front ? 0 : Math.PI);
      switch (j.role) {
        case 'body':
          if (walk) {
            out[o + 4] = Math.abs(Math.sin(ph)) * 0.035 * walk;
            if (walk > 1) out[o] = 0.04;
          } else out[o + 4] = Math.sin(ph * 0.8) * 0.012;
          break;
        case 'leg':
          if (name === 'reiten') {
            out[o] = -1.45;
            out[o + 2] = s * 0.35;
          } else if (name === 'fliegen') out[o] = 0.9;
          else if (name === 'schwimmen') out[o] = Math.sin(ph * 2 + legPh) * 0.35;
          else if (walk) out[o] = Math.sin(ph + legPh) * 0.5 * walk;
          break;
        case 'arm':
          if (name === 'reiten') out[o] = -0.55;
          else if (name === 'schwimmen') out[o] = -((ph + (s > 0 ? 0 : Math.PI)) % (Math.PI * 2));
          else if (walk) out[o] = -Math.sin(ph + legPh) * 0.45 * walk;
          else out[o] = Math.sin(ph * 0.8) * 0.04;
          break;
        case 'head':
        case 'neck':
          if (name === 'fressen') out[o] = 0.85 + Math.sin(ph) * 0.06;
          else if (walk) out[o] = Math.sin(ph * 2) * 0.05;
          else out[o] = Math.sin(ph * 0.6) * 0.06;
          if (name === 'stehen') out[o + 1] = Math.sin(ph * 0.31) * 0.12;
          break;
        case 'jaw':
          if (name === 'fressen') out[o] = Math.max(0, Math.sin(ph * 3)) * 0.25;
          break;
        case 'tail':
          out[o + 1] = Math.sin(ph * (walk ? 1 : 0.7) - j.i * 0.7) * (walk ? 0.2 : 0.12);
          if (name === 'fliegen') out[o] = Math.sin(ph - j.i) * 0.08;
          break;
        case 'seg':
          if (name === 'fliegen') {
            out[o] = Math.sin(ph - j.i * 0.8) * 0.12;
            out[o + 1] = Math.sin(ph * 0.5 - j.i * 0.7) * 0.08;
          } else out[o + 1] = Math.sin(ph * (walk ? 1 : 0.6) - j.i * 0.9) * (walk ? 0.32 : 0.1);
          break;
        case 'stalk':
          out[o] = Math.sin(ph * 1.3 + s) * 0.18;
          out[o + 2] = s * (0.1 + Math.sin(ph * 0.9) * 0.08);
          break;
        case 'wing':
          if (name === 'fliegen') out[o + 2] = s * (Math.sin(ph) * 0.7 + 0.1);
          else if (fold) {
            out[o + 1] = s * 1.3;
            out[o + 2] = s * -0.2;
          } else out[o + 2] = walk > 1 ? s * Math.abs(Math.sin(ph * 2)) * 0.5 : 0;
          break;
        case 'wingtip':
          if (name === 'fliegen') out[o + 2] = s * Math.sin(ph - 0.7) * 0.4;
          else if (fold) {
            out[o + 1] = s * 2.9;
            out[o + 2] = s * 0.12;
          }
          break;
      }
    });
  }

  private oncePose(name: string, t: number, out: Float32Array): void {
    const e = Math.sin(Math.PI * t);
    this.joints.forEach((j, k) => {
      const o = k * N;
      const s = j.side;
      switch (name) {
        case 'angriff':
          if (j.role === 'head' || j.role === 'neck') out[o] = Math.sin(Math.PI * 2 * t) * 0.3;
          if (j.role === 'jaw') out[o] = 0.7 * e;
          if (j.role === 'body') out[o + 5] = 0.12 * e;
          if (j.role === 'wing') out[o + 2] = s * 0.8 * e;
          if (j.role === 'seg') out[o + 1] = Math.sin(Math.PI * 2 * t - j.i) * 0.3;
          break;
        case 'bruellen':
        case 'feuer':
          if (j.role === 'head' || j.role === 'neck') out[o] = -0.4 * e;
          if (j.role === 'jaw') out[o] = 0.8 * e;
          if (j.role === 'wing') out[o + 2] = s * 0.6 * e;
          break;
        case 'schlag':
          if (j.role === 'arm' && s < 0) out[o] = t < 0.35 ? -2.6 * (t / 0.35) : -2.6 + 3.0 * ((t - 0.35) / 0.65);
          if (j.role === 'body') out[o + 1] = -0.25 * e;
          break;
        case 'sprung':
          if (j.role === 'leg') out[o] = (s > 0 ? -0.6 : 0.4) * e;
          if (j.role === 'arm') out[o] = -0.9 * e;
          break;
      }
    });
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Aufbau

export interface VoxelModel {
  root: THREE.Group;
  body: THREE.Mesh;
  eyes?: THREE.Mesh;
  mane?: THREE.Mesh;
  saddle?: THREE.Mesh;
  seat: number;
  seatObj?: THREE.Object3D;
  mouth: THREE.Vector3;
  anim: VoxelAnim;
  parts: Map<string, THREE.Object3D>;
}

function saddleMesh(w: number, leather: number, mat: THREE.Material): THREE.Mesh {
  const d = 0.75 * Math.max(1, w * 0.8);
  const t = 0.12 * Math.max(1, w);
  const g = boxGeometry([bx(w, t, d, 0, t / 2, 0, leather), bx(w * 0.55, t * 1.8, 0.12, 0, t * 1.2, -d / 2 + 0.06, 0x5b4129), bx(w + 0.06, 0.06, 0.12, 0, -0.04, 0, 0x3a2a1a), bx(w * 0.4, 0.06, d * 0.6, 0, t + 0.03, 0, 0x2c8a8a)], [0, 0, 0]);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}

/** Baut ein Tier oder die Spielfigur aus Blöcken (unskaliert) */
export function buildVoxel(id: SpeciesId | 'spieler'): VoxelModel {
  const spec = SPECS[id]();
  const { lit: base, glow } = materials();
  // Eigenes Material pro Tier, damit Zähm- und Brandschimmer nur dieses Tier färben
  const lit = base.clone();
  lit.onBeforeCompile = base.onBeforeCompile;
  lit.customProgramCacheKey = base.customProgramCacheKey;
  const root = new THREE.Group();
  const parts = new Map<string, THREE.Object3D>();
  const pivots = new Map<string, V3>();
  const joints: Joint[] = [];
  let body: THREE.Mesh | undefined;
  let eyes: THREE.Mesh | undefined;
  let mane: THREE.Mesh | undefined;
  for (const p of spec.parts) {
    const obj = new THREE.Object3D();
    obj.name = p.n;
    const parentAt = p.parent ? pivots.get(p.parent)! : ([0, 0, 0] as V3);
    obj.position.set(p.at[0] - parentAt[0], p.at[1] - parentAt[1], p.at[2] - parentAt[2]);
    (p.parent ? parts.get(p.parent)! : root).add(obj);
    parts.set(p.n, obj);
    pivots.set(p.n, p.at);
    const solid = p.b.filter((b) => !b.glow && !(b.eye && spec.glowEyes));
    const glowing = p.b.filter((b) => b.glow);
    const eyeBoxes = p.b.filter((b) => b.eye && spec.glowEyes);
    const key = `${id}:${p.n}`;
    // Ursprung auf das Würfelraster legen, damit das Rauschen im Shader genau auf den Würfeln sitzt
    const snap = p.at.map((x) => Math.round(x / VOX) * VOX) as V3;
    let geo = voxCache.get(key);
    if (!geo) {
      geo = solid.length ? voxelGeometry(solid, snap, spec.fur) : boxGeometry([bx(0.01, 0.01, 0.01, p.at[0], p.at[1], p.at[2], 0)], snap);
      voxCache.set(key, geo);
    }
    const mesh = new THREE.Mesh(geo, lit);
    mesh.position.set(snap[0] - p.at[0], snap[1] - p.at[1], snap[2] - p.at[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    obj.add(mesh);
    if (p.role === 'body' && !body) body = mesh;
    if (glowing.length) {
      let gg = voxCache.get(key + ':glow');
      if (!gg) voxCache.set(key + ':glow', (gg = voxelGeometry(glowing, snap, 0)));
      const gm = new THREE.Mesh(gg, glow);
      gm.position.copy(mesh.position);
      obj.add(gm);
      if (!mane || p.role === 'head') mane = gm;
    }
    if (eyeBoxes.length) {
      eyes = new THREE.Mesh(boxGeometry(eyeBoxes, p.at), glow);
      obj.add(eyes);
    }
    joints.push({ obj, role: p.role, side: Math.sign(Math.round(p.at[0] * 100)), front: !!p.front, i: p.i ?? 0, rest: obj.position.clone(), name: p.n });
  }
  let seatObj: THREE.Object3D | undefined;
  let saddle: THREE.Mesh | undefined;
  if (spec.seat) {
    const holder = parts.get(spec.seat.part)!;
    const at = pivots.get(spec.seat.part)!;
    seatObj = new THREE.Object3D();
    seatObj.position.set(spec.seat.at[0] - at[0], spec.seat.at[1] - at[1], spec.seat.at[2] - at[2]);
    holder.add(seatObj);
    if (id !== 'spieler' && SPECIES[id].saddle) {
      saddle = saddleMesh(spec.seat.w, id === 'glutmaehne' ? 0x4a2a1a : 0x7a5838, lit);
      saddle.visible = false;
      seatObj.add(saddle);
    }
  }
  const anim = new VoxelAnim(joints, new Set(spec.anims), spec);
  anim.loop('stehen', 1, 0);
  anim.update(0);
  return { root, body: body!, eyes, mane, saddle, seat: spec.seat?.at[1] ?? 1.4, seatObj, mouth: new THREE.Vector3(...spec.mouth), anim, parts };
}
