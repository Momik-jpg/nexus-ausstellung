// Bauen auf einem Raster: Fundamente rasten in 4-m-Feldern ein, Wände auf deren Kanten, Decken auf Wandhöhe.
// Geräte (Feuer, Werkbank, Truhe ...) stehen frei auf dem Boden.
import type { PlaceKind } from './items.ts';

export const GRID = 4;
/** Rundet auf das Raster; `+ 0` macht aus -0 eine 0 */
const cell = (v: number) => Math.round(v / GRID) * GRID + 0;
export const WALL_H = 3.2;
export const FOUND_H = 0.5;

export interface Structure {
  uid: number;
  kind: PlaceKind;
  x: number;
  y: number;
  z: number;
  /** Drehung in Vierteldrehungen (0..3) */
  rot: number;
  /** Inhalt einer Truhe */
  store?: { id: string; n: number; dur?: number }[];
}

export const GRID_KINDS: PlaceKind[] = ['fundament', 'wand', 'tuerrahmen', 'decke', 'zaun', 'fenster', 'treppe', 'dach'];
/** Teile, die auf einer Feldkante stehen */
const EDGE_KINDS: PlaceKind[] = ['wand', 'tuerrahmen', 'zaun', 'fenster'];
/** Treppe: Stufen und Höhe */
export const STAIR_STEPS = 8;

export interface Placement {
  x: number;
  y: number;
  z: number;
  rot: number;
  ok: boolean;
  reason?: string;
}

/**
 * Berechnet, wo ein Bauteil landet. `aim` ist der Punkt, auf den der Spieler zielt, `yaw` seine Blickrichtung,
 * `ground` liefert die Geländehöhe, `existing` die schon gebauten Teile.
 */
export function snap(kind: PlaceKind, aim: { x: number; z: number }, yaw: number, rotStep: number, ground: (x: number, z: number) => number, existing: Structure[]): Placement {
  const quarter = (((Math.round(-yaw / (Math.PI / 2)) + rotStep) % 4) + 4) % 4;
  if (kind === 'fundament') {
    const x = cell(aim.x);
    const z = cell(aim.z);
    // Fundament steht auf dem höchsten Eckpunkt und darf nicht mehr als 2,5 m über dem tiefsten schweben
    const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ground(x + a * GRID / 2, z + b * GRID / 2));
    const top = Math.max(...corners);
    const low = Math.min(...corners);
    const y = top + FOUND_H / 2 - 0.1;
    if (top - low > 2.5) return { x, y, z, rot: 0, ok: false, reason: 'Zu steil' };
    if (top < 0.2) return { x, y, z, rot: 0, ok: false, reason: 'Nicht im Wasser' };
    if (existing.some((s) => s.kind === 'fundament' && s.x === x && s.z === z)) return { x, y, z, rot: 0, ok: false, reason: 'Belegt' };
    return { x, y, z, rot: 0, ok: true };
  }
  if (EDGE_KINDS.includes(kind)) {
    // Nächste Kante eines Rasterfelds suchen
    const cx = cell(aim.x);
    const cz = cell(aim.z);
    const fx = aim.x - cx;
    const fz = aim.z - cz;
    let x = cx;
    let z = cz;
    let rot: number;
    if (Math.abs(fx) > Math.abs(fz)) {
      x = cx + Math.sign(fx || 1) * GRID / 2;
      rot = 1;
    } else {
      z = cz + Math.sign(fz || 1) * GRID / 2;
      rot = 0;
    }
    const base = existing.find((s) => s.kind === 'fundament' && Math.abs(s.x - x) <= GRID / 2 + 0.01 && Math.abs(s.z - z) <= GRID / 2 + 0.01);
    const h = kind === 'zaun' ? 2.4 : WALL_H;
    const y = base ? base.y + FOUND_H / 2 + h / 2 : ground(x, z) + h / 2 - 0.2;
    if (kind !== 'zaun' && !base) return { x, y, z, rot, ok: false, reason: 'Braucht ein Fundament' };
    if (existing.some((s) => EDGE_KINDS.includes(s.kind) && Math.abs(s.x - x) < 0.01 && Math.abs(s.z - z) < 0.01 && Math.abs(s.y - y) < 1)) return { x, y, z, rot, ok: false, reason: 'Belegt' };
    return { x, y, z, rot, ok: true };
  }
  if (kind === 'decke') {
    const x = cell(aim.x);
    const z = cell(aim.z);
    const base = existing.find((s) => s.kind === 'fundament' && s.x === x && s.z === z);
    const walls = existing.filter((s) => (s.kind === 'wand' || s.kind === 'tuerrahmen' || s.kind === 'fenster') && Math.abs(s.x - x) <= GRID / 2 + 0.01 && Math.abs(s.z - z) <= GRID / 2 + 0.01);
    const y = (base ? base.y + FOUND_H / 2 : ground(x, z)) + WALL_H + 0.1;
    if (!base || walls.length < 2) return { x, y, z, rot: 0, ok: false, reason: 'Braucht Fundament und zwei Wände' };
    if (existing.some((s) => s.kind === 'decke' && s.x === x && s.z === z)) return { x, y, z, rot: 0, ok: false, reason: 'Belegt' };
    return { x, y, z, rot: 0, ok: true };
  }
  if (kind === 'treppe') {
    // Treppe füllt ein Fundamentfeld und steigt in Blickrichtung bis auf Wandhöhe
    const x = cell(aim.x);
    const z = cell(aim.z);
    const base = existing.find((s) => s.kind === 'fundament' && s.x === x && s.z === z);
    const y = (base ? base.y + FOUND_H / 2 : ground(x, z));
    if (!base) return { x, y, z, rot: quarter, ok: false, reason: 'Braucht ein Fundament' };
    if (existing.some((s) => (s.kind === 'treppe' || (!GRID_KINDS.includes(s.kind) && Math.abs(s.x - x) < GRID / 2 && Math.abs(s.z - z) < GRID / 2)) && s.x === x && s.z === z)) return { x, y, z, rot: quarter, ok: false, reason: 'Belegt' };
    return { x, y, z, rot: quarter, ok: true };
  }
  if (kind === 'dach') {
    // Giebeldach auf Wänden oder auf einer Decke; der First läuft in Blickrichtung
    const x = cell(aim.x);
    const z = cell(aim.z);
    const base = existing.find((s) => s.kind === 'fundament' && s.x === x && s.z === z);
    const walls = existing.filter((s) => (s.kind === 'wand' || s.kind === 'tuerrahmen' || s.kind === 'fenster') && Math.abs(s.x - x) <= GRID / 2 + 0.01 && Math.abs(s.z - z) <= GRID / 2 + 0.01);
    const ceiling = existing.find((s) => s.kind === 'decke' && s.x === x && s.z === z);
    const y = ceiling ? ceiling.y + 0.1 : (base ? base.y + FOUND_H / 2 : ground(x, z)) + WALL_H;
    const rot = quarter % 2;
    if (!ceiling && (!base || walls.length < 2)) return { x, y, z, rot, ok: false, reason: 'Braucht Wände oder eine Decke' };
    if (existing.some((s) => s.kind === 'dach' && s.x === x && s.z === z)) return { x, y, z, rot, ok: false, reason: 'Belegt' };
    return { x, y, z, rot, ok: true };
  }
  // Geräte frei platzieren: auf Fundament oder Boden
  const found = existing.find((s) => s.kind === 'fundament' && Math.abs(s.x - aim.x) <= GRID / 2 && Math.abs(s.z - aim.z) <= GRID / 2);
  const y = found ? found.y + FOUND_H / 2 : ground(aim.x, aim.z);
  if (!found && y < 0.1) return { x: aim.x, y, z: aim.z, rot: quarter, ok: false, reason: 'Nicht im Wasser' };
  const clash = existing.some((s) => !GRID_KINDS.includes(s.kind) && Math.hypot(s.x - aim.x, s.z - aim.z) < 1.4);
  return { x: aim.x, y, z: aim.z, rot: quarter, ok: !clash, reason: clash ? 'Zu nah an einem Gerät' : undefined };
}

