// Eigene Oberflächen-Texturen für die Blöcke, alle im Code gemalt: keine fremden Bilder.
// Naturnah statt Pixel-Look: Gelände 256 × 256 Pixel pro 1-m-Block, Bäume und Bauteile 128 × 128 pro
// 0,5-m-Block (überall 256 Pixel pro Meter), weich gefiltert. Jede Textur hat neben der Farbe einen
// Höhenkanal; daraus entsteht eine Reliefkarte (Normal Map), damit Halme, Fugen, Kiesel und Rindenfurchen
// im Licht plastisch wirken. Alle Texturen kacheln nahtlos.
import * as THREE from 'three';
import { rng } from '../logic/rng.ts';

/** Gelände (1-m-Block) */
const T = 256;
/** Feine Blöcke (0,5 m: Bäume, Bauteile, Felsen) */
const P = 128;
/** Pflanzen-Sprites */
const SP = 64;
/** Kleine Hilfstexturen (Wasser-Kräuselung, Wolken, Fell) bleiben scharf */
const N = 16;

type Px = (x: number, y: number, c: number, a?: number, h?: number) => void;
type Paint = (px: Px, r: () => number, S: number) => void;

type Baked = { tex: THREE.CanvasTexture; hgt: Float32Array; size: number };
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
function bake(name: string, paint: Paint, transparent: boolean, S: number, pixel: boolean): Baked {
  const hit = cache.get(name);
  if (hit) return hit;
  const rgba = new Uint8ClampedArray(S * S * 4);
  const hgt = new Float32Array(S * S).fill(NaN);
  if (!transparent) for (let i = 0; i < S * S; i++) rgba[i * 4 + 3] = 255;
  const px: Px = (x, y, c, a = 1, h) => {
    x = ((Math.round(x) % S) + S) % S;
    y = ((Math.round(y) % S) + S) % S;
    const k = y * S + x;
    const i = k * 4;
    const cr = (c >> 16) & 255, cg = (c >> 8) & 255, cb = c & 255;
    if (a >= 1 || rgba[i + 3] === 0) {
      rgba[i] = cr;
      rgba[i + 1] = cg;
      rgba[i + 2] = cb;
      if (transparent && rgba[i + 3] === 0) rgba[i + 3] = a >= 0.5 ? 255 : 0;
    } else {
      rgba[i] += (cr - rgba[i]) * a;
      rgba[i + 1] += (cg - rgba[i + 1]) * a;
      rgba[i + 2] += (cb - rgba[i + 2]) * a;
    }
    if (h !== undefined) hgt[k] = a >= 1 || Number.isNaN(hgt[k]) ? h : hgt[k] + (h - hgt[k]) * a;
  };
  paint(px, rng(seedOf(name)), S);
  // Durchsichtige Pixel bekommen die Durchschnittsfarbe, damit Mipmaps keine dunklen Ränder zeigen
  if (transparent) {
    let ar = 0, ag = 0, ab = 0, cnt = 0;
    for (let i = 0; i < S * S; i++)
      if (rgba[i * 4 + 3]) {
        ar += rgba[i * 4];
        ag += rgba[i * 4 + 1];
        ab += rgba[i * 4 + 2];
        cnt++;
      }
    for (let i = 0; i < S * S; i++)
      if (!rgba[i * 4 + 3] && cnt) {
        rgba[i * 4] = ar / cnt;
        rgba[i * 4 + 1] = ag / cnt;
        rgba[i * 4 + 2] = ab / cnt;
      }
  }
  for (let i = 0; i < S * S; i++) {
    if (Number.isNaN(hgt[i])) hgt[i] = (rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.55 + rgba[i * 4 + 2] * 0.15) / 255;
    if (transparent && !rgba[i * 4 + 3]) hgt[i] = 0;
  }
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  cv.getContext('2d')!.putImageData(new ImageData(rgba, S, S), 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = pixel ? THREE.NearestFilter : THREE.LinearFilter;
  t.minFilter = pixel ? THREE.NearestMipmapLinearFilter : THREE.LinearMipmapLinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const b = { tex: t, hgt, size: S };
  cache.set(name, b);
  return b;
}

function make(name: string, paint: Paint, transparent = false, size = T, pixel = false): THREE.CanvasTexture {
  return bake(name, paint, transparent, size, pixel).tex;
}

// ---------------------------------------------------------------------------------------------
// Werkzeuge

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Weicher Farbverlauf durch eine Palette (dunkel → hell) */
function grad(pal: number[], t: number): number {
  const f = clamp01(t) * (pal.length - 1);
  const i = Math.min(pal.length - 2, Math.floor(f));
  return mixC(pal[i], pal[i + 1], f - i);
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
  cx = Math.max(1, Math.round(cx));
  cy = Math.max(1, Math.round(cy));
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

/** Fraktales Rauschen über mehrere Oktaven, auf ein Raster vorberechnet und auf 0..1 gestreckt */
function fbm(r: () => number, S: number, sx = 1, sy = 1, octaves = 6, base = 2): (x: number, y: number) => number {
  const layers: ((x: number, y: number) => number)[] = [];
  const w: number[] = [];
  let amp = 1;
  for (let o = 0; o < octaves; o++) {
    const c = base * 2 ** o;
    layers.push(tileNoise(r, S, c * sx, c * sy));
    w.push(amp);
    amp *= 0.55;
  }
  const grid = new Float32Array(S * S);
  let lo = Infinity, hi = -Infinity;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let v = 0;
      for (let o = 0; o < octaves; o++) v += layers[o](x, y) * w[o];
      grid[y * S + x] = v;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  for (let i = 0; i < grid.length; i++) grid[i] = (grid[i] - lo) / (hi - lo || 1);
  return (x, y) => grid[(((Math.round(y) % S) + S) % S) * S + (((Math.round(x) % S) + S) % S)];
}

type Voro = { id: Int32Array; f1: Float32Array; f2: Float32Array; dx: Float32Array; dy: Float32Array; n: number };

/**
 * Kachelbares Voronoi-Muster auf einem Gitter mit je einem verschobenen Punkt pro Zelle (schnell):
 * nächste Zelle, Abstände zur nächsten und zweitnächsten Zelle, Lage zur Zellmitte. `sy` streckt.
 */
function voronoi(r: () => number, S: number, g: number, sy = 1): Voro {
  const cs = S / g;
  const pts: [number, number][] = [];
  for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) pts.push([(i + 0.15 + r() * 0.7) * cs, (j + 0.15 + r() * 0.7) * cs]);
  const n = g * g;
  const id = new Int32Array(S * S);
  const f1 = new Float32Array(S * S);
  const f2 = new Float32Array(S * S);
  const dx = new Float32Array(S * S);
  const dy = new Float32Array(S * S);
  const reach = sy > 1.2 ? 2 : 1;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const ci = Math.floor(x / cs);
      const cj = Math.floor(y / cs);
      let b1 = 1e9, b2 = 1e9, bi = 0, bx = 0, by = 0;
      for (let oj = -reach; oj <= reach; oj++)
        for (let oi = -reach; oi <= reach; oi++) {
          const ii = ci + oi;
          const jj = cj + oj;
          const wi = ((ii % g) + g) % g;
          const wj = ((jj % g) + g) % g;
          const p = pts[wj * g + wi];
          const qx = p[0] + (ii - wi) * cs;
          const qy = p[1] + (jj - wj) * cs;
          const ddx = x + 0.5 - qx;
          const ddy = (y + 0.5 - qy) * sy;
          const d = ddx * ddx + ddy * ddy;
          if (d < b1) {
            b2 = b1;
            b1 = d;
            bi = wj * g + wi;
            bx = ddx;
            by = ddy;
          } else if (d < b2) b2 = d;
        }
      const k = y * S + x;
      id[k] = bi;
      f1[k] = Math.sqrt(b1);
      f2[k] = Math.sqrt(b2);
      dx[k] = bx;
      dy[k] = by;
    }
  return { id, f1, f2, dx, dy, n };
}

