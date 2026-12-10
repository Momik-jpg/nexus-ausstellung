// Eigene Pixel-Texturen für den Blockstil, alle im Code gezeichnet: keine fremden Bilder.
// Gelände: 64 × 64 Pixel pro 1-m-Block, Bäume und Bauteile: 32 × 32 pro 0,5-m-Block (überall 64 Pixel pro Meter).
// Jede Textur hat neben der Farbe einen Höhenkanal; daraus entsteht eine Reliefkarte (Normal Map), damit Fugen,
// Kiesel, Rinde und Halme im Licht plastisch wirken. Scharf gefiltert (NearestFilter) und kachelbar.
import * as THREE from 'three';
import { rng } from '../logic/rng.ts';

/** Gelände (1-m-Block) */
const T = 64;
/** Feine Blöcke (0,5 m: Bäume, Bauteile, Felsen) */
const P = 32;
/** Kleine Sprites und Hilfstexturen */
const N = 16;

type Px = (x: number, y: number, c: number, a?: number, h?: number) => void;
type Paint = (px: Px, r: () => number, S: number) => void;

type Baked = { tex: THREE.CanvasTexture; hgt: Float32Array; alpha: Uint8ClampedArray; size: number };
const cache = new Map<string, Baked>();

function seedOf(name: string): number {
  let seed = 0;
  for (const ch of name) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  return seed;
}

/**
 * Zeichnet eine Textur in einen Puffer. `px` setzt Farbe (mit Deckkraft) und optional eine Höhe 0..1;
 * ohne Höhe gilt die Helligkeit als Höhe. Koordinaten werden gekachelt (umlaufend).
 */
function bake(name: string, paint: Paint, transparent: boolean, S: number): Baked {
  const hit = cache.get(name);
  if (hit) return hit;
  const rgba = new Uint8ClampedArray(S * S * 4);
  const hgt = new Float32Array(S * S).fill(NaN);
  if (!transparent) for (let i = 0; i < S * S; i++) rgba[i * 4 + 3] = 255;
  const px: Px = (x, y, c, a = 1, h) => {
    x = ((Math.round(x) % S) + S) % S;
    y = ((Math.round(y) % S) + S) % S;
    const i = (y * S + x) * 4;
    const cr = (c >> 16) & 255, cg = (c >> 8) & 255, cb = c & 255;
    if (a >= 1 || rgba[i + 3] === 0) {
      rgba[i] = cr;
      rgba[i + 1] = cg;
      rgba[i + 2] = cb;
      rgba[i + 3] = transparent && rgba[i + 3] === 0 ? Math.round(255 * Math.min(1, a >= 0.5 ? 1 : a)) : 255;
    } else {
      rgba[i] += (cr - rgba[i]) * a;
      rgba[i + 1] += (cg - rgba[i + 1]) * a;
      rgba[i + 2] += (cb - rgba[i + 2]) * a;
    }
    if (h !== undefined) hgt[y * S + x] = a >= 1 || Number.isNaN(hgt[y * S + x]) ? h : hgt[y * S + x] + (h - hgt[y * S + x]) * a;
  };
  paint(px, rng(seedOf(name)), S);
  const alpha = new Uint8ClampedArray(S * S);
  for (let i = 0; i < S * S; i++) {
    alpha[i] = rgba[i * 4 + 3];
    if (Number.isNaN(hgt[i])) hgt[i] = (rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.55 + rgba[i * 4 + 2] * 0.15) / 255;
  }
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  cv.getContext('2d')!.putImageData(new ImageData(rgba, S, S), 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const b = { tex: t, hgt, alpha, size: S };
  cache.set(name, b);
  return b;
}

function make(name: string, paint: Paint, transparent = false, size = N): THREE.CanvasTexture {
  return bake(name, paint, transparent, size).tex;
}

// ---------------------------------------------------------------------------------------------
// Werkzeuge

/** 4 × 4-Bayer-Matrix für geordnetes Dithering (sauberer Pixelverlauf statt Rauschen) */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Farbe aus einer Palette (dunkel → hell) mit Dithering zwischen den Stufen */
function dith(pal: number[], t: number, x: number, y: number, amt = 0.9): number {
  const b = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * amt;
  const i = Math.max(0, Math.min(pal.length - 1, Math.floor(t * pal.length + b)));
  return pal[i];
}

/** Farbe aus einer Palette ohne Dithering */
function rampC(pal: number[], t: number): number {
  return pal[Math.max(0, Math.min(pal.length - 1, Math.floor(t * pal.length)))];
}

/** Helligkeit eines Farbwerts ändern */
function shadeC(c: number, k: number): number {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
}

/** Zwei Farben mischen */
function mixC(a: number, b: number, t: number): number {
  const m = (s: number) => Math.round(((a >> s) & 255) + ((((b >> s) & 255) - ((a >> s) & 255)) * t));
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

/** Kachelbares Wertrauschen (0..1) mit `cx` × `cy` Zellen über die Textur */
function tileNoise(r: () => number, S: number, cx: number, cy = cx): (x: number, y: number) => number {
  const g = Array.from({ length: cx * cy }, () => r());
  const at = (i: number, j: number) => g[(((j % cy) + cy) % cy) * cx + (((i % cx) + cx) % cx)];
  return (x, y) => {
    const fx = (x / S) * cx;
    const fy = (y / S) * cy;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const u = fx - i;
    const v = fy - j;
    const su = u * u * (3 - 2 * u);
    const sv = v * v * (3 - 2 * v);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * su;
    const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * su;
    return a + (b - a) * sv;
  };
}

/** Mehrstufiges Rauschen: grosse Flecken, mittlere Büschel, feine Körnung */
function fbm(r: () => number, S: number, sx = 1, sy = 1): (x: number, y: number) => number {
  const a = tileNoise(r, S, 2 * sx, 2 * sy);
  const b = tileNoise(r, S, 4 * sx, 4 * sy);
  const c = tileNoise(r, S, 8 * sx, 8 * sy);
  const d = tileNoise(r, S, 16 * sx, 16 * sy);
  return (x, y) => a(x, y) * 0.34 + b(x, y) * 0.3 + c(x, y) * 0.22 + d(x, y) * 0.14;
}

type Voro = { id: Int16Array; f1: Float32Array; f2: Float32Array; dx: Float32Array; dy: Float32Array; pts: [number, number][] };

/** Kachelbares Voronoi-Muster: nächste Zelle, Abstände zur ersten und zweiten Zelle, Lage zur Zellmitte */
function voronoi(r: () => number, S: number, cells: number, sx = 1, sy = 1): Voro {
  const pts: [number, number][] = [];
  for (let i = 0; i < cells; i++) pts.push([r() * S, r() * S]);
  const id = new Int16Array(S * S);
  const f1 = new Float32Array(S * S);
  const f2 = new Float32Array(S * S);
  const dx = new Float32Array(S * S);
  const dy = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let best = 1e9;
      let second = 1e9;
      let bi = 0;
      let bx = 0;
      let by = 0;
      for (let i = 0; i < cells; i++)
        for (const ox of [-S, 0, S])
          for (const oy of [-S, 0, S]) {
            const ddx = (x + 0.5 - pts[i][0] - ox) * sx;
            const ddy = (y + 0.5 - pts[i][1] - oy) * sy;
            const d = Math.hypot(ddx, ddy);
            if (d < best) {
              second = best;
              best = d;
              bi = i;
              bx = ddx;
              by = ddy;
            } else if (d < second) second = d;
          }
      const k = y * S + x;
      id[k] = bi;
      f1[k] = best;
      f2[k] = second;
      dx[k] = bx;
      dy[k] = by;
    }
  return { id, f1, f2, dx, dy, pts };
}

/** Kleiner Kiesel: oben links Licht, unten rechts Schatten, darunter ein Schlagschatten */
function pebble(px: Px, x: number, y: number, w: number, h: number, pal: number[], hBase = 0.75): void {
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const corner = (i === 0 || i === w - 1) && (j === 0 || j === h - 1) && w > 2 && h > 2;
      if (corner) continue;
      const t = 0.75 - (i / Math.max(1, w - 1)) * 0.3 - (j / Math.max(1, h - 1)) * 0.45;
      px(x + i, y + j, rampC(pal, t), 1, hBase + (1 - Math.abs(j - h / 2) / h) * 0.2);
    }
  for (let i = 1; i <= w; i++) px(x + i, y + h, shadeC(pal[0], 0.7), 0.6, hBase - 0.4);
}

