// Bäume, Felsen, Pflanzen und Tempelteile aus Blöcken. Ein VoxBuilder sammelt Kästen mit Pixeltexturen und
// liefert eine Geometrie mit Gruppen je Material (passt für InstancedMesh).
import * as THREE from 'three';
import { blockMat, spriteMat } from './pixels.ts';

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
  if (!name.startsWith('sprite:')) macroTint(m);
  shaded.set(name, m);
  return m;
}

/**
 * Jeder Block bekommt eine leicht eigene Helligkeit und grosse Flächen eine sanfte Farbwelle,
 * damit sich die Kacheln nicht sichtbar wiederholen.
 */
function macroTint(m: THREE.Material): void {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCell;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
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
  m.customProgramCacheKey = () => 'macro-tint';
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

const propCache = new Map<string, { geometry: THREE.BufferGeometry; materials: THREE.Material[] }>();

/** Block-Modelle der Rohstoffe und Pflanzen; Ursprung = Mitte der Bodenzelle */
export function blockProp(kind: string): { geometry: THREE.BufferGeometry; materials: THREE.Material[] } {
  const hit = propCache.get(kind);
  if (hit) return hit;
  const v = new VoxBuilder();
  switch (kind) {
    case 'baum':
      // Breiter Kapokbaum: hoher Stamm mit Brettwurzeln, flache, weite Krone
      v.box(-0.5, 0, -0.5, 0.5, 7, 0.5, LOG);
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) v.box(x - 0.5, 0, z - 0.5, x + 0.5, 1, z + 0.5, LOG);
      v.box(0.5, 4, -0.5, 2.5, 5, 0.5, LOG);
      v.box(-2.5, 5, -0.5, -0.5, 6, 0.5, LOG);
      layer(v, 6, 9, 'laub');
      layer(v, 7, 7, 'laub');
      layer(v, 5, 3, 'laub', 1, 2.5, 0);
      break;
    case 'baum2':
      // Runder Fruchtbaum
      v.box(-0.5, 0, -0.5, 0.5, 4, 0.5, LOG);
      layer(v, 3, 5, 'laub2', 2);
      layer(v, 5, 3, 'laub2');
      break;
    case 'tanne':
      v.box(-0.5, 0, -0.5, 0.5, 7, 0.5, LOG);
      [[2, 5], [3, 3], [4, 5], [5, 3], [6, 3], [7, 1], [8, 1]].forEach(([y, s]) => layer(v, y, s, 'nadel'));
      break;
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
export const PROP_RADIUS: Record<string, number> = { baum: 0.55, baum2: 0.55, tanne: 0.55, stein: 1.1, erz: 1.1 };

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