/** Kiesel/Körnchen: gewölbte Ellipse mit Licht oben links und weichem Schlagschatten */
function pebble(px: Px, cx: number, cy: number, rx: number, ry: number, col: number, hBase = 0.55): void {
  for (let y = -ry - 1; y <= ry + 2; y++)
    for (let x = -rx - 1; x <= rx + 2; x++) {
      const d = ((x - 1) / (rx + 0.5)) ** 2 + ((y - 1.5) / (ry + 0.5)) ** 2;
      if (d < 1) px(cx + x, cy + y, 0x14100c, 0.35 * (1 - d));
    }
  for (let y = -ry; y <= ry; y++)
    for (let x = -rx; x <= rx; x++) {
      const nx = x / (rx + 0.5);
      const ny = y / (ry + 0.5);
      const d = nx * nx + ny * ny;
      if (d > 1) continue;
      const nz = Math.sqrt(1 - d);
      const lit = clamp01(0.55 + (-nx * 0.45 - ny * 0.55 + nz * 0.4) * 0.6);
      px(cx + x, cy + y, shadeC(col, 0.55 + lit * 0.75), 1, hBase + nz * 0.45);
    }
}

/** Halm, Nadel oder Riss: gerader Strich von (x, y) in Richtung `ang`, Farbe und Höhe entlang t */
function stroke(px: Px, x: number, y: number, len: number, ang: number, col: (t: number) => number, h: (t: number) => number, a = 1, width = 1): void {
  const steps = Math.max(1, Math.ceil(len * 1.4));
  const cx = Math.cos(ang);
  const cy = Math.sin(ang);
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const xx = x + cx * len * t;
    const yy = y + cy * len * t;
    px(xx, yy, col(t), a, h(t));
    if (width > 1 && t < 0.7) px(xx - cy, yy + cx, shadeC(col(t), 0.82), a, h(t) - 0.05);
  }
}

/** Gekrümmter Strich (Wurzeln, Risse): kleine zufällige Richtungsänderungen */
function wander(px: Px, r: () => number, x: number, y: number, len: number, ang: number, c: number, h: number, a = 1, light?: number): void {
  for (let s = 0; s < len; s++) {
    px(x, y, c, a, h);
    if (light !== undefined) px(x - Math.sin(ang), y + Math.cos(ang) - 1, light, a * 0.5);
    ang += (r() - 0.5) * 0.5;
    x += Math.cos(ang);
    y += Math.sin(ang);
  }
}

/** Blatt: gedrehte, spitz zulaufende Form mit Mittelrippe, Licht oben links, Höhe gewölbt */
function leaf(px: Px, cx: number, cy: number, len: number, wid: number, ang: number, col: number, hBase: number): void {
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const R = Math.ceil(len) + 1;
  for (let y = -R; y <= R; y++)
    for (let x = -R; x <= R; x++) {
      const lx = x * ca + y * sa;
      const ly = -x * sa + y * ca;
      const u = lx / len;
      if (u < -1 || u > 1) continue;
      const w = wid * Math.sqrt(1 - u * u) * (1 - u * 0.25);
      if (Math.abs(ly) > w) continue;
      const side = ly / (w || 1);
      const lit = 0.62 - side * 0.22 - u * 0.12 + (Math.abs(ly) < 0.7 ? 0.18 : 0);
      px(cx + x, cy + y, shadeC(col, 0.55 + lit * 0.7), 1, hBase + (1 - Math.abs(side)) * 0.25);
    }
}

/** Leichte Kantenabdunklung, damit einzelne Blöcke auf grossen Flächen lesbar bleiben */
function edgeK(x: number, y: number, S: number): number {
  const d = Math.min(x, y, S - 1 - x, S - 1 - y);
  if (d >= 3) return 1;
  const lower = x > S - 4 || y > S - 4;
  return lower ? 0.9 + d * 0.033 : 1.04 - d * 0.013;
}

// ---------------------------------------------------------------------------------------------
// Paletten (dunkel → hell; dunkle Töne kühler, helle wärmer)

const GRAS = [0x16300e, 0x1f4214, 0x2a561a, 0x366a20, 0x427e26, 0x52922e, 0x64a436, 0x7cb444, 0x96c258];
const GRAS_TROCKEN = [0x4a4420, 0x6a6230, 0x8a7e40, 0xa89a58, 0xc2b276];
const GRAS2 = [0x0f2410, 0x163418, 0x1e441e, 0x285624, 0x33682a, 0x3f7a32, 0x4e8c3c, 0x63a04a];
const ERDE = [0x24170f, 0x322014, 0x40291a, 0x4e3320, 0x5c3e27, 0x6a4a30, 0x7a583b, 0x8c6a4a];
const SAND = [0xa58a5c, 0xb69a68, 0xc6aa76, 0xd3b884, 0xdec592, 0xe7d1a2, 0xefdcb3, 0xf6e7c6];
const STEIN = [0x3a3b3e, 0x48494c, 0x56575a, 0x656566, 0x747371, 0x83817d, 0x93908a, 0xa4a099, 0xb6b2aa];
const SCHNEE = [0x9fb0cc, 0xb3c3dc, 0xc6d3e8, 0xd6e1f1, 0xe4ecf7, 0xeff4fa, 0xf8fbfe, 0xffffff];
const KALK = [0x8c7d5e, 0x9d8e6c, 0xae9f7b, 0xbdae89, 0xcabc97, 0xd5c8a5, 0xdfd3b2, 0xe8dec0];
const RINDE = [0x1e140d, 0x2a1c12, 0x372518, 0x442f1e, 0x523a25, 0x60452c, 0x6e5034, 0x7e5e40, 0x8e6e4e];
const HOLZ = [0x4e321c, 0x5e3e24, 0x6e4a2c, 0x7e5734, 0x8e643d, 0x9c7047, 0xaa7d52, 0xb88b5f, 0xc49a6e];
const KIESEL = [0x5a544a, 0x6a6458, 0x766e60, 0x80786a, 0x6e6252, 0x5e5446];