/** Wurzel oder Riss: kurzer, zufällig geknickter Strich */
function crack(px: Px, r: () => number, x: number, y: number, len: number, c: number, h = 0, dirX = 0, dirY = 1, light?: number): void {
  for (let s = 0; s < len; s++) {
    px(x, y, c, 1, h);
    if (light !== undefined) px(x + 1, y, light, 0.6);
    const roll = r();
    if (roll < 0.3) x += dirY !== 0 ? (r() < 0.5 ? 1 : -1) : dirX;
    else if (roll < 0.45) y += dirX !== 0 ? (r() < 0.5 ? 1 : -1) : dirY;
    x += dirX;
    y += dirY;
  }
}

/** Sehr leichte Kantenschattierung, damit einzelne Blöcke auf grossen Flächen lesbar bleiben */
function edge(x: number, y: number, S: number, c: number, k = 1): number {
  if (x === 0 || y === 0) return shadeC(c, 1 + 0.05 * k);
  if (x === S - 1 || y === S - 1) return shadeC(c, 1 - 0.08 * k);
  return c;
}

// ---------------------------------------------------------------------------------------------
// Paletten (dunkel → hell; dunkle Töne kühler, helle wärmer)

const GRAS = [0x24481c, 0x2e5a20, 0x3a6c24, 0x467e2a, 0x548f30, 0x63a036, 0x74b03e, 0x88c04a];
const GRAS2 = [0x163616, 0x1d4419, 0x24521c, 0x2c6020, 0x356e26, 0x3f7c2c, 0x4b8a34, 0x5a983e];
const ERDE = [0x33231a, 0x40291c, 0x4d3220, 0x5a3c26, 0x67462c, 0x745034, 0x825c3e];
const SAND = [0xb89a64, 0xc4a670, 0xcfb27c, 0xd8bd88, 0xe1c895, 0xe9d3a4, 0xf0dcb2];
const STEIN = [0x48494e, 0x55565a, 0x626366, 0x707171, 0x7e7e7c, 0x8c8b87, 0x9a9892, 0xa8a59e];
const SCHNEE = [0xa9b9d2, 0xbac8de, 0xcad6e8, 0xd8e2f0, 0xe5edf6, 0xf0f5fa, 0xfbfdff];
const KALK = [0x9e8f6c, 0xae9f7a, 0xbcad86, 0xc8b992, 0xd2c49e, 0xdccfab, 0xe5d9b8];
const RINDE = [0x2a1c12, 0x362417, 0x432d1c, 0x503722, 0x5d4128, 0x6a4b2f, 0x795737];
const HOLZ = [0x5e3f24, 0x6e4b2c, 0x7c5733, 0x8a633b, 0x987044, 0xa57c4d, 0xb28957];
const KIESEL = [0x5a554c, 0x7a7468, 0x948d7e, 0xaaa392];

// ---------------------------------------------------------------------------------------------
// Maler der einzelnen Flächen (für zusammengesetzte Texturen wiederverwendbar)

function paintGrassTop(pal: number[], blades: number, flowers: boolean): Paint {
  return (px, r, S) => {
    const n = fbm(r, S);
    const tuft = tileNoise(r, S, 8);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const t = (n(x, y) - 0.5) * 1.5 + (tuft(x, y) - 0.5) * 0.5 + 0.4;
        px(x, y, edge(x, y, S, dith(pal, t, x, y), 0.6), 1, 0.3 + t * 0.3);
      }
    // Halme: kurze Striche mit hellerer Spitze und Schatten am Fuss
    for (let k = 0; k < blades; k++) {
      const x = Math.floor(r() * S);
      const y = Math.floor(r() * S);
      const base = Math.max(1, Math.floor(((n(x, y) - 0.5) * 1.5 + 0.4) * pal.length));
      const len = 2 + Math.floor(r() * 3);
      const lean = r() < 0.5 ? 0 : r() < 0.5 ? 1 : -1;
      px(x, y + 1, pal[0], 0.9, 0.1);
      px(x + 1, y + 1, pal[Math.max(0, base - 2)], 0.6, 0.15);
      for (let i = 0; i < len; i++) {
        const c = pal[Math.min(pal.length - 1, base + 2 + (i === len - 1 ? 2 : 0))];
        px(x + (i >= 2 ? lean : 0), y - i, c, 1, 0.65 + i * 0.1);
      }
    }
    // Kleeblätter
    for (let k = 0; k < 5; k++) {
      const x = Math.floor(r() * S);
      const y = Math.floor(r() * S);
      const c = pal[Math.min(pal.length - 1, 5)];
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) px(x + a, y + b, a === 0 && b === 0 ? pal[3] : c, 1, 0.7);
    }
    if (flowers)
      for (let k = 0; k < 4; k++) {
        const x = Math.floor(r() * S);
        const y = Math.floor(r() * S);
        const c = [0xf4e27a, 0xf8f4ec, 0xe8a4c8][k % 3];
        px(x, y, c, 1, 0.9);
        px(x + 1, y, shadeC(c, 0.85), 1, 0.85);
        px(x, y + 1, pal[1], 1, 0.2);
      }
  };
}

