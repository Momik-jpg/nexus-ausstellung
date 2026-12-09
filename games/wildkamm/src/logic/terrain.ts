// Inselgelände: Höhe, Biom und Verteilung der Rohstoffe. Reine Logik ohne Three.js, damit sie testbar bleibt.
import { fbm, rng } from './rng.ts';

export const WORLD_SIZE = 640; // Kantenlänge der Insel in Metern
export const WATER_LEVEL = 0;
export const MAX_HEIGHT = 46;

export type Biome = 'wasser' | 'strand' | 'wiese' | 'wald' | 'fels' | 'gipfel';

/** Geländehöhe an einer Weltposition (Mitte der Insel bei 0/0) */
export function heightAt(x: number, z: number, seed: number): number {
  const half = WORLD_SIZE / 2;
  // Radialer Abfall zum Meer, leicht verbeult, damit die Küste nicht kreisrund ist
  const d = Math.hypot(x, z) / half;
  const wobble = (fbm(x * 0.006 + 40, z * 0.006 - 13, seed + 7, 3) - 0.5) * 0.3;
  const mask = 1 - smoothstep(0.4, 0.95, d + wobble);
  // Hügeliges Tiefland mit Wiesen und Wald
  const lowland = 2 + fbm(x * 0.012, z * 0.012, seed, 5) * 11;
  // Grat: ein Höhenzug quer über das Innere der Insel (namensgebend)
  const r = 1 - Math.abs(fbm(x * 0.005 + 9, z * 0.005 + 3, seed + 31, 4) * 2 - 1);
  const mountain = Math.pow(r, 4) * MAX_HEIGHT * (1 - smoothstep(0.15, 0.7, d + wobble));
  return -16 + (lowland + mountain + 16) * mask;
}

/** Steigung als Länge des Gradienten (0 = flach, 1 = 45°) */
export function slopeAt(x: number, z: number, seed: number): number {
  const e = 1;
  const dx = heightAt(x + e, z, seed) - heightAt(x - e, z, seed);
  const dz = heightAt(x, z + e, seed) - heightAt(x, z - e, seed);
  return Math.hypot(dx, dz) / (2 * e);
}

export function biomeAt(x: number, z: number, seed: number): Biome {
  const h = heightAt(x, z, seed);
  if (h < WATER_LEVEL) return 'wasser';
  if (h < 1.6) return 'strand';
  if (h > 30) return 'gipfel';
  if (slopeAt(x, z, seed) > 0.85 || h > 22) return 'fels';
  const forest = fbm(x * 0.015 + 100, z * 0.015, seed + 55, 3);
  return forest > 0.52 ? 'wald' : 'wiese';
}

export type NodeKind = 'baum' | 'busch' | 'stein' | 'erz' | 'faser';

export interface ResourceNode {
  id: number;
  kind: NodeKind;
  x: number;
  z: number;
  y: number;
  scale: number;
  rot: number;
}

/** Welche Rohstoffe in welchem Biom wachsen, mit relativer Dichte */
const SPAWN: Record<Biome, Partial<Record<NodeKind, number>>> = {
  wasser: {},
  strand: { stein: 0.15, faser: 0.25 },
  wiese: { baum: 0.12, busch: 0.35, stein: 0.12, faser: 0.5 },
  wald: { baum: 0.9, busch: 0.25, faser: 0.3, stein: 0.05 },
  fels: { stein: 0.55, erz: 0.22 },
  gipfel: { stein: 0.3, erz: 0.45 }
};

/** Verteilt Rohstoffknoten per Zufallsraster mit Ausschluss zu dichter Nachbarn */
export function generateNodes(seed: number, attempts = 9000): ResourceNode[] {
  const r = rng(seed ^ 0x5eed);
  const nodes: ResourceNode[] = [];
  const cell = 6;
  const occupied = new Set<string>();
  const half = WORLD_SIZE / 2 - 8;
  for (let i = 0; i < attempts; i++) {
    const x = (r() * 2 - 1) * half;
    const z = (r() * 2 - 1) * half;
    const key = `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    if (occupied.has(key)) continue;
    const biome = biomeAt(x, z, seed);
    const table = SPAWN[biome];
    let roll = r() * 1.6;
    for (const [kind, density] of Object.entries(table) as [NodeKind, number][]) {
      roll -= density;
      if (roll < 0) {
        occupied.add(key);
        nodes.push({ id: nodes.length, kind, x, z, y: heightAt(x, z, seed), scale: 0.8 + r() * 0.5, rot: r() * Math.PI * 2 });
        break;
      }
    }
  }
  return nodes;
}

/** Ein sicherer Startpunkt am Strand: trocken, flach, nahe am Wasser */
export function findSpawn(seed: number): { x: number; z: number } {
  for (let a = 0; a < 64; a++) {
    const ang = (a / 64) * Math.PI * 2;
    for (let d = WORLD_SIZE / 2; d > 20; d -= 2) {
      const x = Math.cos(ang) * d;
      const z = Math.sin(ang) * d;
      const h = heightAt(x, z, seed);
      if (h > 1.2 && h < 4 && slopeAt(x, z, seed) < 0.3) return { x, z };
    }
  }
  return { x: 0, z: 0 };
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
