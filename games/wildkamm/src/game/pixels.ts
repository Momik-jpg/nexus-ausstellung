// Eigene Pixel-Texturen (16 × 16) für den Blockstil, alle im Code gezeichnet: keine fremden Bilder.
// Jede Textur ist scharf gefiltert (NearestFilter) und kachelt, damit grosse Flächen aus vielen Blöcken bestehen.
import * as THREE from 'three';
import { rng } from '../logic/rng.ts';

const N = 16;
type Paint = (px: (x: number, y: number, c: number, a?: number) => void, r: () => number) => void;

const cache = new Map<string, THREE.CanvasTexture>();

function hex(c: number, k = 1): string {
  const r = Math.min(255, Math.round(((c >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((c >> 8) & 255) * k));
  const b = Math.min(255, Math.round((c & 255) * k));
  return `rgb(${r},${g},${b})`;
}

function make(name: string, paint: Paint, transparent = false): THREE.CanvasTexture {
  const hit = cache.get(name);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d')!;
  if (!transparent) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, N, N);
  }
  let seed = 0;
  for (const ch of name) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const r = rng(seed);
  const px = (x: number, y: number, c: number, a = 1) => {
    ctx.globalAlpha = a;
    ctx.fillStyle = hex(c);
    ctx.fillRect(x, y, 1, 1);
    ctx.globalAlpha = 1;
  };
  paint(px, r);
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(name, t);
  return t;
}

/** Fläche aus einer Palette mit zufälligen Pixeln */
function speckle(palette: number[], weights?: number[]): Paint {
  return (px, r) => {
    const w = weights ?? palette.map(() => 1);
    const sum = w.reduce((a, b) => a + b, 0);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        let roll = r() * sum;
        let i = 0;
        while (roll > w[i] && i < w.length - 1) roll -= w[i++];
        px(x, y, palette[i]);
      }
  };
}

const GRASS = [0x6fa83c, 0x5f9a34, 0x7cb446, 0x568c2e];
const GRASS2 = [0x3f7a2c, 0x356b25, 0x4a8834, 0x2f5f20];
const DIRT = [0x8a5e3a, 0x7a5232, 0x966a44, 0x6c4a2c];
const STONE = [0x8d8d88, 0x7e7e7a, 0x9a9a95, 0x6f6f6b];
const SAND = [0xe2cf94, 0xd8c486, 0xebdaa6, 0xcfba7c];