function paintSoil(stones: number, roots: number): Paint {
  return (px, r, S) => {
    const n = fbm(r, S);
    const v = voronoi(r, S, 34);
    const tone = Array.from({ length: 34 }, () => r() * 0.2 - 0.1);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const k = y * S + x;
        const gap = v.f2[k] - v.f1[k];
        let t = n(x, y) * 0.9 + tone[v.id[k]];
        let h = 0.45 + t * 0.3;
        if (gap < 0.8 && n(x, y) < 0.55) {
          t -= 0.22;
          h = 0.15;
        } else if (gap < 2.2 && v.dy[k] > 0) t -= 0.07;
        else if (gap < 2.2) t += 0.07;
        px(x, y, edge(x, y, S, dith(ERDE, t, x, y)), 1, h);
      }
    for (let i = 0; i < roots; i++) crack(px, r, Math.floor(r() * S), Math.floor(r() * S), 6 + Math.floor(r() * 10), 0x2a1a10, 0.2, r() < 0.5 ? 1 : -1, 0, 0x8a6a48);
    for (let i = 0; i < stones; i++) pebble(px, Math.floor(r() * S), Math.floor(r() * S), 2 + Math.floor(r() * 3), 2 + Math.floor(r() * 2), KIESEL);
  };
}

function paintStone(plates: number, lichen: boolean): Paint {
  return (px, r, S) => {
    const n = fbm(r, S);
    const v = voronoi(r, S, plates, 1, 1.35);
    const tone = Array.from({ length: plates }, () => r() * 0.3 - 0.12);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const k = y * S + x;
        const gap = v.f2[k] - v.f1[k];
        const strata = Math.sin(((y * 3) / S) * Math.PI * 2 + n(x, y) * 5) * 0.06;
        let t = n(x, y) * 0.7 + tone[v.id[k]] + strata + 0.12;
        let h = 0.5 + Math.min(gap, 6) / 6 * 0.4 + n(x, y) * 0.1;
        if (gap < 1.1) {
          t = 0.02;
          h = 0;
        } else if (gap < 2.4) {
          // Plattenkante: oben links Licht, unten rechts Schatten
          t += v.dx[k] + v.dy[k] < 0 ? 0.16 : -0.14;
        }
        px(x, y, edge(x, y, S, dith(STEIN, t, x, y)), 1, h);
      }
    for (let i = 0; i < S / 12; i++) crack(px, r, Math.floor(r() * S), Math.floor(r() * S), 4 + Math.floor(r() * 7), 0x3c3d41, 0.05, 0, 1, 0xb0aea6);
    if (lichen)
      for (let i = 0; i < 6; i++) {
        const cx = Math.floor(r() * S);
        const cy = Math.floor(r() * S);
        const c = [0x8e9e64, 0xa4ae72, 0xc0a258][i % 3];
        for (let k = 0; k < 9; k++) px(cx + Math.floor(r() * 4) - 1, cy + Math.floor(r() * 3) - 1, k % 3 ? c : shadeC(c, 0.8), 0.85, 0.75);
      }
  };
}

/** Überhang (Gras, Schnee) über einer Seitenfläche: unregelmässige Kante mit Tropfen und Schattenlinie */
function overhang(pal: number[], depth: number, under: Paint, blades = true): Paint {
  return (px, r, S) => {
    under(px, rng(seedOf('unter' + depth)), S);
    const n = fbm(r, S);
    const e: number[] = [];
    let cur = depth;
    for (let x = 0; x < S; x++) {
      cur += Math.floor(r() * 3) - 1;
      cur = Math.max(depth - 3, Math.min(depth + 3, cur));
      e.push(cur);
    }
    // nahtlos: Ende an Anfang angleichen
    for (let x = S - 4; x < S; x++) e[x] = Math.round(e[x] + (e[0] - e[x]) * ((x - (S - 4)) / 4));
    // Tropfen
    for (let k = 0; k < 6; k++) {
      const x = Math.floor(r() * (S - 3));
      const d = 3 + Math.floor(r() * 7);
      e[x] += d - 2;
      e[x + 1] += d;
      if (r() < 0.6) e[x + 2] += d - 3;
    }
    for (let x = 0; x < S; x++) {
      for (let y = 0; y < e[x]; y++) {
        const t = n(x, y) * 0.7 + 0.32 - (y / e[x]) * 0.22;
        px(x, y, edge(x, y, S, dith(pal, t, x, y), 0.6), 1, 0.8 - y / S);
      }
      // Halmspitzen und Schattenlinie unter der Kante
      if (blades && r() < 0.35) px(x, e[x], pal[1], 1, 0.6);
      px(x, e[x] + (blades && r() < 0.35 ? 1 : 0), 0x1e140c, 0.55, 0.05);
      px(x, e[x] + 1, 0x1e140c, 0.25);
    }
    if (blades)
      for (let k = 0; k < S; k++) {
        const x = Math.floor(r() * S);
        const y = Math.floor(r() * Math.max(1, e[x] - 1));
        px(x, y, pal[Math.min(pal.length - 1, 5 + (k % 3))], 1, 0.9);
      }
  };
}

