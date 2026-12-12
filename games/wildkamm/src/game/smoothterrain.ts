// Glattes Gelände: ein Höhennetz statt Blocksäulen, mit gemischten Bodentexturen (Gras, Waldboden, Sand, Fels,
// Schnee, Erde, Kies, Feld). Die Mischung kommt aus den Blockarten der umliegenden Säulen und aus der Steilheit:
// Steile Hänge werden zu Fels, der dreiseitig projiziert wird, damit er an Wänden nicht verzerrt.
import * as THREE from 'three';
import { tex } from './pixels.ts';

/** Kanäle der Bodenmischung, Reihenfolge wie in den Attributen splatA (0–3) und splatB (4–7) */
export const SPLAT = ['gras', 'gras2', 'sand', 'stein', 'schnee', 'erde', 'kies', 'feld'] as const;
export type SplatName = (typeof SPLAT)[number];

export interface HeightSource {
  /** Höhe an einer Gitterecke (ganze Meter ab der Weltecke) */
  corner(i: number, j: number): number;
  /** Mischkanal (0–7) der Säule i, j */
  channel(i: number, j: number): number;
  /** Weltkoordinate der Gitterecke 0 */
  half: number;
  size: number;
}

/**
 * Ein Geländestück als Netz: Kante `n` Zellen zu `step` Metern ab Gitterecke (i0, j0), dazu eine Schürze am Rand,
 * die Spalten zu Nachbarstücken anderer Feinheit verdeckt. Die Dreiecke teilen jede Zelle wie World.groundAt
 * (Diagonale von der kleinen zur grossen Ecke), damit man genau auf der sichtbaren Fläche steht.
 */
