// Bauwerke auf den Tempelplätzen im Blockstil: Stufenpyramide mit Tempelhaus und Ruine mit Mauern aus Inka-Steinen.
// Die massiven Teile werden zu Geländesäulen (man läuft darauf wie auf Blöcken); das hohle Tempelhaus besteht aus
// Kästen, die zugleich Kollision und Darstellung sind. Reine Logik ohne Three.js.
import type { Site } from './terrain.ts';

export interface LandmarkBox { x: number; y: number; z: number; hx: number; hy: number; hz: number }

export type LandmarkBlock = 'kalk' | 'glyphe' | 'rot' | 'inka';

/** Eine Geländesäule: Zelle (ganze Meter, Weltkoordinaten), Höhe der Oberkante und Blockart */
export interface LandmarkColumn { i: number; j: number; top: number; block: LandmarkBlock }

/** Kasten aus Blöcken (Weltkoordinaten, halbe Masse) mit Blockart */
export interface LandmarkSolid extends LandmarkBox { block: LandmarkBlock }

/** Stufenpyramide: vier Stufen zu je zwei Blöcken, breite Treppe vorne (+z), Tempelhaus oben */
export const PYRAMID = { tiers: [12, 10, 8, 6] as const, tierH: 2, stairHalf: 2 };

/** Ruine: Hof mit Mauern, Tor vorne (+z); niedrige Stellen sind eingestürzt */
export const RUIN = { half: 6, heights: [3, 1, 3, 2] as const, gate: 1 };

function hash(i: number, j: number, s: number): number {
  let h = (i * 374761393 + j * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Säulen in lokalen Zellen (Zelle i/j deckt x in [i, i+1], z in [j, j+1]); Höhe über dem Platz */
function localColumns(kind: Site['kind']): { i: number; j: number; h: number; block: LandmarkBlock }[] {
  const out: { i: number; j: number; h: number; block: LandmarkBlock }[] = [];
  if (kind === 'pyramide') {
    const P = PYRAMID;
    const T = P.tiers.length * P.tierH;
    const S0 = P.tiers[0];
    const map = new Map<string, { h: number; block: LandmarkBlock }>();
    const set = (i: number, j: number, h: number, block: LandmarkBlock) => {
      const k = `${i},${j}`;
      const o = map.get(k);
      if (!o || h >= o.h) map.set(k, { h, block });
    };
    P.tiers.forEach((s, t) => {
      for (let i = -s; i < s; i++)
        for (let j = -s; j < s; j++) {
          const edge = i === -s || i === s - 1 || j === -s || j === s - 1;
          set(i, j, (t + 1) * P.tierH, edge ? 'glyphe' : 'kalk');
        }
    });
    // Treppe: je Block eine Stufe, vom Boden vor der Pyramide bis zur Plattform; seitlich Wangen mit Fries
    for (let j = 0; j < S0 + T; j++) {
      const h = Math.min(T, S0 + T - j);
      for (let i = -P.stairHalf; i < P.stairHalf; i++) set(i, j, h, 'kalk');
      if (j >= P.tiers[P.tiers.length - 1]) for (const i of [-P.stairHalf - 1, P.stairHalf]) set(i, j, h + 1, 'glyphe');
    }
    for (const [k, v] of map) {
      const [i, j] = k.split(',').map(Number);
      out.push({ i, j, h: v.h, block: v.block });
    }
  } else {
    const R = RUIN;
    const [front, right, back, left] = R.heights;
    for (let i = -R.half; i < R.half; i++)
      for (let j = -R.half; j < R.half; j++) {
        let h = 0;
        if (j === R.half - 1 && (i < -R.gate || i >= R.gate)) h = front;
        else if (i === R.half - 1) h = right;
        else if (j === -R.half) h = back;
        else if (i === -R.half) h = left;
        // Eingestürzte Stellen und Mauerkronen mit Lücken
        if (h > 0) h = Math.max(0, h - (hash(i, j, 3) < 0.3 ? 1 : 0) - (hash(i, j, 7) < 0.08 ? 1 : 0));
        // Ein paar umgestürzte Blöcke im Hof
        else if (hash(i, j, 11) < 0.06) h = 1;
        out.push({ i, j, h, block: 'inka' });
      }
  }
  return out;
}

/** Tempelhaus oben auf der Pyramide als Kästen (lokal: Boden = 0, vorne = +z) */
function localSolids(kind: Site['kind']): LandmarkSolid[] {
  if (kind !== 'pyramide') return [];
  const top = PYRAMID.tiers.length * PYRAMID.tierH;
  const b: LandmarkSolid[] = [];
  // x0..x1, y0..y1, z0..z1 in Blöcken
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, block: LandmarkBlock) =>
    b.push({ x: (x0 + x1) / 2, y: top + (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2, block });
  // Wände drei Blöcke hoch: hinten, links, rechts, vorne mit Tür (zwei breit, zwei hoch)
  box(-3, 3, 0, 3, -4, -3, 'rot');
  box(-3, -2, 0, 3, -3, 2, 'rot');
  box(2, 3, 0, 3, -3, 2, 'rot');
  box(-2, -1, 0, 3, 1, 2, 'rot');
  box(1, 2, 0, 3, 1, 2, 'rot');
  box(-1, 1, 2, 3, 1, 2, 'glyphe');
  // Dach mit Überstand und Zinnen
  box(-4, 4, 3, 4, -5, 3, 'kalk');
  for (let i = -4; i < 4; i += 2) box(i, i + 1, 4, 5, 2, 3, 'glyphe');
  return b;
}

/** Dreht eine lokale Zelle um Vierteldrehungen um die Platzmitte */
function rotCell(i: number, j: number, rot: number): [number, number] {
  let x = i + 0.5;
  let z = j + 0.5;
  for (let r = 0; r < rot; r++) [x, z] = [z, -x];
  return [Math.floor(x), Math.floor(z)];
}

function rotBox<T extends LandmarkBox>(b: T, site: Site): T {
  let { x, z, hx, hz } = b;
  for (let i = 0; i < site.rot; i++) {
    [x, z] = [z, -x];
    [hx, hz] = [hz, hx];
  }
  return { ...b, x: site.x + x, y: site.h + b.y, z: site.z + z, hx, hz };
}

/** Geländesäulen eines Bauwerks in Weltzellen */
export function landmarkColumns(site: Site): LandmarkColumn[] {
  return localColumns(site.kind).map((c) => {
    const [i, j] = rotCell(c.i, c.j, site.rot);
    return { i: site.x + i, j: site.z + j, top: site.h + c.h, block: c.block };
  });
}

/** Hohle Teile (Tempelhaus) als Kästen in Weltkoordinaten: Darstellung und Kollision */
export function landmarkSolids(site: Site): LandmarkSolid[] {
  return localSolids(site.kind).map((b) => rotBox(b, site));
}

/** Kollisionsboxen eines Bauwerks (nur die hohlen Teile; der Rest ist Gelände) */
export function landmarkBoxes(site: Site): LandmarkBox[] {
  return landmarkSolids(site).map(({ x, y, z, hx, hy, hz }) => ({ x, y, z, hx, hy, hz }));
}