/** Blätterdach: viele kleine Blätter in drei Lagen, dazwischen Lücken (durchsichtig) */
function paintLeaves(pal: number[], count: number, holes = true): Paint {
  return (px, r, S) => {
    const n = fbm(r, S);
    // Grund: dunkles Blattwerk mit Lücken
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const t = n(x, y);
        if (holes && t < 0.32 && x > 0 && y > 0 && x < S - 1 && y < S - 1) continue;
        px(x, y, dith(pal, t * 0.35, x, y), 1, 0.2);
      }
    // Blätter: kleine Rauten, Licht oben links
    for (let layer = 0; layer < 3; layer++)
      for (let k = 0; k < count; k++) {
        const x = Math.floor(r() * S);
        const y = Math.floor(r() * S);
        const base = 1 + layer * 2 + (r() < 0.4 ? 1 : 0);
        const big = r() < 0.5;
        const shape = big ? [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1], [1, 1], [-1, -1]] : [[0, 0], [1, 0], [0, 1], [1, 1]];
        for (const [a, b] of shape) {
          const lit = a + b < 0 ? 1 : a + b > 0 ? -1 : 0;
          px(x + a, y + b, pal[Math.max(0, Math.min(pal.length - 1, base + lit))], 1, 0.4 + layer * 0.2 + (lit + 1) * 0.05);
        }
      }
  };
}

// ---------------------------------------------------------------------------------------------

/** Wie stark das Relief je Textur wirkt (Normal-Map-Stärke) */
const BUMP: Record<string, number> = {
  gras: 1.6, gras2: 1.6, gras_seite: 2.2, gras2_seite: 2.2, erde: 2.4, sand: 1.4, kies: 3.2, stein: 3, schnee: 0.9, schnee_seite: 2,
  feld: 2.6, kalk: 2.6, glyphe: 2, rot: 1.4, inka: 3, rinde: 3, holz_oben: 2, laub: 2.2, laub2: 2.2, nadel: 2.2, beeren: 2,
  erz: 3, palmstamm: 2.6, palmblatt: 1.5, bluete: 2, ziegel: 2.6, ziegel_seite: 2.6, planke: 2.4
};