type Collider = { x: number; y: number; z: number; hx: number; hy: number; hz: number };

/** Alle Kollisionsquader eines Bauteils; eine Treppe besteht aus einem Quader pro Stufe */
export function colliders(s: Structure): Collider[] {
  if (s.kind !== 'treppe') {
    const c = collider(s);
    return c ? [c] : [];
  }
  const out: Collider[] = [];
  const th = (s.rot * Math.PI) / 2;
  const cos = Math.round(Math.cos(th)), sin = Math.round(Math.sin(th));
  const depth = GRID / STAIR_STEPS;
  const rise = WALL_H / STAIR_STEPS;
  for (let i = 0; i < STAIR_STEPS; i++) {
    // Stufe i liegt lokal bei z = -GRID/2 + (i + 0.5) * depth, 2 m breit (x -1..1); gedreht wie das Modell (rotation.y)
    const lz = -GRID / 2 + (i + 0.5) * depth;
    const wx = lz * sin, wz = lz * cos;
    const h = (i + 1) * rise;
    out.push({ x: s.x + wx, y: s.y + h / 2, z: s.z + wz, hx: sin !== 0 ? depth / 2 : 1, hy: h / 2, hz: sin !== 0 ? 1 : depth / 2 });
  }
  return out;
}

/** Kollisionsquader (Mitte, halbe Ausdehnung) eines Bauteils, für die Spielerbewegung */
export function collider(s: Structure): { x: number; y: number; z: number; hx: number; hy: number; hz: number } | null {
  const along = s.rot % 2 === 1;
  switch (s.kind) {
    case 'fundament':
      return { x: s.x, y: s.y, z: s.z, hx: GRID / 2, hy: FOUND_H / 2, hz: GRID / 2 };
    case 'decke':
      return { x: s.x, y: s.y, z: s.z, hx: GRID / 2, hy: 0.1, hz: GRID / 2 };
    case 'wand':
    case 'fenster':
      return { x: s.x, y: s.y, z: s.z, hx: along ? 0.1 : GRID / 2, hy: WALL_H / 2, hz: along ? GRID / 2 : 0.1 };
    case 'dach':
      return { x: s.x, y: s.y, z: s.z, hx: GRID / 2, hy: 0.1, hz: GRID / 2 };
    case 'zaun':
      return { x: s.x, y: s.y, z: s.z, hx: along ? 0.15 : GRID / 2, hy: 1.2, hz: along ? GRID / 2 : 0.15 };
    case 'tuerrahmen':
      return null; // Durchgang, nur seitliche Pfosten (vereinfacht: begehbar)
    default:
      return { x: s.x, y: s.y + 0.5, z: s.z, hx: 0.6, hy: 0.5, hz: 0.6 };
  }
}
