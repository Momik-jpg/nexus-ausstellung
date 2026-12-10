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

function make(name: string, paint: Paint, transparent = false, size = N): THREE.CanvasTexture {
  const hit = cache.get(name);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d')!;
  if (!transparent) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, size, size);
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


/** Hochauflösende Blocktexturen: 32 × 32 Pixel pro Block */
const H = 32;

/** Kachelbares Wertrauschen (0..1) in einem Raster von `cells` Zellen über die Textur */
function tileNoise(r: () => number, cells: number): (x: number, y: number) => number {
  const g = Array.from({ length: cells * cells }, () => r());
  const at = (i: number, j: number) => g[((j % cells) + cells) % cells * cells + (((i % cells) + cells) % cells)];
  return (x, y) => {
    const fx = (x / H) * cells;
    const fy = (y / H) * cells;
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

/** Mehrstufiges Rauschen: grosse Flecken, mittlere Büschel, Pixelkörnung */
function layered(r: () => number): (x: number, y: number) => number {
  const a = tileNoise(r, 2);
  const b = tileNoise(r, 4);
  const c = tileNoise(r, 8);
  return (x, y) => a(x, y) * 0.35 + b(x, y) * 0.35 + c(x, y) * 0.2 + r() * 0.1;
}

/** Farbe aus einer Palette von dunkel nach hell */
function rampC(pal: number[], t: number): number {
  const i = Math.max(0, Math.min(pal.length - 1, Math.floor(t * pal.length)));
  return pal[i];
}

/** Helligkeit eines Farbwerts ändern */
function shadeC(c: number, k: number): number {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
}

/** Leichte Kantenschattierung, damit einzelne Blöcke auf grossen Flächen lesbar bleiben */
function bevel(x: number, y: number, c: number): number {
  if (x === 0 || y === 0) return shadeC(c, 1.07);
  if (x === H - 1 || y === H - 1) return shadeC(c, 0.9);
  return c;
}

/** Fläche aus Rauschen und Palette, mit Kantenschattierung */
function hqSurface(pal: number[], extra?: (px: (x: number, y: number, c: number) => void, r: () => number, n: (x: number, y: number) => number) => void, bev = true): Paint {
  return (px, r) => {
    const n = layered(r);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < H; x++) {
        const c = rampC(pal, n(x, y));
        px(x, y, bev ? bevel(x, y, c) : c);
      }
    extra?.((x, y, c) => px(((x % H) + H) % H, ((y % H) + H) % H, c), r, n);
  };
}

/** Blätter mit Lücken: Pixel in dunklen Rauschtälern bleiben durchsichtig */
function holes(paint: Paint): Paint {
  return (px, r) => {
    const n = tileNoise(rng(77), 8);
    paint((x, y, c, a) => {
      if (n(x, y) < 0.22 && x > 0 && y > 0 && x < H - 1 && y < H - 1) return;
      px(x, y, c, a);
    }, r);
  };
}

/** Grashalme: kurze helle und dunkle Striche */
function blades(px: (x: number, y: number, c: number) => void, r: () => number, light: number, dark: number, count: number): void {
  for (let k = 0; k < count; k++) {
    const x = Math.floor(r() * H);
    const y = Math.floor(r() * H);
    px(x, y, light);
    px(x, y + 1, dark);
  }
}

/** Grasüberhang an der Seite: unregelmässige Kante mit Tropfen und Schattenlinie */
function grassSide(gpal: number[], dpal: number[]): Paint {
  return (px, r) => {
    const nd = layered(r);
    const ng = layered(r);
    const edge: number[] = [];
    for (let x = 0; x < H; x++) edge.push(5 + Math.floor(r() * 3) + (r() < 0.18 ? 3 + Math.floor(r() * 4) : 0));
    for (let x = 1; x < H - 1; x++) if (edge[x] > edge[x - 1] + 3 && edge[x] > edge[x + 1] + 3) edge[x] = Math.max(edge[x - 1], edge[x + 1]) + 3;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < H; x++) {
        let c: number;
        if (y < edge[x]) c = rampC(gpal, ng(x, y) * (1 - y / 40) + 0.12);
        else if (y === edge[x]) c = shadeC(rampC(dpal, nd(x, y)), 0.72);
        else c = rampC(dpal, nd(x, y));
        px(x, y, bevel(x, y, c));
      }
    // Steinchen in der Erde
    for (let i = 0; i < 6; i++) {
      const x = Math.floor(r() * (H - 2));
      const y = 14 + Math.floor(r() * (H - 16));
      px(x, y, 0x9c9184);
      px(x + 1, y, 0x857a6e);
      px(x, y + 1, 0x6e6458);
    }
  };
}