/** Blocktexturen nach Name */
export function tex(name: string): THREE.CanvasTexture {
  switch (name) {
    case 'gras':
      return make(name, paintGrassTop(GRAS, 260, true), false, T);
    case 'gras2':
      return make(name, paintGrassTop(GRAS2, 300, false), false, T);
    case 'erde':
      return make(name, paintSoil(10, 3), false, T);
    case 'gras_seite':
      return make(name, overhang(GRAS, 12, paintSoil(8, 4)), false, T);
    case 'gras2_seite':
      return make(name, overhang(GRAS2, 13, paintSoil(8, 5)), false, T);
    case 'sand':
      return make(name, (px, r, S) => {
        const n = fbm(r, S);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            // Windrippel (kachelbar, schräg)
            const w = Math.sin(((3 * x + 1 * y) / S) * Math.PI * 2 + n(x, y) * 6) * (0.4 + n(x, y));
            const t = n(x, y) * 0.75 + 0.15 + w * 0.06;
            px(x, y, edge(x, y, S, dith(SAND, t, x, y), 0.5), 1, 0.45 + w * 0.2 + n(x, y) * 0.2);
          }
        for (let i = 0; i < 50; i++) px(Math.floor(r() * S), Math.floor(r() * S), r() < 0.55 ? 0xc2a674 : 0xfff2d4, 1);
        for (let i = 0; i < 3; i++) pebble(px, Math.floor(r() * S), Math.floor(r() * S), 2 + Math.floor(r() * 2), 2, KIESEL);
        // Muschelsplitter
        for (let i = 0; i < 2; i++) {
          const x = Math.floor(r() * S);
          const y = Math.floor(r() * S);
          px(x, y, 0xf6e2d8, 1, 0.9);
          px(x + 1, y, 0xe8c4b4, 1, 0.85);
          px(x, y + 1, 0xd8b0a0, 1, 0.8);
        }
      }, false, T);
    case 'kies':
      return make(name, (px, r, S) => {
        const v = voronoi(r, S, 70);
        const tone = Array.from({ length: 70 }, () => r());
        const warm = Array.from({ length: 70 }, () => r() < 0.3);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const k = y * S + x;
            const gap = v.f2[k] - v.f1[k];
            const pal = warm[v.id[k]] ? [0x5e5244, 0x7a6c58, 0x948468, 0xaa9a7c, 0xbcae92] : STEIN;
            let t = tone[v.id[k]] * 0.7 + 0.2 - (v.dx[k] + v.dy[k]) * 0.04;
            if (gap < 1.3) {
              px(x, y, 0x2e2b26, 1, 0);
              continue;
            }
            if (gap < 2.2) t += v.dx[k] + v.dy[k] < 0 ? 0.15 : -0.2;
            px(x, y, dith(pal, t, x, y), 1, 0.3 + Math.min(gap, 5) / 5 * 0.7);
          }
      }, false, T);
    case 'stein':
      return make(name, paintStone(9, true), false, T);
    case 'schnee':
      return make(name, (px, r, S) => {
        const n = fbm(r, S);
        const drift = tileNoise(r, S, 3, 2);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const t = n(x, y) * 0.55 + drift(x, y) * 0.35 + 0.15;
            px(x, y, edge(x, y, S, dith(SCHNEE, t, x, y), 0.6), 1, t);
          }
        for (let i = 0; i < 40; i++) px(Math.floor(r() * S), Math.floor(r() * S), 0xffffff, 1, 0.9);
        for (let i = 0; i < 10; i++) px(Math.floor(r() * S), Math.floor(r() * S), 0xcfe6ff, 1, 0.9);
      }, false, T);
    case 'schnee_seite':
      return make(name, overhang(SCHNEE.slice(2), 14, paintStone(8, false), false), false, T);
    case 'feld':
      // Ackerboden: Dämme mit Licht, Furchen im Schatten, junge Triebe auf den Dämmen
      return make(name, (px, r, S) => {
        const n = fbm(r, S);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const ph = ((y + Math.round(n(x, y) * 2)) % 16) / 16;
            const ridge = Math.sin(ph * Math.PI * 2);
            const t = 0.42 + ridge * 0.3 + n(x, y) * 0.25;
            px(x, y, edge(x, y, S, dith(ERDE, t, x, y)), 1, 0.5 + ridge * 0.45);
          }
        for (let row = 0; row < 4; row++)
          for (let k = 0; k < 7; k++) {
            const x = Math.floor(r() * S);
            const y = row * 16 + 3;
            px(x, y, 0x6aa83a, 1, 0.9);
            px(x - 1, y - 1, 0x84c04a, 1, 0.95);
            px(x + 1, y - 1, 0x5a9832, 1, 0.95);
            px(x, y + 1, 0x3a5a20, 1, 0.6);
          }
      }, false, T);
    case 'kalk':
      // Kalkstein-Quader im Verband (Pyramiden): Fugen, abgeschlagene Ecken, Regenspuren, Moos in den Fugen
      return make(name, (px, r, S) => {
        const n = fbm(r, S);
        const tone = Array.from({ length: 16 }, () => r() * 0.22 - 0.1);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const row = Math.floor(y / 16);
            const off = row % 2 ? 16 : 0;
            const u = (x + off) % 32;
            const v = y % 16;
            const blk = row * 2 + Math.floor(((x + off) % S) / 32);
            let t = n(x, y) * 0.7 + 0.2 + tone[blk % 16];
            let h = 0.6 + n(x, y) * 0.3;
            if (v === 15 || u === 31) {
              t = 0.02;
              h = 0;
            } else if (v === 0 || u === 0) t += 0.14;
            else if (v === 14 || u === 30) t -= 0.14;
            // abgeschlagene Ecken
            const cu = Math.min(u, 30 - u);
            const cv = Math.min(v, 14 - v);
            if (cu + cv < 2 + ((blk * 7) % 3)) {
              t -= 0.25;
              h = 0.25;
            }
            px(x, y, dith(KALK, t, x, y), 1, h);
          }
        // Regenspuren
        for (let k = 0; k < 10; k++) {
          const x = Math.floor(r() * S);
          const y0 = Math.floor(r() * 4) * 16 + 1;
          const len = 4 + Math.floor(r() * 9);
          for (let y = 0; y < len; y++) px(x, y0 + y, 0x7a6e56, 0.35 * (1 - y / len));
        }
        // Moos in den Fugen
        for (let k = 0; k < 7; k++) {
          const x = Math.floor(r() * S);
          const y = Math.floor(r() * 4) * 16 + 15;
          for (let i = 0; i < 3 + Math.floor(r() * 4); i++) px(x + i, y - (r() < 0.4 ? 1 : 0), i % 2 ? 0x5a7a34 : 0x6e8e3c, 1, 0.5);
        }
      }, false, T);
    case 'glyphe':
      // Fries mit eigenem Stufenmuster in Rot und Türkis auf Kalkstein, Farbe leicht abgeblättert
      return make(name, (px, r, S) => {
        const n = fbm(r, S);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            let c = dith(KALK, n(x, y) * 0.7 + 0.25, x, y);
            let h = 0.6;
            if (y < 2 || y >= S - 2) {
              c = 0x7e7058;
              h = 0.1;
            } else if (y < 6 || y >= S - 6) {
              c = dith(KALK, n(x, y) * 0.5 + 0.45, x, y);
              h = 0.8;
            } else {
              const u = Math.floor(x / 2) % 16;
              const v = Math.floor((y - 6) / 2);
              const tri = u < 8 ? u : 15 - u;
              const step = Math.floor(tri / 2) * 3 + 2;
              let col = 0xc9a24a;
              if (v <= step && v >= step - 2) col = 0x1f9e96;
              else if (v > step) col = 0xa8362a;
              h = col === 0x1f9e96 ? 0.75 : col === 0xa8362a ? 0.5 : 0.6;
              c = n(x, y) > 0.72 ? dith(KALK, 0.5, x, y) : mixC(col, 0x000000, (1 - n(x, y)) * 0.25);
            }
            px(x, y, c, 1, h);
          }
      }, false, T);
    case 'rot':
      return make(name, (px, r, S) => {
        const n = fbm(r, S);
        const pal = [0x6e1e16, 0x82261c, 0x962e22, 0xa83628, 0xb8402e, 0xc44c38];
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const t = n(x, y);
            if (t > 0.78) px(x, y, dith(KALK, t - 0.3, x, y), 1, 0.3);
            else px(x, y, edge(x, y, S, dith(pal, t * 1.1, x, y)), 1, 0.6);
          }
        for (let i = 0; i < 4; i++) crack(px, r, Math.floor(r() * S), Math.floor(r() * S), 5 + Math.floor(r() * 8), 0x4a140e, 0.1);
      }, false, T);
    case 'inka':
      // Fugenlos gesetzte, unregelmässige Steine mit gewölbten Flächen (Ruinen)
      return make(name, (px, r, S) => {
        const n = fbm(r, S);
        const v = voronoi(r, S, 11, 1, 1.15);
        const tone = Array.from({ length: 11 }, () => r() * 0.35);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const k = y * S + x;
            const gap = v.f2[k] - v.f1[k];
            const bulge = Math.min(1, gap / 7);
            let t = tone[v.id[k]] + n(x, y) * 0.45 + 0.1 + bulge * 0.12;
            if (gap < 1) {
              px(x, y, 0x2e2c28, 1, 0);
              continue;
            }
            if (gap < 3.2) t += v.dx[k] + v.dy[k] < 0 ? 0.1 : -0.16;
            px(x, y, dith(STEIN.map((c) => mixC(c, 0x9a8a6a, 0.22)), t, x, y), 1, 0.2 + bulge * 0.8);
          }
        for (let i = 0; i < 5; i++) {
          const x = Math.floor(r() * S);
          const y = Math.floor(r() * S);
          for (let k = 0; k < 6; k++) px(x + Math.floor(r() * 3), y + Math.floor(r() * 3), k % 2 ? 0x5a7038 : 0x6c843e, 0.9, 0.6);
        }
      }, false, T);
    case 'rinde':
      // Rinde: senkrechte Rippen mit durchgehenden, leicht wellenden Furchen, Licht an der linken Rippenkante
      return make(name, (px, r, S) => {
        const fine = fbm(r, S, 2, 0.5);
        const wob = tileNoise(r, S, 1, 4);
        const cols = 4;
        const shift = Array.from({ length: cols }, () => Math.floor(r() * 3));
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const xx = x + (wob(x, y) - 0.5) * 5;
            const ci = ((Math.floor(xx / (S / cols)) % cols) + cols) % cols;
            const u = (((xx + shift[ci]) % (S / cols)) + S / cols) % (S / cols);
            const w = S / cols;
            let t = 0.4 + fine(x, y) * 0.45;
            let h = 0.4 + Math.sin((u / w) * Math.PI) * 0.6;
            if (u < 1.4) {
              t = 0.02;
              h = 0;
            } else if (u < 2.6) t += 0.22;
            else if (u > w - 1.6) t -= 0.18;
            // waagrechte Querrisse
            if ((y * 7 + ci * 13) % 19 === 0 && u > 2 && u < w - 2) {
              t -= 0.3;
              h = 0.2;
            }
            px(x, y, dith(RINDE, t, x, y), 1, h);
          }
        for (let k = 0; k < 3; k++) {
          const x = Math.floor(r() * S);
          const y = Math.floor(r() * S);
          for (let i = 0; i < 5; i++) px(x + Math.floor(r() * 3), y + Math.floor(r() * 3), i % 2 ? 0x4a6a2a : 0x5e7e32, 0.85, 0.7);
        }
      }, false, P);
    case 'holz_oben':
      // Schnittfläche: Jahresringe, Kernriss, Rindenrand
      return make(name, (px, r, S) => {
        const n = fbm(r, S);
        const c0 = (S - 1) / 2;
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const d = Math.hypot(x - c0, y - c0) + n(x, y) * 1.6;
            const rim = Math.max(Math.abs(x - c0), Math.abs(y - c0));
            if (rim > S / 2 - 2.5) {
              px(x, y, dith(RINDE, n(x, y) * 0.6 + 0.1, x, y), 1, 0.4);
              continue;
            }
            const ring = (d / 2.4) % 1;
            const t = 0.55 + (ring < 0.3 ? -0.22 : 0.1) - d / S * 0.3 + n(x, y) * 0.2;
            px(x, y, dith(HOLZ, t, x, y), 1, ring < 0.3 ? 0.4 : 0.6);
          }
        crack(px, r, Math.round(c0), Math.round(c0), 9, 0x3a2414, 0.1, 1, 0);
      }, false, P);
    case 'laub':
      return make(name, paintLeaves([0x0f2c12, 0x163c18, 0x1e4c1e, 0x275e24, 0x31702a, 0x3c8232, 0x4a943a, 0x5aa646], 70), true, P);
    case 'laub2':
      return make(name, (px, r, S) => {
        paintLeaves([0x24400f, 0x2e5214, 0x3a641a, 0x467620, 0x548826, 0x62982c, 0x72a834, 0x84b63e], 70)(px, r, S);
        for (let i = 0; i < 8; i++) {
          const x = Math.floor(r() * S);
          const y = Math.floor(r() * S);
          px(x, y, 0xf6dc5a, 1, 1);
          px(x + 1, y, 0xe0b838, 1, 0.95);
          px(x, y + 1, 0xc89a28, 1, 0.9);
          px(x + 1, y + 1, 0xb08420, 1, 0.85);
        }
      }, true, P);
    case 'nadel':
      // Nadelbüschel: schräge Striche in zwei Richtungen mit hellen Spitzen
      return make(name, (px, r, S) => {
        const pal = [0x0c2418, 0x123020, 0x183c28, 0x1f4a30, 0x285a3a, 0x316a44, 0x3c7a4e];
        const n = fbm(r, S);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            if (n(x, y) < 0.3 && x > 0 && y > 0 && x < S - 1 && y < S - 1) continue;
            px(x, y, dith(pal, n(x, y) * 0.4, x, y), 1, 0.2);
          }
        for (let k = 0; k < 90; k++) {
          const x = Math.floor(r() * S);
          const y = Math.floor(r() * S);
          const d = r() < 0.5 ? 1 : -1;
          const len = 3 + Math.floor(r() * 3);
          const base = 2 + Math.floor(r() * 3);
          for (let i = 0; i < len; i++) px(x + i * d, y + i, pal[Math.min(pal.length - 1, base + (i === 0 ? 2 : i < 2 ? 1 : 0))], 1, 0.5 + (len - i) * 0.1);
        }
      }, true, P);
    case 'beeren':
      return make(name, (px, r, S) => {
        paintLeaves([0x1a3418, 0x22421e, 0x2c5226, 0x36622c, 0x427234, 0x4e823c], 50, false)(px, r, S);
        for (let i = 0; i < 9; i++) {
          const x = Math.floor(r() * S);
          const y = Math.floor(r() * S);
          for (const [a, b] of [[0, 0], [2, 0], [1, 2]]) {
            px(x + a, y + b, 0x4a1a6e, 1, 0.8);
            px(x + a + 1, y + b, 0x6a2d92, 1, 0.9);
            px(x + a, y + b - 1, 0x8a44b2, 1, 0.95);
            px(x + a + 1, y + b - 1, 0xc490e0, 1, 1);
          }
        }
      }, false, P);
    case 'erz':
      return make(name, (px, r, S) => {
        paintStone(6, false)(px, r, S);
        for (let i = 0; i < 7; i++) {
          const x = Math.floor(r() * S);
          const y = Math.floor(r() * S);
          const w = 2 + Math.floor(r() * 2);
          for (let b = 0; b < w; b++)
            for (let a = 0; a < w; a++) {
              const lit = a + b === 0 ? 0xffd890 : a + b < w ? 0xe8a050 : a + b < w * 2 - 2 ? 0xc87533 : 0x8a4a20;
              px(x + a, y + b, lit, 1, 0.95 - (a + b) * 0.05);
            }
          px(x + w, y + w, 0x2a2420, 0.7, 0.1);
        }
      }, false, P);
    case 'wasser':
      return make(name, (px, r) => {
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) {
            const wave = (x + y * 2) % 8 === 0 && r() < 0.6;
            px(x, y, wave ? 0xcfe8f0 : [0xffffff, 0xe8f2f6, 0xdbe9f0][Math.floor(r() * 3)]);
          }
      });
    case 'wolke':
      return make(name, (px, r) => {
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) px(x, y, r() < 0.83 ? 0xffffff : 0xf2f4f8);
      });
    case 'rauschen':
      // Feines Fellrauschen für die Tiere; die Farbe kommt aus den Vertexfarben
      return make(name, (px, r) => {
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) px(x, y, [0xffffff, 0xf4f4f4, 0xe8e8e8, 0xdcdcdc][Math.floor(r() * r() * 4)]);
      });
    case 'palmstamm':
      // Palmstamm: überlappende Blattansätze in versetzten Reihen
      return make(name, (px, r, S) => {
        const n = fbm(r, S);
        const pal = [0x3e2e1c, 0x4e3a24, 0x5e482e, 0x6e5638, 0x7e6442, 0x8e724c, 0x9e8058];
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const row = Math.floor(y / 6);
            const off = row % 2 ? 4 : 0;
            const u = (x + off) % 8;
            const v = y % 6;
            const vee = Math.abs(u - 3.5) * 0.6;
            let t = 0.35 + n(x, y) * 0.35 + (v < 2 ? 0.25 : 0) - v * 0.04;
            let h = 0.8 - v * 0.1;
            if (v === 5 || (v >= 4 && v > 5 - vee)) {
              t = 0.05;
              h = 0;
            }
            px(x, y, dith(pal, t, x, y), 1, h);
          }
      }, false, P);
    case 'palmblatt':
      return make(name, (px, r, S) => {
        const n = fbm(r, S);
        const pal = [0x1e4a16, 0x28581c, 0x326822, 0x3e7a28, 0x4a8c30, 0x58a03a];
        const c0 = (S - 1) / 2;
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const dx = Math.abs(x - c0);
            // Fiederblättchen: schräg zur Mittelrippe, mit Lücken
            const leaflet = (y + dx * 0.7) % 4 < 2.7;
            if (dx < 1) px(x, y, 0x9aa848, 1, 1);
            else if (leaflet && dx < S / 2 - 1) {
              const tip = dx / (S / 2);
              px(x, y, dith(pal, 0.65 - tip * 0.35 + n(x, y) * 0.25 + ((y + dx * 0.7) % 4 < 0.9 ? 0.15 : 0), x, y), 1, 0.7 - tip * 0.3);
            }
          }
      }, true, P);
    case 'bluete':
      return make(name, (px, r, S) => {
        paintLeaves([0x5a1028, 0x7a1838, 0x9a2248, 0xb8305a, 0xd0406e, 0xe05a84, 0xf07a9e, 0xfaa4be], 60, false)(px, r, S);
        for (let i = 0; i < 18; i++) px(Math.floor(r() * S), Math.floor(r() * S), i % 3 ? 0xf8e070 : 0xfff6c0, 1, 1);
      }, false, P);
    case 'ziegel':
    case 'ziegel_seite':
      // Rote Tonziegel in versetzten Reihen, unten gestufte Ziegelkante mit Schatten, vereinzelt Moos
      return make(name, (px, r, S) => {
        const n = fbm(r, S);
        const pal = [0x5a1c12, 0x6e2418, 0x822e1e, 0x963824, 0xa8442c, 0xb65234, 0xc4603e];
        const tone = Array.from({ length: 32 }, () => r() * 0.2 - 0.1);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const row = Math.floor(y / 8);
            const off = row % 2 ? 4 : 0;
            const u = (x + off) % 8;
            const v = y % 8;
            const id = row * 4 + Math.floor(((x + off) % S) / 8);
            // gestufte Unterkante (Biberschwanz in Pixeln)
            const cut = v === 7 && (u === 0 || u === 7);
            let t = 0.62 - v * 0.06 + n(x, y) * 0.3 + tone[id % 32];
            let h = 0.9 - v * 0.08;
            if (v === 0) t += 0.12;
            if (u === 7 || cut) {
              t = 0.06;
              h = 0.1;
            } else if (u === 0) t += 0.06;
            if (name === 'ziegel_seite' && y < 3) {
              px(x, y, 0x3a2414, 1, 0.2);
              continue;
            }
            px(x, y, dith(pal, t, x, y), 1, h);
          }
        for (let k = 0; k < 3; k++) {
          const x = Math.floor(r() * S);
          const y = Math.floor(r() * 4) * 8 + 6;
          for (let i = 0; i < 3; i++) px(x + i, y, i % 2 ? 0x5a6e34 : 0x6a803c, 1, 0.5);
        }
      }, false, P);
    case 'planke':
      // Bretter: Maserung, Astlöcher, Fugen, Stossfugen und Nägel
      return make(name, (px, r, S) => {
        const grain = fbm(r, S, 0.5, 2);
        const tone = Array.from({ length: 8 }, () => r() * 0.2 - 0.1);
        const ends = Array.from({ length: 4 }, () => Math.floor(r() * S));
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const row = Math.floor(y / 8);
            const g = Math.sin((y * 2.2 + grain(x, y) * 12) * 1.3) * 0.12;
            let t = 0.5 + g + grain(x, y) * 0.3 + tone[row];
            let h = 0.65 + g;
            if (y % 8 === 7) {
              t = 0.02;
              h = 0;
            } else if (y % 8 === 0) t += 0.14;
            else if (y % 8 === 6) t -= 0.12;
            if (x === ends[row]) {
              t = 0.05;
              h = 0.05;
            }
            px(x, y, dith(HOLZ, t, x, y), 1, h);
          }
        for (let k = 0; k < 2; k++) {
          const x = Math.floor(r() * S);
          const y = Math.floor(r() * 4) * 8 + 3;
          px(x, y, 0x3e2614, 1, 0.3);
          px(x + 1, y, 0x4e3018, 1, 0.35);
          px(x, y + 1, 0x5a3a1e, 1, 0.4);
          px(x - 1, y, 0x6e4a28, 1, 0.5);
        }
        for (let row = 0; row < 4; row++)
          for (const x of [ends[row] - 2, ends[row] + 2]) {
            px(x, row * 8 + 3, 0x9a9a9e, 1, 1);
            px(x, row * 8 + 4, 0x4a4a4e, 1, 0.6);
          }
      }, false, P);
  }
  return sprite(name);
}