// ---------------------------------------------------------------------------------------------
// Maler der einzelnen Flächen (für zusammengesetzte Texturen wiederverwendbar)

/** Rasen von oben: dunkler Grund, darüber tausende Halme in wechselnder Richtung, Licht an den Spitzen */
function paintGrassTop(pal: number[], dry: number, blades: number, flowers: boolean): Paint {
  return (px, r, S) => {
    const n = fbm(r, S, 1, 1, 6, 2);
    const patch = fbm(r, S, 1, 1, 3, 2);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const t = n(x, y) * 0.35 + 0.05;
        px(x, y, shadeC(grad(pal, t), edgeK(x, y, S)), 1, 0.1 + t * 0.3);
      }
    const u = S / 256;
    for (let k = 0; k < blades; k++) {
      const x = r() * S;
      const y = r() * S;
      const ang = r() * Math.PI * 2;
      const len = (4 + r() * 9) * u;
      const lv = n(x, y) * 0.5 + r() * 0.45;
      const isDry = patch(x, y) * dry > 0.72 && r() < 0.5;
      const p = isDry ? GRAS_TROCKEN : pal;
      stroke(px, x, y, len, ang, (t) => grad(p, 0.3 + lv * 0.4 + t * 0.22), (t) => 0.4 + t * 0.5 + lv * 0.1, 1, r() < 0.35 ? 2 : 1);
    }
    // Kleeblätter
    for (let k = 0; k < 10; k++) {
      const x = r() * S;
      const y = r() * S;
      for (let l = 0; l < 3; l++) leaf(px, x + Math.cos(l * 2.1) * 3 * u, y + Math.sin(l * 2.1) * 3 * u, 3 * u, 2.6 * u, l * 2.1, pal[6], 0.75);
    }
    if (flowers)
      for (let k = 0; k < 6; k++) {
        const x = r() * S;
        const y = r() * S;
        const c = [0xf4e27a, 0xf8f4ec, 0xe8a4c8][k % 3];
        for (let l = 0; l < 5; l++) leaf(px, x + Math.cos(l * 1.26) * 2 * u, y + Math.sin(l * 1.26) * 2 * u, 2.2 * u, 1.6 * u, l * 1.26, c, 0.9);
        pebble(px, x, y, 1, 1, 0xe0b030, 0.95);
      }
  };
}

function paintSoil(stones: number, roots: number): Paint {
  return (px, r, S) => {
    const u = S / 256;
    const n = fbm(r, S, 1, 1, 7, 2);
    const v = voronoi(r, S, 14);
    const tone = Array.from({ length: v.n }, () => r() * 0.14 - 0.07);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const k = y * S + x;
        const gap = v.f2[k] - v.f1[k];
        let t = n(x, y) * 0.75 + tone[v.id[k]] + (r() - 0.5) * 0.08;
        let h = 0.4 + n(x, y) * 0.3;
        if (gap < 2.5 * u && n(x, y) < 0.6) {
          t -= 0.18 * (1 - gap / (2.5 * u));
          h -= 0.25 * (1 - gap / (2.5 * u));
        }
        px(x, y, shadeC(grad(ERDE, t), edgeK(x, y, S)), 1, h);
      }
    for (let i = 0; i < roots; i++) wander(px, r, r() * S, r() * S, (25 + r() * 50) * u, r() * Math.PI * 2, 0x1a100a, 0.15, 0.9, 0x8a6a4c);
    for (let i = 0; i < stones; i++) {
      const rx = Math.round((2 + r() * 5) * u);
      pebble(px, r() * S, r() * S, rx, Math.max(1, Math.round(rx * (0.6 + r() * 0.3))), KIESEL[Math.floor(r() * KIESEL.length)]);
    }
    // Feine Krümel
    for (let i = 0; i < 600 * u * u; i++) px(r() * S, r() * S, r() < 0.5 ? 0x1c120c : 0x8c6e50, 0.7);
  };
}

function paintStone(plates: number, lichen: boolean): Paint {
  return (px, r, S) => {
    const u = S / 256;
    const n = fbm(r, S, 1, 1, 7, 2);
    const fine = fbm(r, S, 1, 1, 3, 32);
    const v = voronoi(r, S, plates, 1.5);
    const tone = Array.from({ length: v.n }, () => r() * 0.3 - 0.12);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const k = y * S + x;
        const gap = v.f2[k] - v.f1[k];
        const strata = Math.sin(((y * 4) / S) * Math.PI * 2 + n(x, y) * 6) * 0.05;
        let t = n(x, y) * 0.5 + fine(x, y) * 0.2 + tone[v.id[k]] + strata + 0.18;
        let h = 0.35 + Math.min(1, gap / (10 * u)) * 0.45 + n(x, y) * 0.2;
        if (gap < 1.6 * u) {
          t = 0.02 + (gap / (1.6 * u)) * 0.08;
          h = 0;
        } else if (gap < 5 * u) {
          // Plattenkante: oben links Licht, unten rechts Schatten
          const e = 1 - (gap - 1.6 * u) / (3.4 * u);
          t += (v.dx[k] + v.dy[k] < 0 ? 0.14 : -0.12) * e;
        }
        // Mineralkörner
        const g = r();
        if (g < 0.04) t -= 0.12;
        else if (g > 0.97) t += 0.15;
        px(x, y, shadeC(grad(STEIN, t), edgeK(x, y, S)), 1, h);
      }
    for (let i = 0; i < 6; i++) wander(px, r, r() * S, r() * S, (10 + r() * 30) * u, Math.PI / 2 + (r() - 0.5), 0x2c2d30, 0.05, 0.85, 0xa8a59e);
    if (lichen) {
      const ln = fbm(r, S, 1, 1, 5, 4);
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const l = ln(x, y);
          if (l > 0.78) px(x, y, l > 0.86 ? 0xb4b07a : 0x8e9a64, clamp01((l - 0.78) * 8) * 0.8, 0.75);
          else if (l < 0.09) px(x, y, 0xc49a4c, clamp01((0.09 - l) * 12) * 0.6, 0.7);
        }
    }
  };
}

