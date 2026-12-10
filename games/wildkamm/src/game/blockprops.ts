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
  /** `variants`: jeder Block zeigt seine Textur zufällig gedreht oder gespiegelt (für grosse Geländeflächen) */
  constructor(private readonly opts: { variants?: boolean } = {}) {}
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

  /** Kasten von (x0,y0,z0) bis (x1,y1,z1); Texturen kacheln zweimal pro Meter (feiner Blockstil) oder `k` mal */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, f: Faces, k = 2): this {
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
    return { geometry: g, materials: this.mats.map((m) => matFor(m, this.opts.variants)) };
  }
}

const shaded = new Map<string, THREE.Material>();
/** Texturen, die sich oben beliebig drehen und spiegeln lassen (kein Richtungsmuster) */
const SPIN = new Set(['gras', 'gras2', 'stein', 'schnee', 'erde', 'kies', 'rot', 'inka']);
/** Texturen, die sich an Seitenflächen waagrecht spiegeln lassen */
const MIRROR = new Set(['gras_seite', 'gras2_seite', 'schnee_seite', 'erde', 'stein', 'kies', 'inka', 'rot', 'kalk', 'feld']);
/** Blockmaterial mit Flächenschattierung (Vertexfarben) */
export function matFor(name: string, variants = false): THREE.Material {
  const key = variants ? name + '#var' : name;
  const hit = shaded.get(key);
  if (hit) return hit;
  const base = name.startsWith('sprite:') ? spriteMat(name.slice(7)) : blockMat(name);
  const m = base.clone();
  m.vertexColors = true;
  if (!name.startsWith('sprite:')) macroTint(m, LEAVES.has(name), variants ? (SPIN.has(name) ? 2 : MIRROR.has(name) ? 1 : 0) : 0);
  if (LEAVES.has(name)) {
    (m as THREE.MeshLambertMaterial).alphaTest = 0.5;
    // Durchscheinendes Laub: auch die Unterseite der Krone bleibt grün statt schwarz
    (m as THREE.MeshLambertMaterial).emissive.setHex(name === 'bluete' ? 0x3a1420 : 0x1e3614);
    m.side = THREE.DoubleSide;
  }
  shaded.set(key, m);
  return m;
}

/**
 * Jeder Block bekommt eine leicht eigene Helligkeit und grosse Flächen eine sanfte Farbwelle,
 * damit sich die Kacheln nicht sichtbar wiederholen.
 */
function macroTint(m: THREE.Material, wind = false, vary: 0 | 1 | 2 = 0): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = windTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCell;\nvarying vec3 vWN;\nuniform float uWind;')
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
        vCell = wpM.xyz - wnM * 0.5;
        vWN = wnM;`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCell;\nvarying vec3 vWN;\nfloat hashM(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
      .replace(
        '#include <map_fragment>',
        `${vary ? VARIANT_GLSL(vary) : 'mat2 vRot = mat2(1.0); vec2 vUvV = vMapUv; vec2 vGx = dFdx(vMapUv); vec2 vGy = dFdy(vMapUv);'}
        #ifdef USE_MAP
          diffuseColor *= textureGrad(map, vUvV, vGx, vGy);
        #endif
        vec3 cM = floor(vCell);
        float jit = hashM(cM) * 0.09 - 0.045;
        float wave = sin(vCell.x * 0.045 + sin(vCell.z * 0.031) * 2.0) * 0.5 + sin(vCell.z * 0.052 + 1.7) * 0.5;
        diffuseColor.rgb *= 1.0 + jit + wave * 0.05;
        diffuseColor.g *= 1.0 + wave * 0.025;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        #if NUM_DIR_LIGHTS > 0
          // Durchscheinen nur bei Tag: in der Nacht leuchtet das Laub nicht
          totalEmissiveRadiance *= smoothstep(1.2, 3.2, length(directionalLights[0].color));
        #endif`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#ifdef USE_NORMALMAP_TANGENTSPACE
          vec3 mapN = textureGrad(normalMap, vUvV, vGx, vGy).xyz * 2.0 - 1.0;
          mapN.xy = transpose(vRot) * mapN.xy;
          mapN.xy *= normalScale;
          normal = normalize(tbn * mapN);
        #endif`
      );
  };
  m.customProgramCacheKey = () => 'macro-tint' + (wind ? '-wind' : '') + vary;
}