/** Pflanzen als durchsichtige Sprites (über Kreuz gestellte Flächen), 32 × 32 Pixel */
export function sprite(name: string): THREE.CanvasTexture {
  const S = P;
  switch (name) {
    case 'p_gras':
      return make(name, (px, r) => {
        for (let k = 0; k < 16; k++) {
          const x = 2 + Math.floor(r() * (S - 4));
          const h = 10 + Math.floor(r() * 18);
          const lean = r() < 0.5 ? -1 : 1;
          for (let y = 0; y < h; y++) {
            const bend = y > h * 0.55 ? Math.floor((y - h * 0.55) / 3) * lean : 0;
            px(x + bend, S - 1 - y, y > h - 3 ? GRAS[7] : y < 3 ? GRAS[2] : GRAS[3 + ((k + (y >> 2)) % 3)]);
          }
        }
      }, true, S);
    case 'p_blumen':
      return make(name, (px, r) => {
        const cols = [[0xe04a3a, 0xb02a20], [0xf0c030, 0xc89418], [0xe070b0, 0xb04a88], [0xf8f8f0, 0xc8c8c0]];
        for (let k = 0; k < 5; k++) {
          const x = 3 + k * 6 + Math.floor(r() * 3);
          const h = 12 + Math.floor(r() * 12);
          for (let y = 0; y < h; y++) px(x, S - 1 - y, y < 3 ? 0x2e6a20 : 0x4a8a2c);
          for (let l = 1; l < 4; l++) px(x - l, S - 1 - Math.floor(h / 2) + Math.floor(l / 2), 0x5c9a34);
          const [c, d] = cols[Math.floor(r() * cols.length)];
          const top = S - 1 - h;
          for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -2], [-2, 0], [2, 0], [0, 2]]) px(x + a, top + b, Math.abs(a) + Math.abs(b) === 2 && a !== 0 ? d : c);
          px(x, top, 0xf8e070);
          px(x, top + 1, 0xc89a28);
        }
      }, true, S);
    case 'p_farn':
      return make(name, (px) => {
        for (const sx of [-1, 1])
          for (let i = 0; i < 13; i++) {
            const y = S - 2 - i * 2;
            const sx0 = 16 + sx * Math.floor(i / 2);
            px(sx0, y, 0x2a5e24);
            px(sx0, y + 1, 0x2a5e24);
            for (let l = 1; l < 11 - Math.floor(i * 0.7); l++) px(sx0 + sx * l, y + (l > 6 ? 1 : 0) - (l % 3 === 0 ? 1 : 0), l % 2 ? 0x3c8434 : l < 3 ? 0x2f6a28 : 0x4c9a3c);
          }
      }, true, S);
    case 'p_blatt':
      return make(name, (px) => {
        // Grosse, breite Dschungelblätter mit Mittelrippe
        for (const [cx, cy, s] of [[10, 18, 8], [22, 14, 8], [16, 8, 6]] as const)
          for (let y = -s; y <= s; y++)
            for (let x = -s; x <= s; x++) {
              if (Math.abs(x) * 0.7 + Math.abs(y) > s) continue;
              const rim = Math.abs(x) * 0.7 + Math.abs(y) > s - 1.2;
              const vein = x === 0 || (Math.abs(x) === Math.abs(y + 2) && (x + y) % 2 === 0);
              px(cx + x, cy + y, vein ? 0x8ac050 : rim ? 0x24601e : x < 0 ? 0x3c8c30 : 0x327a28);
            }
        for (let y = 20; y < S; y++) px(16, y, 0x3a6a24);
      }, true, S);
    case 'p_mais':
      return make(name, (px) => {
        for (const x of [8, 22]) {
          for (let y = 0; y < S; y++) px(x, y, y < 5 ? 0xc8b060 : y % 6 === 0 ? 0x4a8a28 : 0x5a9a30);
          for (let k = 0; k < 5; k++) {
            const y = 6 + k * 5;
            const d = k % 2 ? 1 : -1;
            for (let l = 1; l < 7; l++) px(x + d * l, y + (l > 4 ? 1 : 0) + (l > 5 ? 1 : 0), l > 4 ? 0x7aba44 : 0x6aaa3a);
          }
          for (let y = 13; y < 20; y++) {
            px(x + 1, y, y % 2 ? 0xe8c040 : 0xf4d460);
            px(x + 2, y, y % 2 ? 0xd0a830 : 0xe0b838);
          }
          px(x + 1, 12, 0x8aa040);
        }
      }, true, S);
    case 'p_faser':
      return make(name, (px, r) => {
        for (let k = 0; k < 12; k++) {
          const x = 4 + Math.floor(r() * (S - 8));
          const lean = k % 2 ? 1 : -1;
          for (let y = 0; y < 24; y++) px(x + (y > 16 ? Math.floor((y - 16) / 3) * lean : 0), S - 1 - y, y > 19 ? (y % 2 ? 0xe8e0b0 : 0xd8d0a0) : y < 4 ? 0x6a8a3a : 0x9ab050);
        }
      }, true, S);
  }
  return make('leer', () => undefined, true);
}