/** Überhang (Gras, Schnee) über einer Seitenfläche: unregelmässige Kante, darunter Schatten */
function overhang(pal: number[], depth: number, under: Paint, blades: boolean): Paint {
  return (px, r, S) => {
    under(px, rng(seedOf('unter' + depth + pal[0])), S);
    const u = S / 256;
    const n = fbm(r, S, 1, 1, 6, 2);
    const wob = tileNoise(r, S, 8);
    const wob2 = tileNoise(r, S, 24);
    const e: number[] = [];
    for (let x = 0; x < S; x++) e.push((depth + (wob(x, 0) - 0.5) * 18 + (wob2(x, 0) - 0.5) * 8) * u);
    // Schatten unter der Kante
    for (let x = 0; x < S; x++) for (let d = 0; d < 10 * u; d++) px(x, e[x] + d, 0x0c0806, 0.55 * (1 - d / (10 * u)), 0.1);
    for (let x = 0; x < S; x++)
      for (let y = 0; y < e[x]; y++) {
        const t = n(x, y) * 0.5 + 0.35 - (y / e[x]) * 0.25;
        px(x, y, shadeC(grad(pal, t), edgeK(x, y, S)), 1, 0.85 - (y / e[x]) * 0.2);
      }
    if (blades) {
      // Halme hängen über die Kante
      for (let k = 0; k < S * 2.2; k++) {
        const x = r() * S;
        const y0 = e[Math.floor(x) % S] - 6 * u;
        const len = (6 + r() * 16) * u;
        const lv = r();
        stroke(px, x, y0, len, Math.PI / 2 + (r() - 0.5) * 0.9, (t) => grad(pal, 0.3 + lv * 0.4 - t * 0.2), (t) => 0.8 - t * 0.2, 1);
      }
      // Halme in der Grasschicht
      for (let k = 0; k < S * 6; k++) {
        const x = r() * S;
        const y = r() * e[Math.floor(x) % S];
        const lv = r();
        stroke(px, x, y, (3 + r() * 6) * u, -Math.PI / 2 + (r() - 0.5) * 1.2, (t) => grad(pal, 0.35 + lv * 0.45 + t * 0.2), (t) => 0.7 + t * 0.3, 1);
      }
    } else {
      // Schnee: runde Tropfen und Eiszapfen
      for (let k = 0; k < 9; k++) {
        const x = r() * S;
        const y = e[Math.floor(x) % S];
        const len = (6 + r() * 20) * u;
        for (let d = 0; d < len; d++) {
          const w = Math.max(0, (1 - d / len) * 3 * u);
          for (let o = -w; o <= w; o++) px(x + o, y + d, grad(pal, 0.75 - (d / len) * 0.3 - (o > 0 ? 0.1 : 0)), 1, 0.8);
        }
      }
    }
  };
}

/** Blätterdach: hunderte Blätter in Lagen (hinten dunkel, vorne hell), dazwischen Lücken */
function paintLeaves(pal: number[], count: number, holes: boolean, size = 1): Paint {
  return (px, r, S) => {
    const u = S / 128;
    const n = fbm(r, S, 1, 1, 5, 2);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const t = n(x, y);
        if (holes && t < 0.36) continue;
        px(x, y, grad(pal, t * 0.25), 1, 0.15);
      }
    for (let layer = 0; layer < 3; layer++)
      for (let k = 0; k < count; k++) {
        const x = r() * S;
        const y = r() * S;
        if (holes && n(x, y) < 0.3 && layer < 2) continue;
        const len = (4 + r() * 4) * u * size;
        const c = grad(pal, 0.3 + layer * 0.22 + r() * 0.2);
        leaf(px, x, y, len, len * (0.4 + r() * 0.15), r() * Math.PI * 2, c, 0.35 + layer * 0.2);
      }
  };
}

// ---------------------------------------------------------------------------------------------

/** Wie stark das Relief je Textur wirkt (Normal-Map-Stärke) */
const BUMP: Record<string, number> = {
  gras: 2.2, gras2: 2.2, gras_seite: 2.6, gras2_seite: 2.6, erde: 3, sand: 1.1, kies: 4, stein: 3.6, schnee: 1, schnee_seite: 2.4,
  feld: 3, kalk: 3, glyphe: 2.2, rot: 1.6, inka: 3.6, rinde: 4, holz_oben: 2.4, laub: 2.6, laub2: 2.6, nadel: 2.6, beeren: 2.4,
  erz: 3.6, palmstamm: 3, palmblatt: 1.8, bluete: 2.4, ziegel: 3, ziegel_seite: 3, planke: 2.6
};