/**
 * Block-Varianten: Jeder Block nimmt aus seiner Lage einen Zufallswert und zeigt seine Kachel gedreht
 * (nur Oberseiten, `vary` 2) oder waagrecht gespiegelt. Die Ableitungen kommen von den ungedrehten
 * Koordinaten, damit an Blockgrenzen keine Mipmap-Nähte entstehen. Die Reliefkarte wird zurückgedreht.
 */
function VARIANT_GLSL(vary: number): string {
  return `
        vec3 vC = floor(vCell);
        float vh1 = hashM(vC + vec3(0.37, 1.91, 4.13));
        float vh2 = hashM(vC + vec3(5.11, 2.29, 0.71));
        vec2 vCu = floor(vMapUv);
        vec2 vF = vMapUv - vCu - 0.5;
        mat2 vRot = mat2(1.0);
        ${vary === 2 ? `if (abs(vWN.y) > 0.5) {
          float a = floor(vh1 * 4.0);
          vRot = a < 1.0 ? mat2(1.0) : a < 2.0 ? mat2(0.0, 1.0, -1.0, 0.0) : a < 3.0 ? mat2(-1.0, 0.0, 0.0, -1.0) : mat2(0.0, -1.0, 1.0, 0.0);
        }` : ''}
        if (vh2 < 0.5) vRot = vRot * mat2(-1.0, 0.0, 0.0, 1.0);
        vec2 vUvV = vCu + vRot * vF + 0.5;
        vec2 vGx = vRot * dFdx(vMapUv);
        vec2 vGy = vRot * dFdy(vMapUv);`;
}

const LOG = { top: 'holz_oben', side: 'rinde' };

/** Kreuzförmige Blätterlage (Ecken ausgespart) */
function layer(_v: VoxBuilder, y: number, size: number, mat: string, h = 1, ox = 0, oz = 0): void {
  const s = size / 2;
  if (size <= 1) {
    fineBox(ox - 0.5, y, oz - 0.5, ox + 0.5, y + h, oz + 0.5, mat);
    return;
  }
  // Ecken ausgespart, dazu feine Zacken am Rand
  fineBox(ox - s, y, oz - s + 1, ox + s, y + h, oz + s - 1, mat);
  fineBox(ox - s + 1, y, oz - s, ox + s - 1, y + h, oz - s + 1, mat);
  fineBox(ox - s + 1, y, oz + s - 1, ox + s - 1, y + h, oz + s, mat);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) fineBox(ox + dx * (s + 0.25) - 0.25, y + h - 0.5, oz + dz * (s + 0.25) - 0.25, ox + dx * (s + 0.25) + 0.25, y + h, oz + dz * (s + 0.25) + 0.25, mat);
}

/** Kantenlänge der feinen Blöcke in Baumkronen und Ästen */
const FINE = 0.5;

/**
 * Raster aus feinen Blöcken (FINE): Kronen und Äste werden erst gesammelt und dann nur mit den
 * Flächen gebaut, die nach aussen zeigen. So bleiben viermal kleinere Blöcke bezahlbar.
 */