export function smoothChunk(src: HeightSource, i0: number, j0: number, n: number, step: number): THREE.BufferGeometry {
  const V = n + 1;
  const pos = new Float32Array((V * V + V * 4 * 2) * 3);
  const nor = new Float32Array(pos.length);
  const sa = new Float32Array((pos.length / 3) * 4);
  const sb = new Float32Array(sa.length);
  const idx: number[] = [];
  const H = (i: number, j: number) => src.corner(Math.min(src.size, Math.max(0, i)), Math.min(src.size, Math.max(0, j)));
  const w = new Float32Array(8);
  const splat = (i: number, j: number, o: number) => {
    // Weiche Mischung: 4 × 4 Säulen um die Ecke mit Zeltgewicht
    w.fill(0);
    let tot = 0;
    for (let b = -2; b < 2; b++)
      for (let a = -2; a < 2; a++) {
        const ci = Math.min(src.size - 1, Math.max(0, i + a)), cj = Math.min(src.size - 1, Math.max(0, j + b));
        const g = (a === -1 || a === 0 ? 2 : 1) * (b === -1 || b === 0 ? 2 : 1);
        w[src.channel(ci, cj)] += g;
        tot += g;
      }
    for (let c = 0; c < 4; c++) {
      sa[o * 4 + c] = w[c] / tot;
      sb[o * 4 + c] = w[c + 4] / tot;
    }
  };
  let o = 0;
  for (let j = 0; j < V; j++)
    for (let i = 0; i < V; i++, o++) {
      const gi = i0 + i * step, gj = j0 + j * step;
      const h = H(gi, gj);
      pos[o * 3] = gi - src.half;
      pos[o * 3 + 1] = h;
      pos[o * 3 + 2] = gj - src.half;
      const s = Math.max(1, step);
      const nx = H(gi - s, gj) - H(gi + s, gj), nz = H(gi, gj - s) - H(gi, gj + s), ny = 2 * s;
      const l = Math.hypot(nx, ny, nz);
      nor[o * 3] = nx / l;
      nor[o * 3 + 1] = ny / l;
      nor[o * 3 + 2] = nz / l;
      splat(gi, gj, o);
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = j * V + i, b = a + 1, c = a + V, d = c + 1;
      idx.push(a, d, b, a, c, d);
    }
  // Schürze: Randpunkte doppelt, 3 m tiefer, mit nach unten hängenden Flächen
  const edge = (list: number[], flip: boolean) => {
    const start = o;
    for (const v of list) {
      pos[o * 3] = pos[v * 3];
      pos[o * 3 + 1] = pos[v * 3 + 1] - 3;
      pos[o * 3 + 2] = pos[v * 3 + 2];
      nor.copyWithin(o * 3, v * 3, v * 3 + 3);
      sa.copyWithin(o * 4, v * 4, v * 4 + 4);
      sb.copyWithin(o * 4, v * 4, v * 4 + 4);
      o++;
    }
    for (let k = 0; k + 1 < list.length; k++) {
      const t0 = list[k], t1 = list[k + 1], b0 = start + k, b1 = start + k + 1;
      if (flip) idx.push(t0, b1, t1, t0, b0, b1);
      else idx.push(t0, t1, b1, t0, b1, b0);
    }
  };
  const row = (j: number) => Array.from({ length: V }, (_, i) => j * V + i);
  const colm = (i: number) => Array.from({ length: V }, (_, j) => j * V + i);
  edge(row(0), false);
  edge(row(n), true);
  edge(colm(0), true);
  edge(colm(n), false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, o * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, o * 3), 3));
  g.setAttribute('splatA', new THREE.BufferAttribute(sa.subarray(0, o * 4), 4));
  g.setAttribute('splatB', new THREE.BufferAttribute(sb.subarray(0, o * 4), 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

let material: THREE.MeshLambertMaterial | null = null;

/** Ein Material für das ganze Gelände: mischt acht Bodentexturen je Pixel */
export function splatMaterial(): THREE.MeshLambertMaterial {
  if (material) return material;
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const uni: Record<string, { value: THREE.Texture }> = {};
  for (const name of SPLAT) {
    const t = tex(name);
    uni[`tx_${name}`] = { value: t };
  }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 splatA;\nattribute vec4 splatB;\nvarying vec4 vSA;\nvarying vec4 vSB;\nvarying vec3 vWP;\nvarying vec3 vWN;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vSA = splatA; vSB = splatB;
        vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWN = normalize(mat3(modelMatrix) * objectNormal);`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vSA;
        varying vec4 vSB;
        varying vec3 vWP;
        varying vec3 vWN;
        ${SPLAT.map((n) => `uniform sampler2D tx_${n};`).join('\n')}
        float hashT(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noiseT(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hashT(i), hashT(i + vec2(1, 0)), f.x), mix(hashT(i + vec2(0, 1)), hashT(i + vec2(1, 1)), f.x), f.y);
        }
        // Kachel ohne die dunklen Blockränder der Textur (je 4 von 256 Pixeln), Ableitungen vom stetigen uv
        vec3 tile(sampler2D t, vec2 uv) {
          vec2 gx = dFdx(uv), gy = dFdy(uv);
          vec2 u = fract(uv) * (248.0 / 256.0) + 4.0 / 256.0;
          return textureGrad(t, u, gx * 0.97, gy * 0.97).rgb;
        }
        // Zwei Massstäbe übereinander, gegeneinander gedreht: keine sichtbare Wiederholung
        vec3 layer(sampler2D t, vec2 p) {
          vec3 a = tile(t, p * 0.5);
          vec3 b = tile(t, mat2(0.8, -0.6, 0.6, 0.8) * p * 0.17 + 0.37);
          return mix(a, b, 0.4);
        }`
      )
      .replace(
        '#include <map_fragment>',
        `{
          vec2 p = vWP.xz;
          vec3 n = normalize(vWN);
          // Steigung (Höhe je Meter) und grossflächiges Rauschen für unregelmässige Grenzen
          float sl = sqrt(max(0.0, 1.0 - n.y * n.y)) / max(n.y, 0.05);
          float nb = noiseT(p * 0.045) - 0.5;
          vec4 A = vSA, B = vSB;
          // Fels nach Steigung schon ab 0.42, voll ab 0.75 (sonst lesen sich Berge nicht als Berge), ausser Sand am Ufer
          float rock = smoothstep(0.42, 0.75, sl + 0.25 * nb) * (1.0 - A.z * 0.7);
          // Schmaler Erdsaum am Übergang Wiese–Fels
          float dirt = smoothstep(0.3, 0.42, sl + 0.25 * nb) * (1.0 - smoothstep(0.42, 0.6, sl + 0.25 * nb)) * (1.0 - A.z) * 0.8;
          A *= 1.0 - rock; B *= 1.0 - rock; A.w += rock;
          float keep = 1.0 - dirt;
          A.xyz *= keep; B.xzw *= keep; B.y = B.y * keep + dirt * (1.0 - rock);
          // Schnee nur oben und nur auf flacheren Stellen
          B.x *= 1.0 - smoothstep(0.9, 1.4, sl);
          // Ränder der Flächen leicht ausfransen
          float fr = noiseT(p * 0.35) - 0.5;
          vec3 col = vec3(0.0);
          float sum = 0.0;
          #define ADD(wt, name) if (wt > 0.004) { float ww = max(0.0, wt + fr * 0.35 * wt * (1.0 - wt) * 4.0); col += layer(name, p) * ww; sum += ww; }
          ADD(A.x, tx_gras)
          ADD(A.y, tx_gras2)
          ADD(A.z, tx_sand)
          ADD(B.x, tx_schnee)
          ADD(B.y, tx_erde)
          ADD(B.z, tx_kies)
          ADD(B.w, tx_feld)
          if (A.w > 0.004) {
            // Fels dreiseitig projiziert
            vec3 bw = pow(abs(n), vec3(4.0)); bw /= dot(bw, vec3(1.0));
            vec3 r = layer(tx_stein, vWP.zy) * bw.x + layer(tx_stein, p) * bw.y + layer(tx_stein, vWP.xy) * bw.z;
            col += r * A.w; sum += A.w;
          }
          col /= max(sum, 1e-3);
          // Grossflächige Farbwelle gegen Eintönigkeit
          float mac = noiseT(p * 0.02) * 0.6 + noiseT(p * 0.07) * 0.4;
          col *= 0.86 + mac * 0.26;
          diffuseColor.rgb *= col;
        }`
      );
  };
  m.customProgramCacheKey = () => 'wildkamm-splat-2';
  material = m;
  return m;
}