/** Blocktexturen nach Name */
export function tex(name: string): THREE.CanvasTexture {
  switch (name) {
    case 'gras':
      return make(name, paintGrassTop(GRAS, 1, 9000, true));
    case 'gras2':
      return make(name, paintGrassTop(GRAS2, 0, 10000, false));
    case 'erde':
      return make(name, paintSoil(26, 5));
    case 'gras_seite':
      return make(name, overhang(GRAS, 44, paintSoil(20, 6), true));
    case 'gras2_seite':
      return make(name, overhang(GRAS2, 48, paintSoil(20, 8), true));
    case 'sand':
      return make(name, (px, r, S) => {
        const n = fbm(r, S, 1, 1, 6, 2);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            // sanfte Windrippel (kachelbar) und feines Korn
            const w = Math.sin(((3 * x + y) / S) * Math.PI * 2 * 3 + n(x, y) * 7) * (0.3 + n(x, y) * 0.5);
            const t = n(x, y) * 0.55 + 0.3 + w * 0.03 + (r() - 0.5) * 0.12;
            px(x, y, shadeC(grad(SAND, t), edgeK(x, y, S)), 1, 0.45 + w * 0.15 + n(x, y) * 0.25);
          }
        for (let i = 0; i < 900; i++) px(r() * S, r() * S, r() < 0.5 ? 0x9a8058 : r() < 0.5 ? 0xfff6e0 : 0x6e6050, 0.6 + r() * 0.4);
        for (let i = 0; i < 6; i++) pebble(px, r() * S, r() * S, 2 + Math.floor(r() * 3), 2, KIESEL[Math.floor(r() * KIESEL.length)], 0.6);
        // Muschelsplitter
        for (let i = 0; i < 3; i++) leaf(px, r() * S, r() * S, 4, 3, r() * 6, 0xf0d8c8, 0.8);
      });
    case 'kies':
      return make(name, (px, r, S) => {
        const v = voronoi(r, S, 18);
        const tone = Array.from({ length: v.n }, () => r());
        const hue = Array.from({ length: v.n }, () => (r() < 0.35 ? 0x9a8462 : r() < 0.5 ? 0x8a8a8c : 0x7c7468));
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const k = y * S + x;
            const gap = v.f2[k] - v.f1[k];
            if (gap < 2.2) {
              px(x, y, 0x1e1b17, 1, 0);
              continue;
            }
            // Kieselkuppe: Licht aus der Lage zur Mitte
            const dome = clamp01(gap / 12);
            const lit = clamp01(0.55 - ((v.dx[k] + v.dy[k]) / 8) * 0.12) * dome + 0.2;
            const c = shadeC(hue[v.id[k]], 0.55 + tone[v.id[k]] * 0.5 + lit * 0.4 + (r() - 0.5) * 0.08);
            px(x, y, c, 1, 0.2 + dome * 0.8);
          }
      });
    case 'stein':
      return make(name, paintStone(4, true));
    case 'schnee':
      return make(name, (px, r, S) => {
        const n = fbm(r, S, 1, 1, 6, 2);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const t = n(x, y) * 0.5 + 0.45 + (r() - 0.5) * 0.04;
            px(x, y, shadeC(grad(SCHNEE, t), edgeK(x, y, S)), 1, t);
          }
        for (let i = 0; i < 400; i++) px(r() * S, r() * S, r() < 0.7 ? 0xffffff : 0xcfe6ff, 1, 0.95);
      });
    case 'schnee_seite':
      return make(name, overhang(SCHNEE.slice(3), 52, paintStone(3, false), false));
    case 'feld':
      // Ackerboden: Dämme im Licht, Furchen im Schatten, junge Triebe auf den Dämmen
      return make(name, (px, r, S) => {
        const n = fbm(r, S, 1, 1, 6, 2);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const ph = (((y + n(x, y) * 10) % 64) + 64) % 64 / 64;
            const ridge = Math.sin(ph * Math.PI * 2);
            const t = 0.42 + ridge * 0.22 + n(x, y) * 0.3 + (r() - 0.5) * 0.06;
            px(x, y, shadeC(grad(ERDE, t), edgeK(x, y, S)), 1, 0.5 + ridge * 0.4);
          }
        for (let row = 0; row < 4; row++)
          for (let k = 0; k < 6; k++) {
            const x = r() * S;
            const y = row * 64 + 16;
            for (let l = 0; l < 4; l++) leaf(px, x, y, 7, 2.5, -Math.PI / 2 + (l - 1.5) * 0.7, 0x6aa83a, 0.95);
          }
      });
    case 'kalk':
      // Kalkstein-Quader im Verband (Pyramiden): Fugen, Poren, abgeschlagene Kanten, Regenspuren, Moos
      return make(name, (px, r, S) => {
        const n = fbm(r, S, 1, 1, 7, 2);
        const chip = tileNoise(r, S, 64);
        const tone = Array.from({ length: 16 }, () => r() * 0.2 - 0.08);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const row = Math.floor(y / 64);
            const off = row % 2 ? 64 : 0;
            const uu = (x + off) % 128;
            const vv = y % 64;
            const blk = row * 2 + Math.floor(((x + off) % S) / 128);
            const ed = Math.min(uu, 127 - uu, vv, 63 - vv) - chip(x, y) * 4;
            let t = n(x, y) * 0.55 + 0.3 + tone[blk % 16] + (r() - 0.5) * 0.06;
            let h = 0.6 + n(x, y) * 0.3;
            if (ed < 1.5) {
              t = 0.05;
              h = 0;
            } else if (ed < 5) {
              const e = 1 - (ed - 1.5) / 3.5;
              t += (uu < 64 && vv < 32 ? 0.1 : -0.14) * e;
              h -= 0.3 * e;
            }
            if (r() < 0.012) t -= 0.3;
            px(x, y, grad(KALK, t), 1, h);
          }
        for (let k = 0; k < 14; k++) {
          const x = r() * S;
          const y0 = Math.floor(r() * 4) * 64 + 3;
          const len = 12 + r() * 40;
          for (let y = 0; y < len; y++) px(x + Math.sin(y * 0.2) * 0.6, y0 + y, 0x6e6248, 0.28 * (1 - y / len));
        }
        for (let k = 0; k < 6; k++) {
          const x = r() * S;
          const y = Math.floor(r() * 4) * 64 + 62;
          for (let i = 0; i < 14; i++) pebble(px, x + i + r() * 3, y - r() * 3, 1, 1, i % 2 ? 0x4e6e2c : 0x678a38, 0.5);
        }
      });
    case 'glyphe':
      // Fries mit eigenem Stufenmuster in Rot und Türkis auf Kalkstein, Farbe verwittert
      return make(name, (px, r, S) => {
        const n = fbm(r, S, 1, 1, 7, 2);
        const wear = fbm(r, S, 1, 1, 5, 8);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            let c = grad(KALK, n(x, y) * 0.5 + 0.35 + (r() - 0.5) * 0.06);
            let h = 0.6;
            if (y < 8 || y >= S - 8) {
              c = shadeC(c, 0.62);
              h = 0.1;
            } else if (y < 24 || y >= S - 24) {
              c = shadeC(c, 1.06);
              h = 0.85;
            } else {
              const uu = Math.floor(x / 8) % 16;
              const vv = Math.floor((y - 24) / 8);
              const tri = uu < 8 ? uu : 15 - uu;
              const step = Math.floor(tri / 2) * 3 + 2;
              let col = 0xc29a48;
              if (vv <= step && vv >= step - 2) col = 0x1f8e88;
              else if (vv > step) col = 0x9a3226;
              h = col === 0x1f8e88 ? 0.75 : col === 0x9a3226 ? 0.5 : 0.62;
              c = wear(x, y) > 0.7 ? c : shadeC(col, 0.8 + n(x, y) * 0.35);
            }
            px(x, y, c, 1, h);
          }
      });
    case 'rot':
      return make(name, (px, r, S) => {
        const n = fbm(r, S, 1, 1, 7, 2);
        const pal = [0x5a1810, 0x6e1e16, 0x82261c, 0x962e22, 0xa83628, 0xb8402e, 0xc44c38];
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const t = n(x, y);
            if (t > 0.8) px(x, y, grad(KALK, t - 0.25), 1, 0.3);
            else px(x, y, shadeC(grad(pal, t * 1.05 + (r() - 0.5) * 0.08), edgeK(x, y, S)), 1, 0.6);
          }
        for (let i = 0; i < 5; i++) wander(px, r, r() * S, r() * S, 20 + r() * 40, r() * 6, 0x3a100a, 0.1, 0.9);
      });
    case 'inka':
      // Fugenlos gesetzte, unregelmässige Steine mit gewölbten Flächen (Ruinen)
      return make(name, (px, r, S) => {
        const n = fbm(r, S, 1, 1, 7, 2);
        const v = voronoi(r, S, 3, 1.15);
        const tone = Array.from({ length: v.n }, () => r() * 0.3);
        const pal = STEIN.map((c) => mixC(c, 0x9a8a6a, 0.25));
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const k = y * S + x;
            const gap = v.f2[k] - v.f1[k];
            const bulge = clamp01(gap / 40);
            let t = tone[v.id[k]] + n(x, y) * 0.4 + 0.15 + Math.sqrt(bulge) * 0.15 + (r() - 0.5) * 0.08;
            if (gap < 2) {
              px(x, y, 0x1e1c18, 1, 0);
              continue;
            }
            if (gap < 12) t += (v.dx[k] + v.dy[k] < 0 ? 0.1 : -0.15) * (1 - gap / 12);
            px(x, y, grad(pal, t), 1, 0.2 + Math.sqrt(bulge) * 0.8);
          }
        const ln = fbm(r, S, 1, 1, 4, 4);
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (ln(x, y) > 0.82) px(x, y, 0x5e7a36, 0.7, 0.6);
      });
    case 'rinde':
      // Rinde: senkrechte Borke mit tiefen, wellenden Furchen, faserige Rippen, Licht an der linken Kante
      return make(name, (px, r, S) => {
        const fib = fbm(r, S, 4, 0.5, 5, 2);
        const wob = tileNoise(r, S, 1, 4);
        const wob2 = tileNoise(r, S, 3, 8);
        const cols = 5;
        const w = S / cols;
        const shift = Array.from({ length: cols }, () => r() * 6);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const xx = x + (wob(x, y) - 0.5) * 14 + (wob2(x, y) - 0.5) * 5;
            const ci = ((Math.floor(xx / w) % cols) + cols) % cols;
            const uu = ((((xx + shift[ci]) % w) + w) % w) / w;
            const ridge = Math.sin(uu * Math.PI);
            let t = 0.2 + ridge * 0.45 + fib(x, y) * 0.35 + (r() - 0.5) * 0.06;
            let h = ridge * 0.8 + fib(x, y) * 0.2;
            if (ridge < 0.25) {
              t = 0.02 + ridge * 0.3;
              h = ridge * 0.4;
            } else if (uu < 0.3) t += 0.1;
            // Querrisse in der Borke
            if ((y + ci * 23) % 41 < 1.5 && ridge > 0.4) {
              t -= 0.25;
              h -= 0.3;
            }
            px(x, y, grad(RINDE, t), 1, h);
          }
        const ln = fbm(r, S, 1, 1, 4, 3);
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (ln(x, y) > 0.8) px(x, y, ln(x, y) > 0.88 ? 0x7a9046 : 0x56702e, 0.6, 0.7);
      }, false, P);
    case 'holz_oben':
      // Schnittfläche: Jahresringe, Trockenrisse, Rindenrand
      return make(name, (px, r, S) => {
        const n = fbm(r, S, 1, 1, 5, 2);
        const c0 = (S - 1) / 2;
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const d = Math.hypot(x - c0, y - c0) + n(x, y) * 5;
            const rim = Math.max(Math.abs(x - c0), Math.abs(y - c0));
            if (rim > S / 2 - 8) {
              px(x, y, grad(RINDE, n(x, y) * 0.5 + 0.15), 1, 0.4);
              continue;
            }
            const ring = (d / 7) % 1;
            const t = 0.6 + Math.cos(ring * Math.PI * 2) * 0.12 - (d / S) * 0.4 + n(x, y) * 0.2 + (r() - 0.5) * 0.05;
            px(x, y, grad(HOLZ, t), 1, 0.5 + Math.cos(ring * Math.PI * 2) * 0.1);
          }
        for (let k = 0; k < 4; k++) {
          const a = r() * Math.PI * 2;
          stroke(px, c0 + Math.cos(a) * 6, c0 + Math.sin(a) * 6, 20 + r() * 25, a, () => 0x2a180c, () => 0, 1);
        }
      }, false, P);
    case 'laub':
      return make(name, paintLeaves([0x0c2410, 0x143416, 0x1c461c, 0x265822, 0x316c28, 0x3c7e30, 0x4a9038, 0x5ea444, 0x78b656], 230, true), true, P);
    case 'laub2':
      return make(name, (px, r, S) => {
        paintLeaves([0x1c3410, 0x284616, 0x34581c, 0x426a22, 0x507c28, 0x5e8e30, 0x6e9e3a, 0x86b04a, 0xa0c060], 230, true)(px, r, S);
        for (let i = 0; i < 14; i++) {
          const x = r() * S;
          const y = r() * S;
          for (let l = 0; l < 5; l++) leaf(px, x + Math.cos(l * 1.26) * 2.5, y + Math.sin(l * 1.26) * 2.5, 2.6, 1.9, l * 1.26, 0xf2d050, 0.95);
          pebble(px, x, y, 1, 1, 0xc07a20, 1);
        }
      }, true, P);
    case 'nadel':
      // Nadelzweige: Zweig mit vielen schrägen Nadeln, hinten dunkel, vorne hell
      return make(name, (px, r, S) => {
        const pal = [0x0e2418, 0x14301e, 0x1c3e26, 0x244c2e, 0x2e5c38, 0x3a6e42, 0x4a824e, 0x5e965e];
        const n = fbm(r, S, 1, 1, 5, 2);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            if (n(x, y) < 0.34) continue;
            px(x, y, grad(pal, n(x, y) * 0.25), 1, 0.15);
          }
        for (let layer = 0; layer < 3; layer++)
          for (let k = 0; k < 26; k++) {
            const x = r() * S;
            const y = r() * S;
            const ang = Math.PI / 2 + (r() - 0.5) * 1.2;
            const len = 14 + r() * 14;
            const base = 0.25 + layer * 0.2 + r() * 0.15;
            stroke(px, x, y, len, ang, () => 0x3a2a1a, () => 0.5 + layer * 0.15, 1);
            for (let s = 0; s < len; s += 1.6)
              for (const side of [-1, 1]) {
                const bx = x + Math.cos(ang) * s;
                const by = y + Math.sin(ang) * s;
                stroke(px, bx, by, 4 + r() * 3, ang + side * (0.9 + r() * 0.3), (t) => grad(pal, base + t * 0.3), (t) => 0.5 + layer * 0.15 + t * 0.15, 1);
              }
          }
      }, true, P);
    case 'beeren':
      return make(name, (px, r, S) => {
        paintLeaves([0x142a14, 0x1c381a, 0x244822, 0x2e5a2a, 0x3a6c32, 0x467e3c, 0x568e48], 200, false)(px, r, S);
        for (let i = 0; i < 16; i++) {
          const x = r() * S;
          const y = r() * S;
          for (let b = 0; b < 5; b++) pebble(px, x + (b % 3) * 5 + r() * 2, y + Math.floor(b / 3) * 5 + r() * 2, 3, 3, b % 2 ? 0x5a2484 : 0x6e2e9a, 0.8);
        }
      }, false, P);
    case 'erz':
      return make(name, (px, r, S) => {
        paintStone(3, false)(px, r, S);
        for (let i = 0; i < 10; i++) {
          const x = r() * S;
          const y = r() * S;
          for (let k = 0; k < 4; k++) pebble(px, x + r() * 10, y + r() * 8, 2 + Math.floor(r() * 3), 2 + Math.floor(r() * 2), r() < 0.5 ? 0xd88a40 : 0xb86a2c, 0.85);
          px(x + 2, y + 1, 0xffe8b0, 1, 1);
        }
      }, false, P);
    case 'wasser':
      return make(name, (px, r) => {
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) {
            const wave = (x + y * 2) % 8 === 0 && r() < 0.6;
            px(x, y, wave ? 0xcfe8f0 : [0xffffff, 0xe8f2f6, 0xdbe9f0][Math.floor(r() * 3)]);
          }
      }, false, N, true);
    case 'wolke':
      return make(name, (px, r) => {
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) px(x, y, r() < 0.83 ? 0xffffff : 0xf2f4f8);
      }, false, N, true);
    case 'rauschen':
      // Feines Fellrauschen für die Tiere; die Farbe kommt aus den Vertexfarben
      return make(name, (px, r) => {
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) px(x, y, [0xffffff, 0xf4f4f4, 0xe8e8e8, 0xdcdcdc][Math.floor(r() * r() * 4)]);
      }, false, N, true);
    case 'palmstamm':
      // Palmstamm: überlappende Blattansätze in versetzten Reihen, faserig
      return make(name, (px, r, S) => {
        const n = fbm(r, S, 2, 1, 5, 2);
        const pal = [0x2e2014, 0x3e2e1c, 0x4e3a24, 0x5e482e, 0x6e5638, 0x7e6442, 0x8e724c, 0x9e8058, 0xae8e66];
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const row = Math.floor(y / 24);
            const off = row % 2 ? 16 : 0;
            const uu = ((x + off) % 32) / 32;
            const vv = (y % 24) / 24;
            const vee = Math.abs(uu - 0.5) * 0.7;
            let t = 0.35 + n(x, y) * 0.3 + (1 - vv) * 0.3 + (r() - 0.5) * 0.06;
            let h = 0.9 - vv * 0.7;
            if (vv > 0.88 || (vv > 0.62 && vv > 0.95 - vee)) {
              t = 0.05;
              h = 0;
            }
            if (Math.floor(x + n(x, y) * 4) % 3 === 0) t -= 0.05;
            px(x, y, grad(pal, t), 1, h);
          }
      }, false, P);
    case 'palmblatt':
      return make(name, (px, r, S) => {
        const pal = [0x163c12, 0x1e4c18, 0x285c1e, 0x326e24, 0x3e802c, 0x4c9236, 0x5ea442, 0x74b452];
        const c0 = (S - 1) / 2;
        // Fiederblättchen schräg zur Mittelrippe
        for (let y = -10; y < S + 10; y += 5)
          for (const side of [-1, 1]) {
            const lv = r();
            const ang = side < 0 ? Math.PI - 0.55 : 0.55;
            const len = S / 2 - 4 - r() * 6;
            for (let w = -1.5; w <= 1.5; w += 0.7) stroke(px, c0 + side * 2, y + w, len, ang, (t) => grad(pal, 0.3 + lv * 0.3 + (w < 0 ? 0.15 : 0) - t * 0.15), (t) => 0.7 - t * 0.3, 1);
          }
        for (let y = 0; y < S; y++) for (let o = -2; o <= 2; o++) px(c0 + o, y, o < 0 ? 0xb4c060 : 0x8a9a3a, 1, 1);
      }, true, P);
    case 'bluete':
      return make(name, (px, r, S) => {
        paintLeaves([0x4a0e22, 0x6a1632, 0x8a2044, 0xa82c56, 0xc23c68, 0xd8527c, 0xe86e94, 0xf490ae, 0xfab8cc], 220, false, 0.8)(px, r, S);
        for (let i = 0; i < 40; i++) pebble(px, r() * S, r() * S, 1, 1, i % 3 ? 0xf8e070 : 0xfff6c0, 1);
      }, false, P);
    case 'ziegel':
    case 'ziegel_seite':
      // Gebrannte Tonziegel in versetzten Reihen, gerundete Unterkante mit Schatten, Moos und Flechten
      return make(name, (px, r, S) => {
        const n = fbm(r, S, 1, 1, 6, 2);
        const pal = [0x4a160e, 0x5e1e12, 0x722818, 0x86321e, 0x983c24, 0xa8482c, 0xb65636, 0xc46644, 0xd07856];
        const tone = Array.from({ length: 64 }, () => r() * 0.22 - 0.11);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const row = Math.floor(y / 32);
            const off = row % 2 ? 16 : 0;
            const uu = (x + off) % 32;
            const vv = y % 32;
            const id = row * 4 + Math.floor(((x + off) % S) / 32);
            // gerundete Unterkante: Ziegel endet in der Mitte tiefer
            const bottom = 26 + Math.sqrt(Math.max(0, 1 - ((uu - 15.5) / 16) ** 2)) * 5;
            let t = 0.7 - vv * 0.012 + n(x, y) * 0.25 + tone[id % 64] + (r() - 0.5) * 0.07;
            let h = 0.4 + (vv / 32) * 0.5;
            if (vv > bottom - 2.5 && vv <= bottom) t -= 0.12;
            if (vv > bottom) {
              t = 0.12 - (vv - bottom) * 0.02;
              h = 0.1;
            }
            if (uu < 1.2 || uu > 30.8) {
              t = 0.08;
              h = 0.15;
            }
            if (name === 'ziegel_seite' && y < 12) {
              px(x, y, grad(HOLZ, n(x, y) * 0.4), 1, 0.2);
              continue;
            }
            px(x, y, grad(pal, t), 1, h);
          }
        const ln = fbm(r, S, 1, 1, 4, 4);
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (ln(x, y) > 0.84) px(x, y, ln(x, y) > 0.9 ? 0x8a9a58 : 0x5e7234, 0.65, 0.55);
      }, false, P);
    case 'planke':
      // Bretter: feine Maserung, Astlöcher, Fugen, Stossfugen und Nägel
      return make(name, (px, r, S) => {
        const grain = fbm(r, S, 0.25, 3, 5, 2);
        const tone = Array.from({ length: 8 }, () => r() * 0.22 - 0.11);
        const ends = Array.from({ length: 4 }, () => Math.floor(r() * S));
        const knots = Array.from({ length: 3 }, () => [r() * S, Math.floor(r() * 4) * 32 + 10 + r() * 10] as const);
        for (let y = 0; y < S; y++)
          for (let x = 0; x < S; x++) {
            const row = Math.floor(y / 32);
            let gy = y + grain(x, y) * 30;
            for (const [kx, ky] of knots) {
              const d = Math.hypot(x - kx, (y - ky) * 2);
              if (d < 14) gy += (14 - d) * 0.8 * Math.sign(y - ky);
            }
            const line = Math.sin(gy * 1.1) * 0.5 + 0.5;
            let t = 0.45 + line * 0.12 + grain(x, y) * 0.25 + tone[row] + (r() - 0.5) * 0.04;
            let h = 0.6 + line * 0.1;
            const vv = y % 32;
            if (vv > 29.5) {
              t = 0.03;
              h = 0;
            } else if (vv < 1.5) t += 0.1;
            else if (vv > 27.5) t -= 0.1;
            if (Math.abs(x - ends[row]) < 1) {
              t = 0.05;
              h = 0.05;
            }
            for (const [kx, ky] of knots) {
              const d = Math.hypot(x - kx, (y - ky) * 1.6);
              if (d < 3.5) t -= 0.3 * (1 - d / 3.5);
            }
            px(x, y, grad(HOLZ, t), 1, h);
          }
        for (let row = 0; row < 4; row++) for (const x of [ends[row] - 7, ends[row] + 7]) pebble(px, x, row * 32 + 15, 2, 2, 0x8a8a90, 0.9);
      }, false, P);
  }
  return sprite(name);
}