class FineGrid {
  private cells = new Map<string, string>();
  set(x: number, y: number, z: number, mat: string, keep = false): void {
    const k = `${Math.round(x / FINE)},${Math.round(y / FINE)},${Math.round(z / FINE)}`;
    if (keep && this.cells.has(k)) return;
    this.cells.set(k, mat);
  }
  /** Flächen nach aussen, gleiche Nachbarflächen zu grossen Vierecken zusammengefasst (Greedy-Meshing) */
  flush(v: VoxBuilder): void {
    const F = FINE;
    if (!this.cells.size) return;
    const pts = [...this.cells.keys()].map((k) => k.split(',').map(Number));
    const mn = [0, 1, 2].map((a) => Math.min(...pts.map((p) => p[a])));
    const mx = [0, 1, 2].map((a) => Math.max(...pts.map((p) => p[a])));
    const get = (c: number[]) => this.cells.get(`${c[0]},${c[1]},${c[2]}`);
    // Zellmitte (i*F, j*F+F/2, l*F) → Eckpunkte
    const corner = (c: number[]) => [c[0] * F - F / 2, c[1] * F, c[2] * F - F / 2];
    for (let d = 0; d < 3; d++) {
      const u = (d + 1) % 3, w = (d + 2) % 3;
      for (const dir of [1, -1]) {
        const n = [0, 0, 0];
        n[d] = dir;
        const shade = d === 1 ? (dir > 0 ? 1 : 0.6) : d === 0 ? 0.82 : 0.9;
        for (let s0 = mn[d]; s0 <= mx[d]; s0++) {
          const W = mx[u] - mn[u] + 1, H = mx[w] - mn[w] + 1;
          const mask: (string | undefined)[] = new Array(W * H);
          for (let b = 0; b < H; b++)
            for (let a = 0; a < W; a++) {
              const c = [0, 0, 0];
              c[d] = s0; c[u] = mn[u] + a; c[w] = mn[w] + b;
              const m = get(c);
              if (!m) continue;
              const o = [...c];
              o[d] += dir;
              if (!get(o)) mask[b * W + a] = m;
            }
          for (let b = 0; b < H; b++)
            for (let a = 0; a < W; ) {
              const m = mask[b * W + a];
              if (!m) { a++; continue; }
              let wa = 1;
              while (a + wa < W && mask[b * W + a + wa] === m) wa++;
              let hb = 1;
              outer: while (b + hb < H) {
                for (let k = 0; k < wa; k++) if (mask[(b + hb) * W + a + k] !== m) break outer;
                hb++;
              }
              for (let y = 0; y < hb; y++) for (let k = 0; k < wa; k++) mask[(b + y) * W + a + k] = undefined;
              const f = m === 'log' ? LOG : m;
              const mat = typeof f === 'string' ? f : d === 1 ? f.top : f.side;
              // Viereck in Weltkoordinaten
              const c0 = [0, 0, 0];
              c0[d] = s0 + (dir > 0 ? 1 : 0); c0[u] = mn[u] + a; c0[w] = mn[w] + b;
              const P = (du: number, dw: number) => {
                const c = [...c0];
                c[u] += du; c[w] += dw;
                return corner(c);
              };
              const p00 = P(0, 0), pw0 = P(wa, 0), pwh = P(wa, hb), p0h = P(0, hb);
              // Windung gegen den Uhrzeigersinn von aussen; an Seiten beginnt die Kante waagrecht, damit die Rinde steht
              let quad: number[][];
              let uL = wa, vL = hb;
              if (d === 0) {
                quad = dir > 0 ? [p0h, p00, pw0, pwh] : [p00, p0h, pwh, pw0];
                uL = hb; vL = wa;
              } else if (d === 2) quad = dir > 0 ? [p00, pw0, pwh, p0h] : [pw0, p00, p0h, pwh];
              else quad = dir > 0 ? [p00, pw0, pwh, p0h] : [p00, p0h, pwh, pw0];
              if (d === 1 && dir < 0) { uL = hb; vL = wa; }
              v.quad(mat, quad, n, uL, vL, shade);
              a += wa;
            }
        }
      }
    }
    this.cells.clear();
  }
}
let grid = new FineGrid();

/** Kasten aus feinen Blöcken (alle Zellen, deren Mitte darin liegt) */
function fineBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: string): void {
  const F = FINE;
  for (let y = y0 + F / 2; y < y1; y += F)
    for (let x = x0 + F / 2; x < x1; x += F)
      for (let z = z0 + F / 2; z < z1; z += F) grid.set(x, y - F / 2, z, mat, true);
}

/** Rundliche Blätterwolke aus feinen Blöcken: Kugel mit ausgefransten Rändern */
function blob(_v: VoxBuilder, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, mat: string, r: () => number): void {
  const F = FINE;
  for (let y = -ry - 0.5; y <= ry + 0.5; y += F)
    for (let x = -rx - 0.5; x <= rx + 0.5; x += F)
      for (let z = -rz - 0.5; z <= rz + 0.5; z += F) {
        const d = (x / (rx + 0.5)) ** 2 + (y / (ry + 0.5)) ** 2 + (z / (rz + 0.5)) ** 2;
        if (d < 1 - (d > 0.55 ? r() * 0.4 : 0)) grid.set(cx + x, cy + 0.5 + y - FINE / 2, cz + z, mat, true);
      }
}

/** Ast aus feinen Blöcken von a nach b */
function branch(_v: VoxBuilder, ax: number, ay: number, az: number, bx: number, by: number, bz: number, t = 0.5): void {
  const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay, bz - az) / (FINE * 0.7)));
  const w = t > 0.35 ? FINE / 2 : 0;
  for (let i = 0; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n;
    const y = ay + ((by - ay) * i) / n;
    const z = az + ((bz - az) * i) / n;
    for (const ox of w ? [-w, w] : [0]) for (const oz of w ? [-w, w] : [0]) grid.set(x + ox, y, z + oz, 'log');
  }
}