/** Pflastersteine/Felsen: Zellen mit hellen Ober- und dunklen Unterkanten */
function cobble(pal: number[], cells: number, joint: number, r0?: number): Paint {
  return (px, r) => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i < cells; i++) pts.push([r() * H, r() * H, (r0 ?? 0) + r() * 0.6]);
    const n = layered(r);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < H; x++) {
        let best = 1e9;
        let second = 1e9;
        let bi = 0;
        let bx = 0;
        let by = 0;
        for (let i = 0; i < pts.length; i++)
          for (const ox of [-H, 0, H])
            for (const oy of [-H, 0, H]) {
              const dx = x - pts[i][0] - ox;
              const dy = y - pts[i][1] - oy;
              const d = Math.hypot(dx, dy);
              if (d < best) {
                second = best;
                best = d;
                bi = i;
                bx = dx;
                by = dy;
              } else if (d < second) second = d;
            }
        const edge = second - best;
        let c = rampC(pal, pts[bi][2] * 0.6 + n(x, y) * 0.5);
        if (edge < 1.2) c = joint;
        else if (edge < 2.4) c = shadeC(c, by + bx < 0 ? 1.12 : 0.82);
        px(x, y, c);
      }
  };
}

const GRASS = [0x6fa83c, 0x5f9a34, 0x7cb446, 0x568c2e];

