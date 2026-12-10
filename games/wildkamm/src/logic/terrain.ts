// Inselgelände: Höhe, Biom und Verteilung der Rohstoffe. Reine Logik ohne Three.js, damit sie testbar bleibt.
import { fbm, rng } from './rng.ts';

export const WORLD_SIZE = 1280; // Kantenlänge der Insel in Metern
export const WATER_LEVEL = 0;
export const MAX_HEIGHT = 60;

export type Biome = 'wasser' | 'strand' | 'wiese' | 'wald' | 'fels' | 'gipfel';

/** Rohes Gelände ohne Terrassen und Tempelplätze */
function rawHeight(x: number, z: number, seed: number): number {
  const half = WORLD_SIZE / 2;
  // Radialer Abfall zum Meer, leicht verbeult, damit die Küste nicht kreisrund ist
  const d = Math.hypot(x, z) / half;
  const wobble = (fbm(x * 0.006 + 40, z * 0.006 - 13, seed + 7, 3) - 0.5) * 0.3;
  const mask = 1 - smoothstep(0.4, 0.95, d + wobble);
  // Hügeliges Tiefland mit Wiesen und Wald
  const lowland = 2 + fbm(x * 0.012, z * 0.012, seed, 5) * 11;
  // Grat: ein schroffer Höhenzug quer über das Innere der Insel, wie eine kleine Andenkette
  const r = 1 - Math.abs(fbm(x * 0.005 + 9, z * 0.005 + 3, seed + 31, 4) * 2 - 1);
  const jag = 1 + (fbm(x * 0.03, z * 0.03, seed + 77, 3) - 0.5) * 0.5 * r;
  const mountain = Math.pow(r, 4) * MAX_HEIGHT * jag * (1 - smoothstep(0.15, 0.7, d + wobble));
  return -16 + (lowland + mountain + 16) * mask;
}

/** Stufenhöhe der Anbauterrassen: ein Block, damit man jede Stufe hinaufsteigen kann */
export const TERRACE_STEP = 1;

/** Wie stark an dieser Stelle Terrassen in den Hang gebaut sind (0..1) */
export function terraceAmount(x: number, z: number, seed: number, h = rawHeight(x, z, seed)): number {
  const zone = smoothstep(0.5, 0.62, fbm(x * 0.008 - 50, z * 0.008 + 20, seed + 91, 3));
  const band = smoothstep(5, 8, h) * (1 - smoothstep(26, 32, h));
  return zone * band;
}

export interface Site {
  kind: 'pyramide' | 'ruine';
  x: number;
  z: number;
  /** Höhe des eingeebneten Platzes */
  h: number;
  /** Radius des ebenen Platzes */
  r: number;
  /** Drehung in Vierteldrehungen (0..3) */
  rot: number;
}

const siteCache = new Map<number, Site[]>();

/** Plätze für Stufenpyramiden und Ruinen: flaches, trockenes Tiefland, weit genug auseinander */
export function sites(seed: number): Site[] {
  const hit = siteCache.get(seed);
  if (hit) return hit;
  const r = rng(seed ^ 0x7e3a1e);
  const out: Site[] = [];
  const want: Site['kind'][] = ['pyramide', 'pyramide', 'pyramide', 'ruine', 'ruine', 'ruine', 'ruine', 'ruine'];
  for (const kind of want) {
    for (let t = 0; t < 400; t++) {
      const x = (r() * 2 - 1) * WORLD_SIZE * 0.36;
      const z = (r() * 2 - 1) * WORLD_SIZE * 0.36;
      const h = rawHeight(x, z, seed);
      if (h < 3.5 || h > 16) continue;
      const rad = kind === 'pyramide' ? 22 : 10;
      // Nicht zu steil: Höhenunterschied am Rand des Platzes
      let span = 0;
      for (let a = 0; a < 8; a++) span = Math.max(span, Math.abs(rawHeight(x + Math.cos(a) * rad, z + Math.sin(a) * rad, seed) - h));
      if (span > 5) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + rad + 40)) continue;
      // Auf das Blockraster: ganze Meter für Mitte und Bodenhöhe
      out.push({ kind, x: Math.round(x), z: Math.round(z), h: Math.round(h), r: rad, rot: Math.floor(r() * 4) });
      break;
    }
  }
  siteCache.set(seed, out);
  return out;
}

/** Geländehöhe an einer Weltposition (Mitte der Insel bei 0/0) */
export function heightAt(x: number, z: number, seed: number): number {
  let h = rawHeight(x, z, seed);
  // Terrassen: ebene Stufen mit steilen Böschungen
  const t = terraceAmount(x, z, seed, h);
  if (t > 0) {
    const k = h / TERRACE_STEP;
    const f = k - Math.floor(k);
    const stepped = (Math.floor(k) + smoothstep(0.72, 1, f)) * TERRACE_STEP;
    h = h + (stepped - h) * t;
  }
  // Tempelplätze einebnen, mit weichem Übergang
  for (const st of sites(seed)) {
    const d = Math.hypot(x - st.x, z - st.z);
    if (d > st.r + 14) continue;
    const w = 1 - smoothstep(st.r, st.r + 14, d);
    h = h + (st.h - h) * w;
  }
  return h;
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
  strand: { baum: 0.12, stein: 0.1, faser: 0.25 },
  wiese: { baum: 0.22, busch: 0.35, stein: 0.12, faser: 0.5 },
  wald: { baum: 1.1, busch: 0.25, faser: 0.3, stein: 0.05 },
  fels: { stein: 0.55, erz: 0.22 },
  gipfel: { stein: 0.3, erz: 0.45 }
};

/** Verteilt Rohstoffknoten per Zufallsraster mit Ausschluss zu dichter Nachbarn */
export function generateNodes(seed: number, attempts = 36000): ResourceNode[] {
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
    // Auf Tempelplätzen wächst nichts
    if (sites(seed).some((st) => Math.hypot(st.x - x, st.z - z) < st.r + 3)) continue;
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