/** Baumarten mit Varianten (Name z. B. 'kapok:2') */
function tree(v: VoxBuilder, kind: string, variant: number): void {
  grid = new FineGrid();
  treeShape(v, kind, variant);
  grid.flush(v);
}

function treeShape(v: VoxBuilder, kind: string, variant: number): void {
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
          for (let q = 0; q < 2; q++) {
            const qx = px + Math.cos(a) * q * 0.5, qz = pz + Math.sin(a) * q * 0.5;
            grid.set(qx, py - 0.25 - q * (i / len) * 0.25, qz, 'palmblatt', true);
            // Fiederblättchen links und rechts
            grid.set(qx - Math.sin(a) * 0.5, py - 0.5 - q * 0.2, qz + Math.cos(a) * 0.5, 'palmblatt', true);
            grid.set(qx + Math.sin(a) * 0.5, py - 0.5 - q * 0.2, qz - Math.cos(a) * 0.5, 'palmblatt', true);
          }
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
    case 'fenster': {
      // Wand mit zwei Fenstern: Brüstung, Sturz, Pfosten und Fensterkreuz aus dünnen Balken
      v.box(-2, -1.6, -0.15, 2, -0.3, 0.15, PL);
      v.box(-2, 0.9, -0.15, 2, 1.6, 0.15, PL);
      for (const x of [-2, -0.2, 1.6]) v.box(x, -0.3, -0.15, x + 0.4, 0.9, 0.15, PL);
      for (const cx of [-1.1, 0.7]) {
        v.box(cx - 0.05, -0.3, -0.06, cx + 0.05, 0.9, 0.06, LOG);
        v.box(cx - 0.9, 0.25, -0.06, cx + 0.9, 0.35, 0.06, LOG);
      }
      v.box(-2, -0.4, -0.25, 2, -0.3, 0.25, LOG);
      v.box(-2, 1.0, -0.2, 2, 1.2, 0.2, LOG);
      v.box(-2, -1.2, -0.2, 2, -1.0, 0.2, LOG);
      break;
    }
    case 'treppe': {
      // Acht Stufen zu 0,4 m, 2 m breit, mit Wangen und Geländerpfosten (Ursprung = Fundamentoberkante)
      for (let i = 0; i < 8; i++) {
        const z0 = -2 + i * 0.5;
        v.box(-1, (i + 1) * 0.4 - 0.12, z0, 1, (i + 1) * 0.4, z0 + 0.5, PL);
        v.box(-0.95, 0, z0 + 0.05, 0.95, (i + 1) * 0.4 - 0.12, z0 + 0.45, 'holz_oben');
        for (const x of [-1.1, 1]) v.box(x, i * 0.4, z0, x + 0.1, (i + 1) * 0.4 + 0.1, z0 + 0.5, LOG);
        if (i % 2 === 1) for (const x of [-1.1, 1]) v.box(x, (i + 1) * 0.4, z0 + 0.2, x + 0.1, (i + 1) * 0.4 + 0.9, z0 + 0.3, LOG);
      }
      for (const x of [-1.1, 1]) for (let i = 0; i < 8; i++) v.box(x, (i + 1) * 0.4 + 0.85, -2 + i * 0.5, x + 0.1, (i + 1) * 0.4 + 0.95, -1.5 + i * 0.5, LOG);
      break;
    }
    case 'dach': {
      // Giebeldach in Stufen aus Ziegelreihen (je 0,25 m), First entlang x, Giebel offen mit Balken
      const steps = 8;
      for (let i = 0; i < steps; i++) {
        const z = 2.2 - i * 0.275;
        const y = i * 0.25;
        for (const sz of [1, -1]) v.box(-2.2, y, sz > 0 ? z - 0.3 : -z, 2.2, y + 0.25, sz > 0 ? z : -z + 0.3, { top: 'ziegel', side: 'ziegel_seite', bottom: 'planke' });
      }
      v.box(-2.25, steps * 0.25, -0.15, 2.25, steps * 0.25 + 0.2, 0.15, LOG);
      for (const x of [-2, 2]) {
        v.box(x - 0.1, 0, -0.1, x + 0.1, steps * 0.25, 0.1, LOG);
        for (let i = 0; i < steps; i++) {
          const w = 2.2 - i * 0.275 - 0.3;
          if (w > 0) v.box(x - 0.08, i * 0.25, -w, x + 0.08, i * 0.25 + 0.25, w, PL);
        }
      }
      break;
    }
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