/** Blocktexturen nach Name */
export function tex(name: string): THREE.CanvasTexture {
  switch (name) {
    case 'gras':
      return make(name, hqSurface([0x3f7a26, 0x4f8c2e, 0x5c9c34, 0x68a83c, 0x76b446, 0x86c052], (px, r) => blades(px, r, 0x9ad060, 0x3a6e22, 40)), false, H);
    case 'gras2':
      return make(name, hqSurface([0x23501a, 0x2c5f20, 0x356d26, 0x3f7b2c, 0x4a8834, 0x58963c], (px, r) => blades(px, r, 0x6aa844, 0x1e4416, 44)), false, H);
    case 'erde':
      return make(name, hqSurface([0x5a3c24, 0x664428, 0x744e30, 0x825a38, 0x906442], (px, r) => {
        for (let i = 0; i < 7; i++) {
          const x = Math.floor(r() * H);
          const y = Math.floor(r() * H);
          px(x, y, 0xa49684);
          px(x + 1, y, 0x8a7c6a);
          px(x, y + 1, 0x6a5e50);
        }
      }), false, H);
    case 'gras_seite':
      return make(name, grassSide([0x4f8c2e, 0x5c9c34, 0x68a83c, 0x76b446, 0x86c052], [0x5a3c24, 0x664428, 0x744e30, 0x825a38, 0x906442]), false, H);
    case 'gras2_seite':
      return make(name, grassSide([0x2c5f20, 0x356d26, 0x3f7b2c, 0x4a8834, 0x58963c], [0x5a3c24, 0x664428, 0x744e30, 0x825a38, 0x906442]), false, H);
    case 'sand':
      return make(name, (px, r) => {
        const n = layered(r);
        const pal = [0xcdb67a, 0xd8c486, 0xe2cf94, 0xead9a4, 0xf2e4b6];
        for (let y = 0; y < H; y++)
          for (let x = 0; x < H; x++) {
            // Windrippel
            const rip = Math.sin(((x + y * 0.5) / H) * Math.PI * 2 * 4 + n(x, y) * 3) * 0.12;
            px(x, y, bevel(x, y, rampC(pal, n(x, y) + rip)));
          }
        for (let i = 0; i < 10; i++) px(Math.floor(r() * H), Math.floor(r() * H), r() < 0.5 ? 0xb8a070 : 0xfff4d0);
      }, false, H);
    case 'kies':
      return make(name, cobble([0x4e4a42, 0x6e695f, 0x8a8478, 0xa49d8e, 0xb8ae98], 26, 0x3a362f), false, H);
    case 'stein':
      return make(name, (px, r) => {
        const n = layered(r);
        const pal = [0x5e5e5a, 0x6f6f6b, 0x7e7e7a, 0x8d8d88, 0x9a9a95, 0xa8a8a2];
        for (let y = 0; y < H; y++)
          for (let x = 0; x < H; x++) {
            // Gesteinsschichten
            const strata = Math.sin((y / H) * Math.PI * 2 * 3 + n(x, y) * 4) * 0.1;
            px(x, y, bevel(x, y, rampC(pal, n(x, y) + strata)));
          }
        for (let k = 0; k < 4; k++) {
          let x = Math.floor(r() * H);
          let y = Math.floor(r() * H);
          for (let st = 0; st < 7; st++) {
            px(x & 31, y & 31, 0x4a4a46);
            px((x + 1) & 31, y & 31, 0xb4b4ae);
            x += r() < 0.5 ? 1 : r() < 0.5 ? -1 : 0;
            y += 1;
          }
        }
      }, false, H);
    case 'schnee':
      return make(name, hqSurface([0xcfd8e4, 0xdde4ee, 0xe8eef5, 0xf2f6fa, 0xffffff], (px, r) => {
        for (let i = 0; i < 8; i++) px(Math.floor(r() * H), Math.floor(r() * H), 0xffffff);
      }), false, H);
    case 'schnee_seite':
      return make(name, grassSide([0xdde4ee, 0xe8eef5, 0xf2f6fa, 0xffffff], [0x5e5e5a, 0x6f6f6b, 0x7e7e7a, 0x8d8d88, 0x9a9a95]), false, H);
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
      // Kalkstein-Quader im Verband (Pyramiden), mit Kantenlicht und Verwitterung
      return make(name, (px, r) => {
        const n = layered(r);
        const pal = [0xb8a984, 0xc6b790, 0xcfc09a, 0xd9cca8, 0xe2d6b4];
        for (let y = 0; y < H; y++)
          for (let x = 0; x < H; x++) {
            const row = Math.floor(y / 8);
            const off = row % 2 ? 8 : 0;
            const u = (x + off) % 16;
            const v = y % 8;
            let c = rampC(pal, n(x, y) * 0.8 + ((row * 5 + Math.floor((x + off) / 16) * 3) % 4) * 0.06);
            if (v === 7 || u === 15) c = 0x8a7d62;
            else if (v === 0 || u === 0) c = shadeC(c, 1.08);
            else if (v === 6 || u === 14) c = shadeC(c, 0.9);
            if (r() < 0.02) c = 0x8e9a70;
            px(x, y, c);
          }
      }, false, H);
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
        const n = layered(r);
        const pal = [0x3e2a18, 0x4e3620, 0x5e4226, 0x6a4a2c, 0x765332, 0x84603a];
        const furrows = Array.from({ length: 6 }, () => Math.floor(r() * H));
        for (let y = 0; y < H; y++)
          for (let x = 0; x < H; x++) {
            const wob = Math.round(Math.sin(y * 0.4 + x) * 0.8);
            const f = furrows.some((fx) => Math.abs(((x + wob - fx + H) % H)) < 1);
            const c = f ? 0x2e1e10 : rampC(pal, n(x, y) * 0.7 + (x % 5) / 12);
            px(x, y, c);
          }
      }, false, H);
    case 'holz_oben':
      return make(name, (px, r) => {
        const n = layered(r);
        for (let y = 0; y < H; y++)
          for (let x = 0; x < H; x++) {
            const d = Math.hypot(x - 15.5, y - 15.5) + n(x, y) * 2;
            const ring = Math.floor(d / 2.2) % 2;
            px(x, y, Math.max(Math.abs(x - 15.5), Math.abs(y - 15.5)) > 13.5 ? rampC([0x4e3620, 0x5e4226, 0x6a4a2c], n(x, y)) : ring ? 0xb48c58 : 0x9a7444);
          }
      }, false, H);
    case 'laub':
      return make(name, holes(cobble([0x1a4a1c, 0x24622a, 0x2f7a2c, 0x3a8c34, 0x4a9a3a, 0x5aac44], 22, 0x123a14, 0.3)), true, H);
    case 'laub2':
      return make(name, (px, r) => {
        holes(cobble([0x36621c, 0x447a24, 0x4f8a2a, 0x5c9a30, 0x6aa838], 20, 0x24481a, 0.3))(px, r);
        for (let i = 0; i < 9; i++) {
          const x = Math.floor(r() * (H - 1));
          const y = Math.floor(r() * (H - 1));
          px(x, y, 0xf0d050);
          px(x + 1, y, 0xd8b030);
          px(x, y + 1, 0xc89a28);
        }
      }, true, H);
    case 'nadel':
      return make(name, (px, r) => {
        const n = layered(r);
        const pal = [0x163222, 0x1e4430, 0x26523a, 0x2e6044, 0x386e4e];
        for (let y = 0; y < H; y++)
          for (let x = 0; x < H; x++) if (n(x, y) > 0.2 || r() < 0.5) px(x, y, rampC(pal, n(x, y) + (((x + y) % 4 === 0) ? 0.18 : 0) - (((x - y + 64) % 6 === 0) ? 0.15 : 0)));
      }, true, H);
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
        cobble([0x5e5e5a, 0x6f6f6b, 0x7e7e7a, 0x8d8d88, 0x9a9a95], 10, 0x46463f)(px, r);
        for (let i = 0; i < 9; i++) {
          const x = Math.floor(r() * (H - 2));
          const y = Math.floor(r() * (H - 2));
          px(x, y, 0xc87533);
          px(x + 1, y, 0xf0b060);
          px(x, y + 1, 0xa85a28);
          px(x + 1, y + 1, 0xd88540);
        }
      }, false, H);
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
    case 'palmstamm':
      return make(name, (px, r) => {
        const n = layered(r);
        const pal = [0x6a5236, 0x7a603e, 0x8a6e48, 0x9a7c52, 0xa88a5e];
        for (let y = 0; y < H; y++)
          for (let x = 0; x < H; x++) {
            const ring = y % 6;
            let c = rampC(pal, n(x, y) * 0.6 + (ring < 2 ? 0.35 : 0));
            if (ring === 5) c = 0x4e3a24;
            px(x, y, c);
          }
      }, false, H);
    case 'palmblatt':
      return make(name, (px, r) => {
        const n = layered(r);
        for (let y = 0; y < H; y++)
          for (let x = 0; x < H; x++) {
            // Fiederblätter: Mittelrippe und schräge Blättchen mit Lücken
            const rib = Math.abs(x - 15.5) < 1;
            const leaflet = (y + Math.abs(x - 15.5) * 0.6) % 4 < 2.6;
            if (rib) px(x, y, 0x8a9a3a);
            else if (leaflet && Math.abs(x - 15.5) < 15) px(x, y, rampC([0x2e6a20, 0x3a7c28, 0x468e30, 0x56a03a], n(x, y)));
          }
      }, true, H);
    case 'bluete':
      return make(name, (px, r) => {
        cobble([0xb8285a, 0xd03a6e, 0xe05282, 0xf0709a], 18, 0x7a1838, 0.4)(px, r);
        for (let i = 0; i < 14; i++) px(Math.floor(r() * H), Math.floor(r() * H), 0xf8e070);
      }, false, H);
    case 'ziegel':
    case 'ziegel_seite':
      // Rote Tonziegel in versetzten Reihen (Dach), oben mit Licht, unten mit Schattenkante
      return make(name, (px, r) => {
        const n = layered(r);
        const pal = [0x7a2a1c, 0x8e3422, 0xa0402a, 0xb04c30, 0xbe5a3a];
        for (let y = 0; y < H; y++)
          for (let x = 0; x < H; x++) {
            const row = Math.floor(y / 8);
            const off = row % 2 ? 4 : 0;
            const u = (x + off) % 8;
            const v = y % 8;
            let c = rampC(pal, n(x, y) * 0.7 + (((x + off) >> 3) * 7 + row * 3) % 5 * 0.05);
            if (v >= 6) c = shadeC(c, 0.72);
            else if (v === 0) c = shadeC(c, 1.12);
            if (u === 7) c = shadeC(c, 0.78);
            if (name === 'ziegel_seite' && y < 3) c = 0x4a321c;
            if (r() < 0.015) c = 0x6a7a4a;
            px(x, y, c);
          }
      }, false, H);
    case 'planke':
      return make(name, (px, r) => {
        const n = layered(r);
        const pal = [0x7a5634, 0x8e663c, 0x9a7044, 0xa67a4c, 0xb28656];
        for (let y = 0; y < H; y++)
          for (let x = 0; x < H; x++) {
            const row = Math.floor(y / 8);
            const grain = Math.sin(x * 0.5 + row * 7 + n(x, y) * 6) * 0.15;
            let c = rampC(pal, n(x, y) * 0.6 + grain + (row % 2) * 0.1);
            if (y % 8 === 7) c = 0x4a321c;
            else if (y % 8 === 0) c = shadeC(c, 1.1);
            if ((x + row * 13) % 32 === 0) c = 0x4a321c;
            px(x, y, c);
          }
        for (const [x, y] of [[3, 3], [28, 3], [3, 19], [28, 19]]) px(x, y, 0x3a3a3a);
      }, false, H);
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
