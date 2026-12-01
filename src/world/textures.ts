import * as THREE from 'three';

// Prozedurale, kachelbare Texturen. Alles wird im Browser erzeugt, es gibt keine Bilddateien.

function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

function valueNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period, y = v * period;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const w = (n: number) => ((n % period) + period) % period;
  const a = hash(w(x0), w(y0), seed), b = hash(w(x0 + 1), w(y0), seed);
  const c = hash(w(x0), w(y0 + 1), seed), d = hash(w(x0 + 1), w(y0 + 1), seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export function fbm(u: number, v: number, base: number, octaves: number, seed: number): number {
  let sum = 0, amp = 0.5, norm = 0, p = base;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(u, v, p, seed + o * 17) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function canvasTex(size: number, draw: (img: ImageData) => void, srgb: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  draw(img);
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function normalFromHeight(h: Float32Array, size: number, strength: number): THREE.CanvasTexture {
  return canvasTex(size, (img) => {
    const d = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const l = h[y * size + ((x - 1 + size) % size)], r = h[y * size + ((x + 1) % size)];
        const t = h[((y - 1 + size) % size) * size + x], b = h[((y + 1) % size) * size + x];
        let nx = (l - r) * strength, ny = (t - b) * strength, nz = 1;
        const len = Math.hypot(nx, ny, nz);
        nx /= len; ny /= len; nz /= len;
        const i = (y * size + x) * 4;
        d[i] = (nx * 0.5 + 0.5) * 255;
        d[i + 1] = (ny * 0.5 + 0.5) * 255;
        d[i + 2] = (nz * 0.5 + 0.5) * 255;
        d[i + 3] = 255;
      }
    }
  }, false);
}

export interface PBRSet { map: THREE.Texture; roughnessMap: THREE.Texture; normalMap: THREE.Texture; }

/**
 * Sichtbeton in Schalungsoptik: Paneele 1.8 × 0.9 m mit je sechs Ankerlöchern.
 * Eine Kachel entspricht 3.6 × 3.6 m.
 */
export function concreteSet(size: number, seed: number, tone: number, formwork: boolean): PBRSet {
  const H = new Float32Array(size * size);
  const R = new Float32Array(size * size);
  const C = new Float32Array(size * size);
  const panelW = size / 2, panelH = size / 4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const large = fbm(u, v, 4, 4, seed);
      const fine = fbm(u, v, 64, 2, seed + 9);
      const pores = hash(x, y, seed + 3) > 0.996 ? -0.6 : 0;
      let h = large * 0.5 + fine * 0.35 + pores;
      let rough = 0.72 + (fine - 0.5) * 0.2;
      let col = tone + (large - 0.5) * 0.16 + (fine - 0.5) * 0.06;
      if (formwork) {
        const px = x % panelW, py = y % panelH;
        const pIndex = Math.floor(x / panelW) + Math.floor(y / panelH) * 2;
        col += (hash(pIndex, 7, seed) - 0.5) * 0.05; // jedes Paneel leicht anders gegossen
        const seam = Math.min(px, panelW - px, py, panelH - py);
        if (seam < 1.6) { h -= 0.5; rough = 0.9; col -= 0.05; }
        for (const fx of [1 / 6, 1 / 2, 5 / 6]) {
          for (const fy of [1 / 4, 3 / 4]) {
            const dx = px - fx * panelW, dy = py - fy * panelH;
            const r = Math.hypot(dx, dy);
            const hole = size * 0.0055;
            if (r < hole) { h -= 0.9 * (1 - r / hole); col -= 0.11; rough = 0.95; }
            else if (r < hole * 1.6) { col -= 0.02 * (1 - (r - hole) / (hole * 0.6)); }
          }
        }
      }
      const i = y * size + x;
      H[i] = h; R[i] = rough; C[i] = col;
    }
  }
  const map = canvasTex(size, (img) => {
    for (let i = 0; i < size * size; i++) {
      const c = Math.max(0, Math.min(1, C[i]));
      img.data[i * 4] = c * 255 * 1.0;
      img.data[i * 4 + 1] = c * 255 * 0.985;
      img.data[i * 4 + 2] = c * 255 * 0.96;
      img.data[i * 4 + 3] = 255;
    }
  }, true);
  const roughnessMap = canvasTex(size, (img) => {
    for (let i = 0; i < size * size; i++) {
      const r = Math.max(0, Math.min(1, R[i])) * 255;
      img.data[i * 4] = r; img.data[i * 4 + 1] = r; img.data[i * 4 + 2] = r; img.data[i * 4 + 3] = 255;
    }
  }, false);
  return { map, roughnessMap, normalMap: normalFromHeight(H, size, 2.2) };
}

/** Polierter Estrich mit Fugen alle 6 m. Eine Kachel entspricht 6 × 6 m. */
export function floorSet(size: number, seed: number): PBRSet {
  const H = new Float32Array(size * size);
  const map = canvasTex(size, (img) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size;
        const cloud = fbm(u, v, 3, 5, seed);
        const speck = hash(x, y, seed) > 0.985 ? 0.05 : 0;
        const joint = (x < 2 || y < 2) ? -0.06 : 0;
        const c = 0.17 + (cloud - 0.5) * 0.09 + speck + joint;
        H[y * size + x] = joint * 6 + cloud * 0.2;
        const i = (y * size + x) * 4;
        img.data[i] = c * 255; img.data[i + 1] = c * 255 * 0.99; img.data[i + 2] = c * 255 * 0.97; img.data[i + 3] = 255;
      }
    }
  }, true);
  const roughnessMap = canvasTex(size, (img) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size;
        const wear = fbm(u, v, 6, 4, seed + 5);
        const r = (0.16 + wear * 0.28 + ((x < 2 || y < 2) ? 0.4 : 0)) * 255;
        const i = (y * size + x) * 4;
        img.data[i] = r; img.data[i + 1] = r; img.data[i + 2] = r; img.data[i + 3] = 255;
      }
    }
  }, false);
  return { map, roughnessMap, normalMap: normalFromHeight(H, size, 1.2) };
}

/** Gebürstetes Metall: feine Längsriefen in der Rauheit. */
export function brushedRoughness(size: number, seed: number): THREE.CanvasTexture {
  return canvasTex(size, (img) => {
    // Feine Riefen mit geringem Kontrast; ein harter Zeilenwechsel wirkt sonst wie ein Strichcode
    for (let y = 0; y < size; y++) {
      const row = (hash(0, y, seed) + hash(0, y + 1, seed) + hash(0, y - 1, seed)) / 3;
      for (let x = 0; x < size; x++) {
        const cloud = fbm(x / size, y / size, 3, 3, seed);
        const r = (0.26 + (row - 0.5) * 0.05 + (cloud - 0.5) * 0.1) * 255;
        const i = (y * size + x) * 4;
        img.data[i] = r; img.data[i + 1] = r; img.data[i + 2] = r; img.data[i + 3] = 255;
      }
    }
  }, false);
}