/** Pflanzen als durchsichtige Sprites (über Kreuz gestellte Flächen) */
export function sprite(name: string): THREE.CanvasTexture {
  const S = SP;
  const base = S - 1;
  switch (name) {
    case 'p_gras':
      return make(name, (px, r) => {
        for (let k = 0; k < 40; k++) {
          const x = 4 + r() * (S - 8);
          const h = 20 + r() * 40;
          const ang = -Math.PI / 2 + (r() - 0.5) * 0.7;
          const lv = r();
          stroke(px, x, base, h, ang, (t) => grad(GRAS, 0.2 + lv * 0.35 + t * 0.45), () => 0.5, 1, 2);
        }
      }, true, S);
    case 'p_blumen':
      return make(name, (px, r) => {
        const cols = [0xe04a3a, 0xf0c030, 0xe070b0, 0xf8f8f0, 0x7a6ae0];
        for (let k = 0; k < 6; k++) {
          const x = 6 + k * 10 + r() * 4;
          const h = 22 + r() * 26;
          const ang = -Math.PI / 2 + (r() - 0.5) * 0.3;
          stroke(px, x, base, h, ang, (t) => grad(GRAS, 0.3 + t * 0.3), () => 0.5, 1, 2);
          leaf(px, x - 4, base - h * 0.4, 5, 2, Math.PI + 0.5, GRAS[5], 0.5);
          const tx = x + Math.cos(ang) * h;
          const ty = base + Math.sin(ang) * h;
          const c = cols[Math.floor(r() * cols.length)];
          for (let l = 0; l < 6; l++) leaf(px, tx + Math.cos(l * 1.05) * 3, ty + Math.sin(l * 1.05) * 3, 3.4, 2.2, l * 1.05, c, 0.8);
          pebble(px, tx, ty, 1, 1, 0xf0c838, 1);
        }
      }, true, S);
    case 'p_farn':
      return make(name, (px, r) => {
        for (const side of [-1, 1])
          for (let f = 0; f < 2; f++) {
            const ang = -Math.PI / 2 + side * (0.35 + f * 0.45);
            const len = 50 - f * 12;
            stroke(px, 32, base, len, ang, () => 0x2a5a20, () => 0.6, 1, 2);
            for (let s = 4; s < len; s += 3) {
              const bx = 32 + Math.cos(ang) * s;
              const by = base + Math.sin(ang) * s;
              const l = (1 - s / len) * 9 + 2;
              for (const d of [-1, 1]) leaf(px, bx + Math.cos(ang + d * 1.3) * l * 0.5, by + Math.sin(ang + d * 1.3) * l * 0.5, l * 0.5, 1.4, ang + d * 1.3, r() < 0.5 ? 0x3c8434 : 0x4c9a3c, 0.6);
            }
          }
      }, true, S);
    case 'p_blatt':
      return make(name, (px) => {
        // Grosse, breite Dschungelblätter mit Mittelrippe und Stiel
        for (const [cx, cy, s, a] of [[20, 36, 16, 2.4], [44, 30, 16, 0.75], [32, 16, 13, -Math.PI / 2]] as const) {
          stroke(px, 32, base, Math.hypot(cx - 32, cy - base), Math.atan2(cy - base, cx - 32), () => 0x3a6a24, () => 0.5, 1, 2);
          leaf(px, cx, cy, s, s * 0.55, a, 0x3c8c30, 0.6);
        }
      }, true, S);
    case 'p_mais':
      return make(name, (px) => {
        for (const x of [16, 46]) {
          stroke(px, x, base, S, -Math.PI / 2, (t) => (t > 0.9 ? 0xc8b060 : 0x5a9a30), () => 0.6, 1, 2);
          for (let k = 0; k < 5; k++) {
            const y = base - 10 - k * 10;
            const d = k % 2 ? 1 : -1;
            leaf(px, x + d * 9, y + 2, 11, 2.4, d > 0 ? 0.35 : Math.PI - 0.35, 0x6aaa3a, 0.6);
          }
          for (let y = 26; y < 40; y += 2) {
            pebble(px, x + 4, y, 1, 1, 0xf0c840, 0.9);
            pebble(px, x + 6, y + 1, 1, 1, 0xe0b030, 0.9);
          }
        }
      }, true, S);
    case 'p_faser':
      return make(name, (px, r) => {
        for (let k = 0; k < 26; k++) {
          const x = 8 + r() * (S - 16);
          const lean = (r() - 0.5) * 0.5;
          const h = 34 + r() * 16;
          const tip = mixC(0xd8d0a0, 0xf0e8c4, r());
          stroke(px, x, base, h, -Math.PI / 2 + lean, (t) => (t > 0.8 ? tip : grad([0x5a7a30, 0x7a9a40, 0x9ab050], t * 1.2)), () => 0.5, 1, 1);
        }
      }, true, S);
  }
  return make('leer', () => undefined, true, N);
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
  // Stärke je Pixel: bei vielen Pixeln pro Meter sind Höhenschritte kleiner, darum skaliert
  const k = BUMP[name] * (S / 64);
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
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  normCache.set(name, t);
  return t;
}

/** Lambert-Material mit Textur und Reliefkarte; gecacht pro Name */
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