/** Blocktexturen nach Name */
export function tex(name: string): THREE.CanvasTexture {
  switch (name) {
    case 'gras':
      return make(name, speckle(GRASS, [3, 3, 2, 1]));
    case 'gras2':
      return make(name, speckle(GRASS2, [3, 3, 2, 1]));
    case 'erde':
      return make(name, (px, r) => {
        speckle(DIRT, [3, 3, 2, 2])(px, r);
        for (let i = 0; i < 5; i++) px(Math.floor(r() * N), Math.floor(r() * N), 0x9a8a78);
      });
    case 'gras_seite':
    case 'gras2_seite': {
      const pal = name === 'gras_seite' ? GRASS : GRASS2;
      return make(name, (px, r) => {
        speckle(DIRT, [3, 3, 2, 2])(px, r);
        for (let x = 0; x < N; x++) {
          const d = 3 + Math.floor(r() * 3) - (x % 5 === 0 ? 1 : 0);
          for (let y = 0; y < d; y++) px(x, y, pal[Math.floor(r() * pal.length)]);
        }
      });
    }
    case 'sand':
      return make(name, speckle(SAND, [4, 3, 2, 1]));
    case 'kies':
      return make(name, speckle([0x8a8478, 0x6e695f, 0xa49d8e, 0x5a564e, 0xb8ae98], [3, 3, 2, 2, 1]));
    case 'stein':
      return make(name, (px, r) => {
        speckle(STONE, [3, 3, 2, 1])(px, r);
        // Ein paar dunkle Risse
        for (let k = 0; k < 3; k++) {
          let x = Math.floor(r() * N);
          let y = Math.floor(r() * N);
          for (let s = 0; s < 4; s++) {
            px(x & 15, y & 15, 0x5e5e5a);
            x += r() < 0.5 ? 1 : 0;
            y += 1;
          }
        }
      });
    case 'schnee':
      return make(name, speckle([0xf4f7fb, 0xe6ecf3, 0xffffff, 0xd8e0ea], [4, 3, 2, 1]));
    case 'schnee_seite':
      return make(name, (px, r) => {
        speckle(STONE, [3, 3, 2, 1])(px, r);
        for (let x = 0; x < N; x++) {
          const d = 3 + Math.floor(r() * 4);
          for (let y = 0; y < d; y++) px(x, y, r() < 0.7 ? 0xf2f5fa : 0xdde4ee);
        }
      });
    case 'feld':
      // Ackerboden mit Furchen
      return make(name, (px, r) => {
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) {
            const furrow = y % 4 === 0;
            px(x, y, furrow ? 0x4a3020 : [0x6a4428, 0x5e3c22, 0x74492c][Math.floor(r() * 3)]);
          }
        for (let i = 0; i < 10; i++) px(Math.floor(r() * N), 1 + Math.floor(r() * 4) * 4, 0x6f9a34);
      });
    case 'kalk': {
      // Kalkstein-Quader im Verband (Pyramiden)
      return make(name, (px, r) => {
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) {
            const row = Math.floor(y / 4);
            const off = row % 2 ? 4 : 0;
            const joint = y % 4 === 3 || (x + off) % 8 === 7;
            px(x, y, joint ? 0x9c8f72 : [0xd9cca8, 0xcfc09a, 0xe2d6b4, 0xc6b790][Math.floor(r() * 4)]);
          }
      });
    }
    case 'glyphe': {
      // Fries mit Stufenmuster in Rot und Türkis auf Kalkstein (eigenes Muster)
      return make(name, (px, r) => {
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) {
            let c = [0xd9cca8, 0xcfc09a, 0xe2d6b4][Math.floor(r() * 3)];
            if (y === 0 || y === 15) c = 0x9c8f72;
            else if (y >= 2 && y <= 13) {
              const u = x % 8;
              const v = y - 2;
              // Treppenmäander
              const step = (u < 4 ? u : 7 - u) * 3;
              if (v <= step && v >= step - 2) c = 0x1f9e96;
              else if (v > step) c = 0xa8362a;
              else c = 0xc9a24a;
            }
            px(x, y, c);
          }
      });
    }
    case 'rot':
      return make(name, speckle([0xa8362a, 0x9a2f24, 0xb84232, 0x8c2a20], [3, 3, 2, 1]));
    case 'inka': {
      // Fugenlos gesetzte, unregelmässige Steine (Ruinen)
      return make(name, (px, r) => {
        const cells: [number, number, number][] = [];
        for (let i = 0; i < 7; i++) cells.push([r() * N, r() * N, [0x9a9488, 0x8a8478, 0xa8a294, 0x7e786c][i % 4]]);
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) {
            let best = 1e9;
            let second = 1e9;
            let col = 0;
            for (const [cx, cy, c] of cells)
              for (const ox of [-N, 0, N])
                for (const oy of [-N, 0, N]) {
                  const d = Math.hypot(x - cx - ox, y - cy - oy);
                  if (d < best) {
                    second = best;
                    best = d;
                    col = c;
                  } else if (d < second) second = d;
                }
            px(x, y, second - best < 1.1 ? 0x4e4a42 : r() < 0.15 ? 0x6e6a60 : col);
          }
      });
    }
    case 'rinde':
      return make(name, (px, r) => {
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) px(x, y, x % 4 === 0 || (x % 4 === 2 && r() < 0.3) ? 0x3e2a18 : [0x6a4a2c, 0x5e4226, 0x765332][Math.floor(r() * 3)]);
      });
    case 'holz_oben':
      return make(name, (px) => {
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) {
            const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
            px(x, y, d > 6.5 ? 0x5e4226 : Math.floor(d) % 2 ? 0xa88250 : 0x93703f);
          }
      });
    case 'laub':
      return make(name, speckle([0x2f7a2c, 0x24662a, 0x3a8c34, 0x1c5220, 0x4a9a3a], [3, 3, 2, 2, 1]));
    case 'laub2':
      return make(name, speckle([0x4f8a2a, 0x447a24, 0x5c9a30, 0x36621c, 0xd8c040], [3, 3, 2, 2, 0.4]));
    case 'nadel':
      return make(name, speckle([0x2a5a3a, 0x224e32, 0x336a44, 0x1a3e28], [3, 3, 2, 2]));
    case 'beeren':
      return make(name, (px, r) => {
        speckle([0x3f6b35, 0x355e2c, 0x4a7a3e, 0x2a4e24], [3, 3, 2, 2])(px, r);
        for (let i = 0; i < 7; i++) {
          const x = Math.floor(r() * 15);
          const y = Math.floor(r() * 15);
          px(x, y, 0x6a2d92);
          px(x + 1, y, 0x8a44b2);
        }
      });
    case 'erz':
      return make(name, (px, r) => {
        speckle(STONE, [3, 3, 2, 1])(px, r);
        for (let i = 0; i < 6; i++) {
          const x = Math.floor(r() * 14);
          const y = Math.floor(r() * 14);
          px(x, y, 0xc87533);
          px(x + 1, y, 0xe09a50);
          px(x, y + 1, 0xa85a28);
        }
      });
    case 'wasser':
      return make(name, (px, r) => {
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) {
            const wave = (x + y * 2) % 8 === 0 && r() < 0.6;
            px(x, y, wave ? 0xcfe8f0 : [0xffffff, 0xe8f2f6, 0xdbe9f0][Math.floor(r() * 3)]);
          }
      });
    case 'wolke':
      return make(name, speckle([0xffffff, 0xf2f4f8], [5, 1]));
    case 'rauschen':
      // Feines Fellrauschen für die Tiere; die Farbe kommt aus den Vertexfarben
      return make(name, speckle([0xffffff, 0xf4f4f4, 0xe8e8e8, 0xdcdcdc], [4, 3, 2, 1]));
    case 'planke':
      return make(name, (px, r) => {
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) px(x, y, y % 4 === 3 ? 0x5a3e22 : [0x9a7044, 0x8e663c, 0xa67a4c][Math.floor(r() * 3)]);
      });
  }
  return sprite(name);
}

