// Bäume, Felsen, Pflanzen und Tempelteile aus Blöcken. Ein VoxBuilder sammelt Kästen mit Pixeltexturen und
// liefert eine Geometrie mit Gruppen je Material (passt für InstancedMesh).
import * as THREE from 'three';
import { blockMat, spriteMat } from './pixels.ts';
import { rng } from '../logic/rng.ts';

import { WIND_LEAVES, windPlant, windUniforms } from './wind.ts';
/** Gemeinsame Windzeit für wiegende Blätter (setzt die Welt jedes Bild) */
export { windTime } from './wind.ts';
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
  quad(mat: string, v: number[][], n: number[], uLen: number, vLen: number, shade: number | number[] = 1, v0 = 0, uvs?: number[][]): void {
    const b = this.bucket(mat);
    const base = b.pos.length / 3;
    const uv = uvs ?? [[0, v0], [uLen, v0], [uLen, v0 + vLen], [0, v0 + vLen]];
    for (let k = 0; k < 4; k++) {
      b.pos.push(v[k][0], v[k][1], v[k][2]);
      b.nor.push(n[0], n[1], n[2]);
      b.uv.push(uv[k][0], uv[k][1]);
      if (typeof shade === 'number') b.col.push(shade, shade, shade);
      else b.col.push(shade[0], shade[1], shade[2]);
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
  else windPlant(m);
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
    windUniforms(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCell;\nvarying vec3 vWN;')
      .replace(
        '#include <project_vertex>',
        `${wind ? WIND_LEAVES : ''}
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
 * Block-Varianten: Jede Kachel nimmt aus ihrer Lage einen Zufallswert und zeigt sich gedreht (nur
 * Oberseiten, `vary` 2) oder waagrecht gespiegelt. Der Schlüssel ist die Weltlage der Kachel-Ecke
 * (aus Ableitungen von Lage und Texturkoordinate), damit er auf der ganzen Kachel gleich bleibt, egal wie
 * gross die Blöcke sind. Die Ableitungen kommen von den ungedrehten Koordinaten (keine Mipmap-Nähte),
 * die Reliefkarte wird zurückgedreht.
 */
function VARIANT_GLSL(vary: number): string {
  return `
        vec3 vWP = vCell + vWN * 0.5;
        vec2 vCu = floor(vMapUv);
        vec2 vFr = vMapUv - vCu;
        vec3 dPx = dFdx(vWP), dPy = dFdy(vWP);
        vec2 dUx = dFdx(vMapUv), dUy = dFdy(vMapUv);
        float det = dUx.x * dUy.y - dUx.y * dUy.x;
        vec3 dPdu = (dPx * dUy.y - dPy * dUx.y) / det;
        vec3 dPdv = (dPy * dUx.x - dPx * dUy.x) / det;
        vec3 vTile = floor((vWP - dPdu * vFr.x - dPdv * vFr.y) * 8.0 + 0.5);
        float vh1 = hashM(vTile * 0.125 + vec3(0.37, 1.91, 4.13));
        float vh2 = hashM(vTile * 0.125 + vec3(5.11, 2.29, 0.71));
        vec2 vF = vFr - 0.5;
        mat2 vRot = mat2(1.0);
        ${vary === 2 ? `if (abs(vWN.y) > 0.5) {
          float a = floor(vh1 * 4.0);
          vRot = a < 1.0 ? mat2(1.0) : a < 2.0 ? mat2(0.0, 1.0, -1.0, 0.0) : a < 3.0 ? mat2(-1.0, 0.0, 0.0, -1.0) : mat2(0.0, -1.0, 1.0, 0.0);
        }` : ''}
        if (vh2 < 0.5) vRot = vRot * mat2(-1.0, 0.0, 0.0, 1.0);
        vec2 vUvV = vCu + vRot * vF + 0.5;
        vec2 vGx = vRot * dUx;
        vec2 vGy = vRot * dUy;`;
}

const LOG = { top: 'holz_oben', side: 'rinde' };
/** Rinde rundum: Stämme, Wurzeln und Äste im Baumraster (keine hellen Schnittflächen an jeder Stufe) */
const BARK = { top: 'rinde', side: 'rinde' };
const PALM = { top: 'palmstamm', side: 'palmstamm' };
const PALM_RING = { top: 'palmstamm', side: 'palmstamm' };

/** Kantenlänge der feinen Blöcke in Stämmen, Ästen und Baumkronen */
let FINE = 0.25;
/** Grobe Fassung für ferne Bäume (0,5-m-Blöcke, ohne ausgefranste Ränder) */
let COARSE = false;

/**
 * Raster aus feinen Blöcken (FINE): Kronen und Äste werden erst gesammelt und dann nur mit den
 * Flächen gebaut, die nach aussen zeigen. So bleiben viermal kleinere Blöcke bezahlbar.
 */
class FineGrid {
  /** Zellen nach gepackter Rasterlage (je Achse 12 Bit, Mitte 2048) → Material */
  private cells = new Map<number, string>();
  set(x: number, y: number, z: number, mat: string, keep = false): void {
    const k = ((Math.round(x / FINE) + 2048) * 4096 + Math.round(y / FINE) + 2048) * 4096 + Math.round(z / FINE) + 2048;
    if (keep && this.cells.has(k)) return;
    this.cells.set(k, mat);
  }
  /** Flächen nach aussen, gleiche Nachbarflächen zu grossen Vierecken zusammengefasst (Greedy-Meshing) */
  flush(v: VoxBuilder): void {
    const F = FINE;
    if (!this.cells.size) return;
    // Dichtes Raster statt Textschlüsseln: gleiche Ausgabe, aber ohne Millionen Map-Abfragen beim Laden
    const n0 = this.cells.size;
    const px = new Int32Array(n0), py = new Int32Array(n0), pz = new Int32Array(n0), pm = new Uint16Array(n0);
    const names: string[] = [''];
    const ids = new Map<string, number>();
    let t = 0;
    for (const [k, m] of this.cells) {
      pz[t] = (k % 4096) - 2048;
      const r = Math.floor(k / 4096);
      py[t] = (r % 4096) - 2048;
      px[t] = Math.floor(r / 4096) - 2048;
      let id = ids.get(m);
      if (id === undefined) { id = names.length; names.push(m); ids.set(m, id); }
      pm[t++] = id;
    }
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n0; i++) {
      mn[0] = Math.min(mn[0], px[i]); mx[0] = Math.max(mx[0], px[i]);
      mn[1] = Math.min(mn[1], py[i]); mx[1] = Math.max(mx[1], py[i]);
      mn[2] = Math.min(mn[2], pz[i]); mx[2] = Math.max(mx[2], pz[i]);
    }
    const SX = mx[0] - mn[0] + 1, SY = mx[1] - mn[1] + 1, SZ = mx[2] - mn[2] + 1;
    const dense = new Uint16Array(SX * SY * SZ);
    for (let i = 0; i < n0; i++) dense[((px[i] - mn[0]) * SY + py[i] - mn[1]) * SZ + pz[i] - mn[2]] = pm[i];
    // Lichtstufe je Laubzelle: wie viel Laub darüber liegt (Himmelslicht) und wie tief die Zelle in der Krone sitzt.
    // Sonnige Spitzen werden hell und warm, das Innere und die Unterseite dunkel und kühl: so liest sich die Krone als Volumen.
    const leafId = new Uint8Array(names.length);
    names.forEach((nm, i) => { if (LEAVES.has(nm) && nm !== 'bluete') leafId[i] = 1; });
    const tone = new Uint8Array(SX * SY * SZ);
    const look = Math.round(1.5 / F);
    for (let x = 0; x < SX; x++)
      for (let z = 0; z < SZ; z++) {
        // von oben nach unten: Laubschicht über der Zelle zählen
        let above = 0;
        const hist: number[] = [];
        for (let y = SY - 1; y >= 0; y--) {
          const i = (x * SY + y) * SZ + z;
          const m = dense[i];
          const filled = m && leafId[m] ? 1 : 0;
          hist.push(filled);
          above += filled;
          if (hist.length > look + 1) above -= hist[hist.length - look - 2];
          if (!filled) continue;
          const cover = above - 1;
          tone[i] = cover <= 0 ? 0 : cover <= 1 ? 1 : cover <= 3 ? 2 : 3;
        }
      }
    const get = (c: number[]): number => {
      const x = c[0] - mn[0], y = c[1] - mn[1], z = c[2] - mn[2];
      if (x < 0 || y < 0 || z < 0 || x >= SX || y >= SY || z >= SZ) return 0;
      const i = (x * SY + y) * SZ + z;
      const m = dense[i];
      return m ? m * 4 + tone[i] : 0;
    };
    // Zellmitte (i*F, j*F+F/2, l*F) → Eckpunkte
    const corner = (c: number[]) => [c[0] * F - F / 2, c[1] * F, c[2] * F - F / 2];
    const c = [0, 0, 0], o = [0, 0, 0];
    for (let d = 0; d < 3; d++) {
      const u = (d + 1) % 3, w = (d + 2) % 3;
      for (const dir of [1, -1]) {
        const n = [0, 0, 0];
        n[d] = dir;
        const shade = d === 1 ? (dir > 0 ? 1 : 0.6) : d === 0 ? 0.82 : 0.9;
        for (let s0 = mn[d]; s0 <= mx[d]; s0++) {
          const W = mx[u] - mn[u] + 1, H = mx[w] - mn[w] + 1;
          const mask = new Uint16Array(W * H);
          for (let b = 0; b < H; b++)
            for (let a = 0; a < W; a++) {
              c[d] = s0; c[u] = mn[u] + a; c[w] = mn[w] + b;
              const m = get(c);
              if (!m) continue;
              o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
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
              for (let y = 0; y < hb; y++) for (let k = 0; k < wa; k++) mask[(b + y) * W + a + k] = 0;
              const name = names[m >> 2];
              const tn = m & 3;
              const f = name === 'log' ? BARK : name === 'palmlog' ? PALM : name === 'palmring' ? PALM_RING : name === 'kokos' ? 'rinde' : name;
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
              const T = leafId[m >> 2] ? TONE[tn] : name === 'log' ? BARK_TINT : null;
              // Durchgehende Textur über den ganzen Baum: Koordinaten aus der Lage im Modell statt je Block,
              // so laufen Borkenfurchen und Blätter über die Blockkanten weiter (Seiten: v = Höhe)
              const K = TEX_SCALE[name];
              // Palmwedel behalten ihre Kachel je Block (die Mittelrippe der Textur soll entlang des Blättchens laufen)
              const uvs = K === undefined ? undefined : quad.map((p) => (d === 1 ? [p[0] * K, p[2] * K] : d === 0 ? [p[2] * K, p[1] * K] : [p[0] * K, p[1] * K]));
              v.quad(mat, quad, n, uL, vL, T ? [T[0] * shade, T[1] * shade, T[2] * shade] : shade, 0, uvs);
              a += wa;
            }
        }
      }
    }
    this.cells.clear();
  }
}
let grid = new FineGrid();
/** Laubtöne von sonnig-warm (0) bis schattig-kühl (3), als Vertexfarbe auf die Textur */
/** Texturwiederholungen pro Meter im Baumraster (Rinde: eine Kachel über 1,25 m, Laub: eine pro Meter) */
const TEX_SCALE: Record<string, number> = { log: 0.8, palmlog: 1.6, palmring: 1.6, kokos: 2, laub: 1, laub2: 1, nadel: 1.2 };
/** Rinde etwas heller und wärmer, damit Stämme im Schatten nicht schwarz wirken */
const BARK_TINT = [1.3, 1.2, 1.08];
const TONE = [[1.16, 1.16, 0.9], [1.0, 1.02, 0.96], [0.8, 0.86, 0.86], [0.62, 0.7, 0.74]];

/** Rundliche Blätterwolke: Büschel aus 0,5-m-Würfeln, am Rand einzelne feine Blätterwürfel (0,25 m) */
function blob(_v: VoxBuilder, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, mat: string, r: () => number): void {
  const C = 0.5;
  const F = FINE;
  for (let y = -ry - 0.5; y <= ry + 0.5; y += C)
    for (let x = -rx - 0.5; x <= rx + 0.5; x += C)
      for (let z = -rz - 0.5; z <= rz + 0.5; z += C) {
        const d = (x / (rx + 0.5)) ** 2 + (y / (ry + 0.5)) ** 2 + (z / (rz + 0.5)) ** 2;
        if (d >= 1 - (d > 0.55 ? r() * 0.4 : 0)) continue;
        const px = cx + x, py = cy + 0.25 + y, pz = cz + z;
        const nc = Math.round(C / F);
        for (let a = 0; a < nc; a++) for (let b = 0; b < nc; b++) for (let c = 0; c < nc; c++) grid.set(px + a * F, py + b * F, pz + c * F, mat, true);
        // Ausgefranster Rand: einzelne feine Blätter stehen nach aussen
        const tuft = r();
        if (!COARSE && d > 0.5 && tuft < 0.2) {
          const ax = Math.abs(x / (rx + 0.5)), ay = Math.abs(y / (ry + 0.5)), az = Math.abs(z / (rz + 0.5));
          const ox = ax >= ay && ax >= az ? Math.sign(x) : 0, oy = ay > ax && ay >= az ? Math.sign(y) : 0, oz = !ox && !oy ? Math.sign(z) : 0;
          const tx = Math.floor(r() * 2) * F, tz = Math.floor(r() * 2) * F;
          grid.set(px + (ox > 0 ? 2 * F : ox < 0 ? -F : tx), py + (oy > 0 ? 2 * F : oy < 0 ? -F : Math.floor(r() * 2) * F), pz + (oz > 0 ? 2 * F : oz < 0 ? -F : tz), mat, true);
        }
      }
}

/**
 * Wolkige Krone: mehrere Laubballen um einen Mittelpunkt, oben grösser und höher, unten kleiner und
 * zurückgesetzt. So entsteht eine unregelmässige Silhouette mit Lücken statt eines flachen Tellers.
 */
function crown(v: VoxBuilder, cx: number, cy: number, cz: number, R: number, Ry: number, mat: string, r: () => number, n = 5): void {
  blob(v, cx, cy, cz, R * 0.62, Ry * 0.8, R * 0.62, mat, r);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.9;
    const d = R * (0.45 + r() * 0.3);
    const up = (r() - 0.35) * Ry * 0.9;
    const s = 0.42 + r() * 0.22;
    blob(v, cx + Math.cos(a) * d, cy + up, cz + Math.sin(a) * d, R * s, Ry * (0.55 + r() * 0.3), R * s, mat, r);
  }
  // Wipfel: kleiner Ballen obenauf, leicht versetzt
  blob(v, cx + (r() - 0.5) * R * 0.4, cy + Ry * 0.8, cz + (r() - 0.5) * R * 0.4, R * 0.38, Ry * 0.5, R * 0.38, mat, r);
}

/** Stamm aus feinen Blöcken: runder Querschnitt (Stufen), verjüngt von r0 unten auf r1 oben, mit Brettwurzeln */
function trunk(h: number, r0: number, r1: number, roots: number, r: () => number, ox = 0, oz = 0, rootLen = 1.4): void {
  const F = FINE;
  // Der Stamm reicht 2 m in den Boden, damit er an Hängen nirgends schwebt
  for (let y = -2; y < h; y += F) {
    const rr = r0 + (r1 - r0) * (Math.max(0, y) / h);
    const n = Math.ceil(rr / F);
    for (let i = -n; i <= n; i++)
      for (let k = -n; k <= n; k++) if ((i * F) ** 2 + (k * F) ** 2 <= rr * rr + 0.02) grid.set(ox + i * F, y, oz + k * F, 'log');
  }
  for (let t = 0; t < roots; t++) {
    // Brettwurzel: schmale Finne, die vom Stamm nach aussen flach abfällt und tief in den Boden reicht
    const a = (t / roots) * Math.PI * 2 + r() * 0.6;
    const len = rootLen * (0.7 + r() * 0.6);
    const steps = Math.round(len / F) * 2;
    const h0 = 0.6 + r0 * 1.6;
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const d = r0 * 0.8 + f * len;
      const top = h0 * (1 - f) ** 1.8;
      const x = ox + Math.round((Math.cos(a) * d) / F) * F, z = oz + Math.round((Math.sin(a) * d) / F) * F;
      for (let y = -3; y < top; y += F) grid.set(x, y, z, 'log');
    }
  }
}

/** Liane: hängt in leichter Schlangenlinie aus der Krone, mit kleinen Blättern abwechselnd links und rechts */
function liana(x: number, y: number, z: number, len: number, r: () => number): void {
  const F = FINE;
  if (COARSE) { r(); r(); return; }
  const ph = r() * 6.28;
  const sw = 0.25 + r() * 0.35;
  for (let t = 0; t < len; t += F) {
    const px = x + Math.sin(ph + t * 0.7) * sw, pz = z + Math.cos(ph + t * 0.5) * sw * 0.6;
    grid.set(px, y - t, pz, 'laub', true);
    if (!COARSE && Math.round(t / F) % 3 === 0) grid.set(px + (Math.round(t / F) % 2 ? F : -F), y - t, pz, 'laub', true);
  }
}

/** Ast aus feinen Blöcken von a nach b */
function branch(_v: VoxBuilder, ax: number, ay: number, az: number, bx: number, by: number, bz: number, t = 0.5): void {
  const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay, bz - az) / (FINE * 0.7)));
  const w = COARSE ? 0 : t > 0.35 ? FINE : t > 0.2 ? FINE / 2 : 0;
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
      trunk(H, 0.55, 0.3, 5, r, 0, 0, 1.8);
      const arms = 2 + Math.floor(r() * 2);
      for (let a = 0; a < arms; a++) {
        const ang = (a / arms) * Math.PI * 2 + r();
        const len = 2.5 + r() * 2;
        const y0 = H - 3 + Math.floor(r() * 2);
        const bx = Math.round(Math.cos(ang) * len);
        const bz = Math.round(Math.sin(ang) * len);
        branch(v, 0, y0, 0, bx, y0 + 2, bz);
        crown(v, bx, y0 + 2.6, bz, 2.6 + r(), 1.2, 'laub', r, 3);
      }
      crown(v, 0, H + 0.7, 0, 3.4, 1.4, 'laub', r, 4);
      // Lianen
      for (let k = 0; k < 5; k++) liana((r() * 2 - 1) * 3.2, H + 0.2, (r() * 2 - 1) * 3.2, 2.5 + r() * 4, r);
      break;
    }
    case 'baum2': {
      // Runder Laubbaum mit Früchten
      const H = 4 + Math.floor(r() * 2);
      trunk(H, 0.38, 0.25, 3, r, 0, 0, 0.8);
      branch(v, 0, H - 1, 0, 1, H, 1, 0.3);
      branch(v, 0, H - 1.5, 0, -1.2, H - 0.3, 0.4, 0.25);
      crown(v, 0, H + 0.8, 0, 2.6 + r() * 0.6, 1.8, 'laub2', r, 5);
      break;
    }
    case 'tanne': {
      // Nadelbaum: Etagen aus hängenden Zweigscheiben, nach oben kleiner, Spitze aus feinen Blöcken
      const H = 9 + Math.floor(r() * 5);
      const F = FINE;
      trunk(H - 0.75, 0.4, 0.12, 4, r, 0, 0, 0.7);
      const tiers = Math.floor(H / 1.45);
      for (let t = 0; t < tiers; t++) {
        const f = t / (tiers - 1);
        const y0 = 1.6 + f * (H - 2.0);
        const R = (1 - f) ** 0.9 * (2.7 + r() * 0.4) + 0.45;
        const n = Math.ceil((R + 0.5) / F);
        // Zweige als Strahlen: der Rand ist sternförmig (5 bis 7 Zweigspitzen), jede Etage verdreht
        const arms = 5 + Math.floor(r() * 3);
        const rot = r() * Math.PI * 2;
        for (let i = -n; i <= n; i++)
          for (let k = -n; k <= n; k++) {
            const d = Math.hypot(i * F, k * F);
            const ang = Math.atan2(k, i) + rot;
            const star = 0.72 + 0.28 * Math.abs(Math.cos((ang * arms) / 2)) ** 0.6;
            const Re = R * star + (r() - 0.5) * 0.25;
            if (d > Re) continue;
            const q = d / Re;
            // hängt nach aussen ab, die äussersten Spitzen biegen wieder leicht hoch; dick am Stamm
            const droop = Math.floor((q ** 1.3 * 3.2 - (q > 0.88 ? 1 : 0))) * F;
            const th = q < 0.35 ? 3 : q < 0.7 ? 2 : 1;
            for (let y = 0; y < th; y++) grid.set(i * F, y0 - droop + y * F, k * F, 'nadel', true);
          }
      }
      for (let y = 0; y < 1.25; y += F) grid.set(0, H + y, 0, 'nadel', true);
      break;
    }
    case 'palme': {
      // Gebogener Stamm mit Ringen, hängende gefiederte Wedel, Kokosnüsse (alles aus 0,25-m-Blöcken)
      const H = 7 + Math.floor(r() * 4);
      const lean = r() * Math.PI * 2;
      const F = FINE;
      let x = 0;
      let z = 0;
      for (let y = -2; y < H; y += F) {
        const k = (Math.max(0, y) / H) ** 2 * 2.5;
        x = Math.round((Math.cos(lean) * k) / F) * F;
        z = Math.round((Math.sin(lean) * k) / F) * F;
        const ring = Math.round(y / F) % 3 === 0;
        const rr = (y < 0.75 ? 0.45 : 0.3) + (ring ? 0.06 : 0);
        const n = Math.ceil(rr / F);
        for (let i = -n; i <= n; i++) for (let q = -n; q <= n; q++) if ((i * F) ** 2 + (q * F) ** 2 <= rr * rr + 0.01) grid.set(x + i * F, y, z + q * F, ring ? 'palmring' : 'palmlog');
      }
      const tx = x;
      const tz = z;
      for (let i = -1; i <= 1; i++) for (let q = -1; q <= 1; q++) for (let yy = 0; yy < 0.75; yy += F) grid.set(tx + i * F, H + yy, tz + q * F, 'palmblatt', true);
      const fronds = 7 + Math.floor(r() * 2);
      for (let f = 0; f < fronds; f++) {
        const a = (f / fronds) * Math.PI * 2 + r() * 0.3;
        const len = 3 + r() * 1.5;
        const up = f % 2 ? 0.6 : 0.2;
        const ca = Math.cos(a), sa = Math.sin(a);
        for (let t = 0; t <= len; t += F * 0.8) {
          const u = t / len;
          const px = tx + ca * t, pz = tz + sa * t;
          const py = H + 0.5 + (1.4 + up) * u * 2 - u * u * (4.6 + up * 2.4);
          grid.set(px, py, pz, 'palmblatt', true);
          // Fiederblättchen: lang in der Mitte, kurz an Ansatz und Spitze, hängen nach aussen
          const leaf = Math.sin(Math.min(1, u * 1.1) * Math.PI) * 0.75 + 0.15;
          for (let l = F; l <= leaf; l += F) {
            // V-Form: Blättchen zeigen schräg nach vorn und hängen ab, zwischen den Wedeln bleibt Himmel
            const drop = l * 0.8;
            const fw = l * 0.5;
            grid.set(px - sa * l + ca * fw, py - drop, pz + ca * l + sa * fw, 'palmblatt', true);
            grid.set(px + sa * l + ca * fw, py - drop, pz - ca * l + sa * fw, 'palmblatt', true);
          }
        }
      }
      for (let c = 0; c < 4; c++) {
        const a = c * 1.6 + r();
        const cx = tx + Math.round((Math.cos(a) * 0.45) / F) * F, cz = tz + Math.round((Math.sin(a) * 0.45) / F) * F;
        grid.set(cx, H - 0.25, cz, 'kokos', true);
        grid.set(cx, H - 0.5, cz, 'kokos', true);
      }
      break;
    }
    case 'riese': {
      // Seltener Urwaldriese: dicker Stamm, Brettwurzeln, mehrstöckige Krone, Blüten
      const H = 16 + Math.floor(r() * 5);
      trunk(H, 1.1, 0.6, 7, r, 0, 0, 3.2);
      for (let a = 0; a < 4; a++) {
        const ang = (a / 4) * Math.PI * 2 + r() * 0.5;
        const y0 = H - 6 + a * 2;
        const bx = Math.round(Math.cos(ang) * 5);
        const bz = Math.round(Math.sin(ang) * 5);
        branch(v, 0, y0, 0, bx, y0 + 3, bz, 0.5);
        crown(v, bx, y0 + 3.6, bz, 3, 1.5, 'laub', r, 3);
      }
      crown(v, 0, H + 1.2, 0, 4.4, 2, 'laub', r, 6);
      for (let k = 0; k < 14; k++) {
        const a = r() * Math.PI * 2;
        const d = 1 + r() * 4;
        v.centered(Math.round(Math.cos(a) * d), H + 2.6 + Math.floor(r() * 1.5), Math.round(Math.sin(a) * d), 0.5, 0.5, 0.5, 'bluete');
      }
      for (let k = 0; k < 10; k++) liana((r() * 2 - 1) * 5.5, H - 2.6, (r() * 2 - 1) * 5.5, 4 + r() * 8, r);
      // Aufsitzerpflanzen (Bromelien) als kleine Laubbüschel an den Ästen und am Stamm
      for (let k = 0; k < 5; k++) {
        const a = r() * Math.PI * 2;
        const y = 4 + r() * (H - 9);
        blob(v, Math.cos(a) * 1.0, y, Math.sin(a) * 1.0, 0.4, 0.25, 0.4, 'laub2', r);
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
  const [name, lod] = kind.split('|');
  const [base, vn] = name.split(':');
  if (base in TREE_VARIANTS) {
    COARSE = lod === 'grob';
    FINE = COARSE ? 0.5 : 0.25;
    tree(v, base, Number(vn ?? 0));
    COARSE = false;
    FINE = 0.25;
    const out = v.build();
    propCache.set(kind, out);
    return out;
  }
  switch (kind) {
    case 'stein':
      v.box(-1, -1.5, -1, 1, 1, 1, 'stein');
      v.box(-0.5, 1, -1, 0.5, 2, 0, 'stein');
      v.box(1, 0, -0.5, 1.5, 0.5, 0.5, 'stein');
      break;
    case 'erz':
      v.box(-1, -1.5, -1, 0, 1, 1, 'erz');
      v.box(0, -1.5, -1, 1, 1, 1, 'stein');
      v.box(-1, 1, -1, 0, 2, 0, 'stein');
      v.box(0, 1, 0, 1, 2, 1, 'erz');
      break;
    case 'busch':
      v.box(-0.45, -0.6, -0.45, 0.45, 0.9, 0.45, 'beeren');
      break;
    case 'unterholz':
    case 'unterholz2': {
      // Unterholz im Wald: niedriger, ausgefranster Laubstrauch aus feinen Blöcken (nur Schmuck)
      const r = rng(kind.length * 131 + 7);
      grid = new FineGrid();
      FINE = 0.25;
      const big = kind === 'unterholz2';
      // feine 0,25-m-Zellen in einer flachen Kuppel, Rand ausgefranst, ein paar Blätter stehen höher
      const R = big ? 0.75 : 0.5, Ry = big ? 0.7 : 0.45;
      const mat = big ? 'laub' : 'laub2';
      for (let y = 0; y < Ry; y += 0.25)
        for (let x = -R; x <= R; x += 0.25)
          for (let z = -R; z <= R; z += 0.25) {
            const d = (x / R) ** 2 + (z / R) ** 2 + (y / Ry) ** 2;
            if (d < 0.55 || (d < 1 && r() < 0.55)) grid.set(x, y, z, mat);
          }
      for (let k = 0; k < (big ? 5 : 3); k++) grid.set(Math.round((r() * 2 - 1) * R * 3) / 4, Ry + Math.floor(r() * 2) * 0.25, Math.round((r() * 2 - 1) * R * 3) / 4, mat);
      grid.flush(v);
      break;
    }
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
    case 'fundament': {
      // Steinsockel aus versetzten Quadern mit Fugen, Holzbelag oben in Dielen
      v.box(-2, -0.25, -2, 2, 0.12, 2, { top: 'inka', side: 'inka', bottom: 'inka' });
      for (let k = 0; k < 16; k++) {
        const z0 = -2 + k * 0.25;
        v.box(-2, 0.12, z0 + 0.01, 2, 0.25, z0 + 0.24, { top: 'planke', side: 'holz_oben' });
      }
      // Eckpfeiler reichen in den Boden, damit das Fundament am Hang nicht schwebt
      for (const [x, z] of [[-1.85, -1.85], [1.85, -1.85], [-1.85, 1.85], [1.85, 1.85]]) v.box(x - 0.2, -2.5, z - 0.2, x + 0.2, 0.26, z + 0.2, 'stein');
      v.box(-1.9, -1.2, -1.9, 1.9, -0.25, 1.9, 'inka');
      break;
    }
    case 'wand': {
      // Bretterwand: senkrechte Bretter (0,25 m) leicht versetzt, Rahmen aus Balken, Querriegel und Holznägel
      for (let k = 0; k < 16; k++) {
        const x0 = -2 + k * 0.25;
        const d = k % 3 === 1 ? 0.02 : 0;
        v.box(x0 + 0.01, -1.6, -0.13 + d, x0 + 0.24, 1.6 - (k % 4 === 2 ? 0.04 : 0), 0.13 - d, PL);
      }
      for (const y of [-1.2, 1.0]) v.box(-2, y, -0.2, 2, y + 0.2, 0.2, LOG);
      for (const x of [-2, 1.8]) v.box(x, -1.6, -0.18, x + 0.2, 1.6, 0.18, LOG);
      for (const y of [-1.1, 1.1]) for (let k = 0; k < 8; k++) for (const z of [-0.21, 0.17]) v.box(-1.8 + k * 0.5, y, z, -1.74 + k * 0.5, y + 0.06, z + 0.04, 'erz');
      break;
    }
    case 'tuerrahmen': {
      for (let k = 0; k < 16; k++) {
        const x0 = -2 + k * 0.25;
        if (x0 >= -0.75 && x0 < 0.7) v.box(x0 + 0.01, 0.75, -0.13, x0 + 0.24, 1.6, 0.13, PL);
        else v.box(x0 + 0.01, -1.6, -0.13 + (k % 3 === 1 ? 0.02 : 0), x0 + 0.24, 1.6, 0.13 - (k % 3 === 1 ? 0.02 : 0), PL);
      }
      // Türpfosten, Sturz mit Kerbmuster, Schwelle
      for (const x of [-0.95, 0.7]) v.box(x, -1.6, -0.2, x + 0.25, 0.85, 0.2, LOG);
      v.box(-1.0, 0.6, -0.22, 1.0, 0.85, 0.22, LOG);
      for (let k = 0; k < 7; k++) v.box(-0.85 + k * 0.25, 0.66, 0.22, -0.75 + k * 0.25, 0.79, 0.25, 'holz_oben');
      v.box(-0.75, -1.6, -0.2, 0.75, -1.5, 0.2, 'stein');
      for (const x of [-2, 1.8]) v.box(x, -1.6, -0.18, x + 0.2, 1.6, 0.18, LOG);
      break;
    }
    case 'decke':
      for (let k = 0; k < 16; k++) v.box(-2, -0.1, -2 + k * 0.25 + 0.01, 2, 0.1, -2 + k * 0.25 + 0.24, PL);
      for (const x of [-1.9, -0.1, 1.7]) v.box(x, -0.22, -2, x + 0.2, -0.1, 2, LOG);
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
      // Palisade: angespitzte Pfähle, zwei Querlatten, Bindungen aus Fasern
      for (let i = 0; i < 9; i++) {
        const x = -2 + 0.22 + i * 0.445;
        const top = 0.9 + (i % 3) * 0.12;
        v.box(x - 0.13, -1.2, -0.13, x + 0.13, top, 0.13, LOG);
        v.box(x - 0.07, top, -0.07, x + 0.07, top + 0.14, 0.07, 'holz_oben');
        v.box(x - 0.14, 0.27, -0.14, x + 0.14, 0.33, 0.14, 'sand');
      }
      for (const y of [0.2, -0.6]) v.box(-2, y, 0.13, 2, y + 0.14, 0.21, PL);
      break;
    case 'lagerfeuer':
      // Steinkreis aus unterschiedlich grossen Steinen, Holzscheite als Zelt, Glutbett
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const sz = 0.1 + (i % 3) * 0.03;
        v.centered(Math.cos(a) * 0.68, sz, Math.sin(a) * 0.68, sz + 0.02, sz, sz, i % 4 ? 'stein' : 'kies');
      }
      v.box(-0.45, 0, -0.45, 0.45, 0.06, 0.45, 'kies');
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        for (let t = 0; t < 4; t++) {
          const rr = 0.42 - t * 0.11;
          v.centered(Math.cos(a) * rr, 0.1 + t * 0.12, Math.sin(a) * rr, 0.06, 0.06, 0.06, t % 2 ? 'rinde' : 'holz_oben');
        }
      }
      break;
    case 'werkbank':
      // Arbeitsplatte aus Bohlen, Beine mit Querstreben, Werkzeug und Steinblock darauf
      for (let k = 0; k < 4; k++) v.box(-0.9, 0.84, -0.45 + k * 0.225 + 0.005, 0.9, 0.98, -0.45 + (k + 1) * 0.225 - 0.005, PL);
      for (const [x, z] of [[0.8, 0.35], [-0.8, 0.35], [0.8, -0.35], [-0.8, -0.35]]) v.centered(x, 0.42, z, 0.06, 0.42, 0.06, LOG);
      for (const z of [0.35, -0.35]) v.box(-0.8, 0.22, z - 0.04, 0.8, 0.3, z + 0.04, LOG);
      v.box(-0.86, 0.22, -0.35, -0.74, 0.3, 0.35, LOG);
      v.box(0.3, 0.98, -0.1, 0.7, 1.18, 0.1, 'stein');
      v.box(-0.5, 0.98, 0.05, -0.1, 1.02, 0.15, 'rinde');
      v.box(-0.6, 0.98, -0.3, -0.56, 1.0, 0.0, 'erz');
      v.box(-0.64, 0.98, -0.34, -0.52, 1.06, -0.26, 'stein');
      v.box(-0.2, 0.98, -0.32, 0.1, 1.04, -0.12, 'holz_oben');
      break;
    case 'schmelzofen':
      // Ofen aus Steinquadern mit Glutöffnung, Kamin in Stufen
      v.box(-0.7, 0, -0.7, 0.7, 1.3, 0.7, 'stein');
      for (let y = 0; y < 5; y++) for (const sx of [1, -1]) v.box(sx * 0.7 - (sx > 0 ? 0 : 0.04), y * 0.26 + 0.05, -0.72, sx * 0.7 + (sx > 0 ? 0.04 : 0), y * 0.26 + 0.09, 0.72, 'kies');
      v.box(-0.75, 1.25, -0.75, 0.75, 1.4, 0.75, 'inka');
      v.box(-0.35, 1.4, -0.35, 0.35, 1.9, 0.35, 'stein');
      v.box(-0.28, 1.9, -0.28, 0.28, 2.4, 0.28, 'stein');
      v.box(-0.32, 2.4, -0.32, 0.32, 2.5, 0.32, 'inka');
      v.box(-0.3, 0.2, 0.7, 0.3, 0.75, 0.72, 'erz');
      v.box(-0.36, 0.75, 0.7, 0.36, 0.85, 0.76, 'inka');
      break;
    case 'truhe':
      v.box(-0.55, 0, -0.35, 0.55, 0.6, 0.35, PL);
      v.box(-0.57, 0.6, -0.37, 0.57, 0.75, 0.37, LOG);
      // Beschläge an den Ecken, Bänder, Schloss
      for (const x of [-0.5, 0.42]) v.box(x, 0, -0.37, x + 0.08, 0.77, 0.37, 'erz');
      for (const x of [-0.57, 0.53]) for (const z of [-0.37, 0.33]) v.box(x, 0, z, x + 0.04, 0.6, z + 0.04, 'erz');
      v.box(-0.08, 0.45, 0.35, 0.08, 0.62, 0.39, 'erz');
      v.box(-0.03, 0.49, 0.39, 0.03, 0.55, 0.4, 'stein');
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
