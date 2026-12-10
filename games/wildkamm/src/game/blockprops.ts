// Bäume, Felsen, Pflanzen und Tempelteile aus Blöcken. Ein VoxBuilder sammelt Kästen mit Pixeltexturen und
// liefert eine Geometrie mit Gruppen je Material (passt für InstancedMesh).
import * as THREE from 'three';
import { blockMat, spriteMat } from './pixels.ts';
import { rng } from '../logic/rng.ts';

/** Gemeinsame Windzeit für wiegende Blätter (setzt die Welt jedes Bild) */
export const windTime = { value: 0 };
const LEAVES = new Set(['laub', 'laub2', 'nadel', 'palmblatt', 'bluete']);

type Faces = string | { top: string; side: string; bottom?: string };

export class VoxBuilder {
  private mats: string[] = [];
  private buckets: { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] }[] = [];

  private bucket(name: string) {
    let i = this.mats.indexOf(name);
    if (i < 0) {
      i = this.mats.length;
      this.mats.push(name);
      this.buckets.push({ pos: [], nor: [], uv: [], col: [], idx: [] });
    }
    return this.buckets[i];
  }

  /** Viereck aus vier Ecken (gegen den Uhrzeigersinn von aussen), Normale und Kantenlängen für die Kachelung */
  quad(mat: string, v: number[][], n: number[], uLen: number, vLen: number, shade = 1): void {
    const b = this.bucket(mat);
    const base = b.pos.length / 3;
    const uv = [[0, 0], [uLen, 0], [uLen, vLen], [0, vLen]];
    for (let k = 0; k < 4; k++) {
      b.pos.push(v[k][0], v[k][1], v[k][2]);
      b.nor.push(n[0], n[1], n[2]);
      b.uv.push(uv[k][0], uv[k][1]);
      b.col.push(shade, shade, shade);
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** Kasten von (x0,y0,z0) bis (x1,y1,z1); Texturen kacheln einmal pro Meter (oder `k` mal) */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, f: Faces, k = 1): this {
    const top = typeof f === 'string' ? f : f.top;
    const side = typeof f === 'string' ? f : f.side;
    const bottom = typeof f === 'string' ? f : f.bottom ?? f.top;
    const L = (x1 - x0) * k;
    const H = (y1 - y0) * k;
    const W = (z1 - z0) * k;
    this.quad(top, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], L, W, 1);
    this.quad(bottom, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], L, W, 0.6);
    this.quad(side, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], L, H, 0.9);
    this.quad(side, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], L, H, 0.9);
    this.quad(side, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], W, H, 0.82);
    this.quad(side, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], W, H, 0.82);
    return this;
  }

  /** Kasten mit Mitte und halben Massen */
  centered(x: number, y: number, z: number, hx: number, hy: number, hz: number, f: Faces): this {
    return this.box(x - hx, y - hy, z - hz, x + hx, y + hy, z + hz, f);
  }

  /** Über Kreuz gestellte Flächen für Pflanzen (Sprite-Material) */
  cross(sprite: string, w: number, h: number, x = 0, z = 0): this {
    const name = 'sprite:' + sprite;
    const d = w / 2 / Math.SQRT2;
    for (const [ax, az] of [[1, 1], [1, -1]]) {
      const p0 = [x - ax * d, 0, z - az * d];
      const p1 = [x + ax * d, 0, z + az * d];
      const n = [-az / Math.SQRT2, 0, ax / Math.SQRT2];
      this.quad(name, [p0, p1, [p1[0], h, p1[2]], [p0[0], h, p0[2]]], n, 1, 1, 1);
    }
    return this;
  }

  build(): { geometry: THREE.BufferGeometry; materials: THREE.Material[] } {
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const g = new THREE.BufferGeometry();
    this.buckets.forEach((b, i) => {
      const base = pos.length / 3;
      const start = idx.length;
      for (const x of b.pos) pos.push(x);
      for (const x of b.nor) nor.push(x);
      for (const x of b.uv) uv.push(x);
      for (const x of b.col) col.push(x);
      for (const v of b.idx) idx.push(v + base);
      g.addGroup(start, b.idx.length, i);
    });
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return { geometry: g, materials: this.mats.map(matFor) };
  }
}