/** Reliefkarte (Normal Map) aus dem Höhenkanal einer Textur */
const normCache = new Map<string, THREE.DataTexture>();
export function normalTex(name: string): THREE.DataTexture | null {
  const hit = normCache.get(name);
  if (hit) return hit;
  tex(name);
  const b = cache.get(name);
  if (!b || !(name in BUMP)) return null;
  const S = b.size;
  const k = BUMP[name] * (S / 32);
  const h = (x: number, y: number) => b.hgt[(((y % S) + S) % S) * S + (((x % S) + S) % S)];
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      // Bild-y zeigt nach unten, Textur-v nach oben
      const nx = -(h(x + 1, y) - h(x - 1, y)) * k * 0.5;
      const ny = (h(x, y + 1) - h(x, y - 1)) * k * 0.5;
      const l = Math.hypot(nx, ny, 1);
      // DataTexture liegt nicht gespiegelt: Zeile 0 ist unten, darum y umdrehen wie beim Canvas (flipY)
      const i = ((S - 1 - y) * S + x) * 4;
      data[i] = Math.round((nx / l * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((ny / l * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  normCache.set(name, t);
  return t;
}

/** Lambert-Material mit Pixeltextur und Reliefkarte; gecacht pro Name */
const matCache = new Map<string, THREE.Material>();
export function blockMat(name: string): THREE.MeshLambertMaterial {
  const hit = matCache.get(name);
  if (hit) return hit as THREE.MeshLambertMaterial;
  const nm = normalTex(name);
  const m = new THREE.MeshLambertMaterial({ map: tex(name), ...(nm ? { normalMap: nm, normalScale: new THREE.Vector2(1, 1) } : {}) });
  m.name = name;
  matCache.set(name, m);
  return m;
}

export function spriteMat(name: string): THREE.MeshLambertMaterial {
  const key = 'sprite:' + name;
  const hit = matCache.get(key);
  if (hit) return hit as THREE.MeshLambertMaterial;
  const m = new THREE.MeshLambertMaterial({ map: sprite(name), alphaTest: 0.5, side: THREE.DoubleSide });
  m.name = key;
  matCache.set(key, m);
  return m;
}