/** Pflanzen als durchsichtige Sprites (über Kreuz gestellte Flächen) */
export function sprite(name: string): THREE.CanvasTexture {
  switch (name) {
    case 'p_gras':
      return make(name, (px, r) => {
        for (let k = 0; k < 9; k++) {
          const x = 1 + Math.floor(r() * 14);
          const h = 5 + Math.floor(r() * 9);
          for (let y = 0; y < h; y++) px(x + (y > h * 0.6 && k % 2 ? 1 : 0), 15 - y, GRASS[Math.floor(r() * 4)]);
        }
      }, true);
    case 'p_blumen':
      return make(name, (px, r) => {
        const cols = [0xe04a3a, 0xf0c030, 0xe070b0, 0xf8f8f0];
        for (let k = 0; k < 4; k++) {
          const x = 2 + k * 3 + Math.floor(r() * 2);
          const h = 6 + Math.floor(r() * 6);
          for (let y = 0; y < h; y++) px(x, 15 - y, 0x4a8a2c);
          px(x - 1, 15 - Math.floor(h / 2), 0x5c9a34);
          const c = cols[Math.floor(r() * cols.length)];
          const top = 15 - h;
          px(x, top, 0xf8e070);
          px(x - 1, top, c);
          px(x + 1, top, c);
          px(x, top - 1, c);
          px(x, top + 1, c);
        }
      }, true);
    case 'p_farn':
      return make(name, (px) => {
        for (const sx of [-1, 1])
          for (let i = 0; i < 7; i++) {
            const y = 14 - i * 2;
            px(8 + sx * Math.floor(i / 2), y, 0x2f6a28);
            for (let l = 1; l < 6 - Math.floor(i * 0.6); l++) px(8 + sx * (Math.floor(i / 2) + l), y + (l > 3 ? 1 : 0), l % 2 ? 0x3c8434 : 0x2f6a28);
          }
      }, true);
    case 'p_blatt':
      return make(name, (px) => {
        // Grosse, breite Dschungelblätter
        for (const [cx, cy, s] of [[5, 9, 4], [11, 7, 4], [8, 4, 3]] as const)
          for (let y = -s; y <= s; y++)
            for (let x = -s; x <= s; x++) if (Math.abs(x) * 0.7 + Math.abs(y) <= s) px(cx + x, cy + y, x === 0 ? 0x8ac050 : Math.abs(x) + Math.abs(y) > s - 1 ? 0x2a6a24 : 0x3c8c30);
        for (let y = 10; y < 16; y++) px(8, y, 0x3a6a24);
      }, true);
    case 'p_mais':
      return make(name, (px, r) => {
        for (const x of [4, 11]) {
          for (let y = 0; y < 16; y++) px(x, y, y < 3 ? 0xc8b060 : 0x5a9a30);
          for (let k = 0; k < 4; k++) {
            const y = 3 + k * 3;
            const d = k % 2 ? 1 : -1;
            for (let l = 1; l < 4; l++) px(x + d * l, y + (l > 2 ? 1 : 0), 0x6aaa3a);
          }
          px(x + 1, 7, 0xe8c040);
          px(x + 1, 8, 0xe8c040);
          px(x + 1, 9, 0xd0a830);
        }
        void r;
      }, true);
    case 'p_faser':
      return make(name, (px, r) => {
        for (let k = 0; k < 7; k++) {
          const x = 2 + Math.floor(r() * 12);
          for (let y = 0; y < 12; y++) px(x + (y > 8 ? (k % 2 ? 1 : -1) : 0), 15 - y, y > 9 ? 0xd8d0a0 : 0x9ab050);
        }
      }, true);
  }
  return make('leer', () => undefined, true);
}

/** Lambert-Material mit Pixeltextur; gecacht pro Name */
const matCache = new Map<string, THREE.Material>();
export function blockMat(name: string): THREE.MeshLambertMaterial {
  const hit = matCache.get(name);
  if (hit) return hit as THREE.MeshLambertMaterial;
  const m = new THREE.MeshLambertMaterial({ map: tex(name) });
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