const shaded = new Map<string, THREE.Material>();
/** Blockmaterial mit Flächenschattierung (Vertexfarben) */
export function matFor(name: string): THREE.Material {
  const hit = shaded.get(name);
  if (hit) return hit;
  const base = name.startsWith('sprite:') ? spriteMat(name.slice(7)) : blockMat(name);
  const m = base.clone();
  m.vertexColors = true;
  if (!name.startsWith('sprite:')) macroTint(m, LEAVES.has(name));
  if (LEAVES.has(name)) {
    (m as THREE.MeshLambertMaterial).alphaTest = 0.5;
    m.side = THREE.DoubleSide;
  }
  shaded.set(name, m);
  return m;
}

/**
 * Jeder Block bekommt eine leicht eigene Helligkeit und grosse Flächen eine sanfte Farbwelle,
 * damit sich die Kacheln nicht sichtbar wiederholen.
 */
function macroTint(m: THREE.Material, wind = false): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = windTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCell;\nuniform float uWind;')
      .replace(
        '#include <project_vertex>',
        `${wind ? `{
          vec3 bp = vec3(0.0);
          #ifdef USE_INSTANCING
            bp = instanceMatrix[3].xyz;
          #endif
          float k = smoothstep(1.5, 9.0, transformed.y);
          transformed.x += sin(uWind * 1.3 + bp.x * 0.21 + bp.z * 0.17 + transformed.y * 0.3) * 0.08 * k;
          transformed.z += cos(uWind * 1.05 + bp.z * 0.19 + transformed.x * 0.2) * 0.06 * k;
        }` : ''}
        #include <project_vertex>
        vec4 wpM = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpM = instanceMatrix * wpM;
        #endif
        wpM = modelMatrix * wpM;
        vec3 wnM = normalize(mat3(modelMatrix) * objectNormal);
        vCell = wpM.xyz - wnM * 0.5;`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCell;\nfloat hashM(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 cM = floor(vCell);
        float jit = hashM(cM) * 0.09 - 0.045;
        float wave = sin(vCell.x * 0.045 + sin(vCell.z * 0.031) * 2.0) * 0.5 + sin(vCell.z * 0.052 + 1.7) * 0.5;
        diffuseColor.rgb *= 1.0 + jit + wave * 0.05;
        diffuseColor.g *= 1.0 + wave * 0.025;`
      );
  };
  m.customProgramCacheKey = () => (wind ? 'macro-tint-wind' : 'macro-tint');
}

const LOG = { top: 'holz_oben', side: 'rinde' };

/** Kreuzförmige Blätterlage (Ecken ausgespart) */
function layer(v: VoxBuilder, y: number, size: number, mat: string, h = 1, ox = 0, oz = 0): void {
  const s = size / 2;
  if (size <= 1) {
    v.box(ox - 0.5, y, oz - 0.5, ox + 0.5, y + h, oz + 0.5, mat);
    return;
  }
  v.box(ox - s, y, oz - s + 1, ox + s, y + h, oz + s - 1, mat);
  v.box(ox - s + 1, y, oz - s, ox + s - 1, y + h, oz - s + 1, mat);
  v.box(ox - s + 1, y, oz + s - 1, ox + s - 1, y + h, oz + s, mat);
}


/** Rundliche Blätterwolke aus Blöcken: Kugel mit ausgefransten Rändern */
function blob(v: VoxBuilder, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, mat: string, r: () => number): void {
  for (let y = Math.floor(-ry); y <= Math.ceil(ry); y++)
    for (let x = Math.floor(-rx); x <= Math.ceil(rx); x++) {
      // Säulen zusammenfassen: pro (x,y) eine Reihe in z
      let z0: number | null = null;
      const flush = (z1: number) => {
        if (z0 === null) return;
        v.box(cx + x - 0.5, cy + y, cz + z0 - 0.5, cx + x + 0.5, cy + y + 1, cz + z1 - 0.5, mat);
        z0 = null;
      };
      for (let z = Math.floor(-rz); z <= Math.ceil(rz) + 1; z++) {
        const d = (x / (rx + 0.5)) ** 2 + (y / (ry + 0.5)) ** 2 + (z / (rz + 0.5)) ** 2;
        const inside = z <= Math.ceil(rz) && d < 1 - (d > 0.6 ? r() * 0.35 : 0);
        if (inside && z0 === null) z0 = z;
        if (!inside) flush(z);
      }
    }
}

/** Ast aus Blöcken von a nach b (Schritte zu 1 m) */
function branch(v: VoxBuilder, ax: number, ay: number, az: number, bx: number, by: number, bz: number, t = 0.5): void {
  const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay, bz - az)));
  for (let i = 0; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n;
    const y = ay + ((by - ay) * i) / n;
    const z = az + ((bz - az) * i) / n;
    v.box(x - t, y - t, z - t, x + t, y + t, z + t, LOG);
  }
}

/** Baumarten mit Varianten (Name z. B. 'kapok:2') */
function tree(v: VoxBuilder, kind: string, variant: number): void {
  const r = rng(0x7ee + variant * 977 + kind.length * 31);
  switch (kind) {
    case 'baum': {
      // Kapokbaum: hoher Stamm mit Brettwurzeln, zwei, drei Äste mit flachen, weiten Kronen
      const H = 8 + Math.floor(r() * 4);
      v.box(-0.5, 0, -0.5, 0.5, H, 0.5, LOG);
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) v.box(x - 0.5, 0, z - 0.5, x + 0.5, 1 + Math.floor(r() * 2), z + 0.5, LOG);
      const arms = 2 + Math.floor(r() * 2);
      for (let a = 0; a < arms; a++) {
        const ang = (a / arms) * Math.PI * 2 + r();
        const len = 2.5 + r() * 2;
        const y0 = H - 3 + Math.floor(r() * 2);
        const bx = Math.round(Math.cos(ang) * len);
        const bz = Math.round(Math.sin(ang) * len);
        branch(v, 0, y0, 0, bx, y0 + 2, bz);
        blob(v, bx, y0 + 2.5, bz, 2.5 + r(), 1, 2.5 + r(), 'laub', r);
      }
      blob(v, 0, H + 0.5, 0, 3.5, 1.2, 3.5, 'laub', r);
      // Lianen
      for (let k = 0; k < 3; k++) {
        const x = Math.round((r() * 2 - 1) * 3);
        const z = Math.round((r() * 2 - 1) * 3);
        const len = 2 + Math.floor(r() * 3);
        v.box(x - 0.08, H - len, z - 0.08, x + 0.08, H, z + 0.08, 'laub');
      }
      break;
    }
    case 'baum2': {
      // Runder Laubbaum mit Früchten
      const H = 4 + Math.floor(r() * 2);
      v.box(-0.5, 0, -0.5, 0.5, H, 0.5, LOG);
      branch(v, 0, H - 1, 0, 1, H, 1, 0.3);
      blob(v, 0, H + 0.5, 0, 2.5 + r(), 2, 2.5 + r(), 'laub2', r);
      break;
    }
    case 'tanne': {
      const H = 9 + Math.floor(r() * 5);
      v.box(-0.5, 0, -0.5, 0.5, H, 0.5, LOG);
      let y = 2;
      let s = Math.floor(H / 3) * 2 + 1;
      while (y < H + 1) {
        layer(v, y, Math.max(1, s), 'nadel');
        layer(v, y + 1, Math.max(1, s - 2), 'nadel');
        y += 2;
        s -= 2;
        if (s < 3) s = 3;
        if (y >= H - 1) s = 1;
      }
      v.box(-0.5, H + 1, -0.5, 0.5, H + 2, 0.5, 'nadel');
      break;
    }
    case 'palme': {
      // Gebogener Stamm, hängende Wedel, Kokosnüsse
      const H = 7 + Math.floor(r() * 4);
      const lean = r() * Math.PI * 2;
      let x = 0;
      let z = 0;
      for (let y = 0; y < H; y++) {
        const k = (y / H) ** 2 * 2.5;
        x = Math.cos(lean) * k;
        z = Math.sin(lean) * k;
        v.box(x - 0.35, y, z - 0.35, x + 0.35, y + 1, z + 0.35, { top: 'holz_oben', side: 'palmstamm' });
      }
      const tx = x;
      const tz = z;
      v.box(tx - 0.6, H, tz - 0.6, tx + 0.6, H + 0.6, tz + 0.6, 'palmblatt');
      for (let f = 0; f < 7; f++) {
        const a = (f / 7) * Math.PI * 2 + r() * 0.3;
        const len = 3 + Math.floor(r() * 2);
        for (let i = 1; i <= len; i++) {
          const px = tx + Math.cos(a) * i;
          const pz = tz + Math.sin(a) * i;
          const py = H + 0.6 - (i * i) / (len * 1.2);
          v.box(px - 0.5, py - 0.2, pz - 0.5, px + 0.5, py + 0.2, pz + 0.5, 'palmblatt');
        }
      }
      for (let c = 0; c < 3; c++) {
        const a = c * 2.1;
        v.centered(tx + Math.cos(a) * 0.55, H - 0.25, tz + Math.sin(a) * 0.55, 0.22, 0.22, 0.22, 'rinde');
      }
      break;
    }
    case 'riese': {
      // Seltener Urwaldriese: dicker Stamm, Brettwurzeln, mehrstöckige Krone, Blüten
      const H = 16 + Math.floor(r() * 5);
      v.box(-1, 0, -1, 1, H, 1, LOG);
      for (const [x, z, h] of [[2, 0, 4], [-2, 0, 3], [0, 2, 3], [0, -2, 4], [2, 2, 2], [-2, -2, 2]]) v.box(x - 0.5, 0, z - 0.5, x + 0.5, h, z + 0.5, LOG);
      for (let a = 0; a < 4; a++) {
        const ang = (a / 4) * Math.PI * 2 + r() * 0.5;
        const y0 = H - 6 + a * 2;
        const bx = Math.round(Math.cos(ang) * 5);
        const bz = Math.round(Math.sin(ang) * 5);
        branch(v, 0, y0, 0, bx, y0 + 3, bz, 0.5);
        blob(v, bx, y0 + 3.5, bz, 3, 1.4, 3, 'laub', r);
      }
      blob(v, 0, H + 1, 0, 4.5, 2, 4.5, 'laub', r);
      for (let k = 0; k < 14; k++) {
        const a = r() * Math.PI * 2;
        const d = 1 + r() * 4;
        v.centered(Math.round(Math.cos(a) * d), H + 2.6 + Math.floor(r() * 1.5), Math.round(Math.sin(a) * d), 0.5, 0.5, 0.5, 'bluete');
      }
      for (let k = 0; k < 6; k++) {
        const x = Math.round((r() * 2 - 1) * 5);
        const z = Math.round((r() * 2 - 1) * 5);
        const len = 3 + Math.floor(r() * 5);
        v.box(x - 0.08, H - 4 - len, z - 0.08, x + 0.08, H - 3, z + 0.08, 'laub');
      }
      break;
    }
  }
}

/** Anzahl Varianten je Baumart */
export const TREE_VARIANTS: Record<string, number> = { baum: 4, baum2: 3, tanne: 3, palme: 3, riese: 2 };

const propCache = new Map<string, { geometry: THREE.BufferGeometry; materials: THREE.Material[] }>();

/** Block-Modelle der Rohstoffe und Pflanzen; Ursprung = Mitte der Bodenzelle */
export function blockProp(kind: string): { geometry: THREE.BufferGeometry; materials: THREE.Material[] } {
  const hit = propCache.get(kind);
  if (hit) return hit;
  const v = new VoxBuilder();
  const [base, vn] = kind.split(':');
  if (base in TREE_VARIANTS) {
    tree(v, base, Number(vn ?? 0));
    const out = v.build();
    propCache.set(kind, out);
    return out;
  }
  switch (kind) {
    case 'stein':
      v.box(-1, 0, -1, 1, 1, 1, 'stein');
      v.box(-0.5, 1, -1, 0.5, 2, 0, 'stein');
      v.box(1, 0, -0.5, 1.5, 0.5, 0.5, 'stein');
      break;
    case 'erz':
      v.box(-1, 0, -1, 0, 1, 1, 'erz');
      v.box(0, 0, -1, 1, 1, 1, 'stein');
      v.box(-1, 1, -1, 0, 2, 0, 'stein');
      v.box(0, 1, 0, 1, 2, 1, 'erz');
      break;
    case 'busch':
      v.box(-0.45, 0, -0.45, 0.45, 0.9, 0.45, 'beeren');
      break;
    case 'faser':
      v.cross('p_faser', 1, 1);
      break;
    case 'gras':
      v.cross('p_gras', 1, 1);
      break;
    case 'blumen':
      v.cross('p_blumen', 1, 1);
      break;
    case 'farn':
      v.cross('p_farn', 1.3, 1.2);
      break;
    case 'blattpflanze':
      v.cross('p_blatt', 1.5, 1.4);
      break;
    case 'mais':
      v.cross('p_mais', 1, 2);
      v.cross('p_mais', 1, 2, 0.3, 0.3);
      break;
    default:
      v.box(-0.5, 0, -0.5, 0.5, 1, 0.5, 'stein');
  }
  const out = v.build();
  propCache.set(kind, out);
  return out;
}

/** Kollisionsradius der Rohstoffe (Stamm, Fels); Büsche und Fasern lassen sich durchqueren */
export const PROP_RADIUS: Record<string, number> = { baum: 0.55, baum2: 0.55, tanne: 0.55, palme: 0.45, riese: 1.2, stein: 1.1, erz: 1.1 };

const structCache = new Map<string, { geometry: THREE.BufferGeometry; materials: THREE.Material[] }>();

/** Bauteile und Geräte aus Blöcken (gleiche Masse und Ursprung wie die Kollision in building.ts) */
export function blockStructure(kind: string): { geometry: THREE.BufferGeometry; materials: THREE.Material[] } {
  const hit = structCache.get(kind);
  if (hit) return hit;
  const v = new VoxBuilder();
  const PL = { top: 'planke', side: 'planke' };
  switch (kind) {
    case 'fundament':
      v.box(-2, -0.25, -2, 2, 0.25, 2, { top: 'planke', side: 'inka', bottom: 'inka' });
      break;
    case 'wand':
      v.box(-2, -1.6, -0.15, 2, 1.6, 0.15, PL);
      for (const y of [-1.2, 1.0]) v.box(-2, y, -0.2, 2, y + 0.2, 0.2, LOG);
      break;
    case 'tuerrahmen':
      v.box(-2, -1.6, -0.15, -0.7, 1.6, 0.15, PL);
      v.box(0.7, -1.6, -0.15, 2, 1.6, 0.15, PL);
      v.box(-0.7, 0.7, -0.15, 0.7, 1.6, 0.15, PL);
      v.box(-0.8, 0.6, -0.2, 0.8, 0.75, 0.2, LOG);
      break;
    case 'decke':
      v.box(-2, -0.1, -2, 2, 0.1, 2, PL);
      break;
    case 'zaun':
      for (let i = 0; i < 7; i++) {
        const x = -2 + 0.3 + i * 0.57;
        v.box(x - 0.14, -1.2, -0.14, x + 0.14, 0.9 + (i % 2) * 0.2, 0.14, LOG);
      }
      v.box(-2, 0.2, -0.08, 2, 0.35, 0.08, LOG);
      break;
    case 'lagerfeuer':
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        v.centered(Math.cos(a) * 0.65, 0.12, Math.sin(a) * 0.65, 0.14, 0.12, 0.14, 'stein');
      }
      v.box(-0.5, 0.05, -0.1, 0.5, 0.25, 0.1, LOG);
      v.box(-0.1, 0.25, -0.5, 0.1, 0.45, 0.5, LOG);
      break;
    case 'werkbank':
      v.box(-0.9, 0.84, -0.45, 0.9, 0.98, 0.45, PL);
      for (const [x, z] of [[0.8, 0.35], [-0.8, 0.35], [0.8, -0.35], [-0.8, -0.35]]) v.centered(x, 0.42, z, 0.06, 0.42, 0.06, LOG);
      v.box(0.3, 0.98, -0.1, 0.7, 1.18, 0.1, 'stein');
      v.box(-0.5, 0.98, 0.05, -0.1, 1.02, 0.15, 'rinde');
      break;
    case 'schmelzofen':
      v.box(-0.7, 0, -0.7, 0.7, 1.3, 0.7, 'stein');
      v.box(-0.3, 1.3, -0.3, 0.3, 2.3, 0.3, 'stein');
      v.box(-0.3, 0.25, 0.7, 0.3, 0.75, 0.72, 'erz');
      break;
    case 'truhe':
      v.box(-0.55, 0, -0.35, 0.55, 0.6, 0.35, PL);
      v.box(-0.57, 0.6, -0.37, 0.57, 0.75, 0.37, LOG);
      v.box(-0.08, 0.45, 0.35, 0.08, 0.62, 0.39, 'erz');
      break;
    case 'schlafmatte':
      v.box(-0.5, 0, -1.05, 0.5, 0.12, 1.05, { top: 'feld', side: 'erde' });
      v.box(-0.4, 0.12, -0.95, 0.4, 0.26, -0.55, 'sand');
      break;
    default:
      v.box(-0.5, 0, -0.5, 0.5, 1, 0.5, PL);
  }
  const out = v.build();
  structCache.set(kind, out);
  return out;
}

/** Werkzeug in der Hand: Stiel aus Holz, Kopf aus Stein oder Kupfer, alles als kleine Blöcke */
export function blockTool(kind: 'axt' | 'hacke' | 'waffe' | 'knueppel' | 'blasrohr', metal: boolean): THREE.Mesh {
  const v = new VoxBuilder();
  const head = metal ? 'erz' : 'stein';
  if (kind === 'blasrohr') v.box(-0.03, -0.35, -0.03, 0.03, 0.75, 0.03, 'sand');
  else {
    v.box(-0.035, -0.37, -0.035, 0.035, 0.38, 0.035, 'rinde');
    if (kind === 'axt') v.box(-0.03, 0.2, 0, 0.03, 0.4, 0.22, head);
    if (kind === 'hacke') v.box(-0.03, 0.28, -0.22, 0.03, 0.36, 0.22, head);
    if (kind === 'knueppel') v.box(-0.09, 0.25, -0.09, 0.09, 0.6, 0.09, 'rinde');
    if (kind === 'waffe') v.box(-0.04, 0.38, -0.04, 0.04, 0.62, 0.04, 'stein');
  }
  const { geometry, materials } = v.build();
  return new THREE.Mesh(geometry, materials);
}
