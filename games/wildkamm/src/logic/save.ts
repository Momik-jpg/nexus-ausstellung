// Spielstand: ein versioniertes JSON-Objekt im localStorage. Laden prüft die Form, damit ein kaputter oder
// veralteter Stand das Spiel nicht abstürzen lässt.
import { ITEMS, type ItemId } from './items.ts';
import type { Slot } from './inventory.ts';
import type { Vitals } from './survival.ts';
import type { Structure } from './building.ts';
import { SPECIES, upgradeCreature, type CreatureState } from './creatures.ts';
import { freshProgress, type Progress } from './progress.ts';

export const SAVE_VERSION = 2;
/** Der Schlüssel bleibt gleich: Version-1-Stände werden beim Laden ergänzt */
export const SAVE_KEY = 'wildkamm.save.v1';

export interface SaveData {
  v: number;
  seed: number;
  savedAt: number;
  time: number;
  day: number;
  player: { x: number; y: number; z: number; yaw: number };
  vitals: Vitals;
  inv: (Slot | null)[];
  hot: number;
  bed: { x: number; z: number } | null;
  structures: Structure[];
  creatures: CreatureState[];
  /** Abgebaute Knoten: id -> verbleibende Sekunden bis zum Nachwachsen */
  depleted: [number, number][];
  /** Beutel nach dem Tod */
  bags: { x: number; z: number; items: Slot[] }[];
  /** Spielerstufe, Erfahrung und verteilte Punkte (ab Version 2) */
  progress: Progress;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function validSlot(s: unknown): s is Slot | null {
  if (s === null) return true;
  if (!s || typeof s !== 'object') return false;
  const o = s as Record<string, unknown>;
  return typeof o.id === 'string' && o.id in ITEMS && isNum(o.n) && o.n > 0 && (o.dur === undefined || isNum(o.dur));
}

/** Liest einen Spielstand. Gibt null zurück, wenn er fehlt, beschädigt ist oder eine andere Version hat. */
export function parseSave(raw: string | null): SaveData | null {
  if (!raw) return null;
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!d || (d.v !== 1 && d.v !== SAVE_VERSION) || !isNum(d.seed) || !isNum(d.time) || !isNum(d.day)) return null;
  const p = d.player as Record<string, unknown> | undefined;
  if (!p || !isNum(p.x) || !isNum(p.y) || !isNum(p.z) || !isNum(p.yaw)) return null;
  const v = d.vitals as Record<string, unknown> | undefined;
  if (!v || !['health', 'hunger', 'thirst', 'stamina', 'warmth'].every((k) => isNum(v[k]))) return null;
  if (!Array.isArray(d.inv) || !d.inv.every(validSlot)) return null;
  if (!Array.isArray(d.structures) || !Array.isArray(d.creatures) || !Array.isArray(d.depleted)) return null;
  const creatures = (d.creatures as CreatureState[]).filter((c) => c && c.species in SPECIES && isNum(c.x) && isNum(c.z)).map((c) => upgradeCreature(c));
  const pr = d.progress as Progress | undefined;
  const progress = pr && isNum(pr.level) && isNum(pr.xp) && isNum(pr.points) && pr.stats ? { ...freshProgress(), ...pr, stats: { ...freshProgress().stats, ...pr.stats } } : freshProgress();
  return {
    ...(d as unknown as SaveData),
    v: SAVE_VERSION,
    creatures,
    progress,
    bags: Array.isArray(d.bags) ? (d.bags as SaveData['bags']) : [],
    hot: isNum(d.hot) ? d.hot : 0,
    bed: d.bed && isNum((d.bed as { x: unknown }).x) ? (d.bed as SaveData['bed']) : null
  };
}

export function serialize(data: SaveData): string {
  return JSON.stringify(data);
}

/** Hilfsfunktion für Tests und Debug: zählt Gegenstände in einem Stand */
export function countInSave(d: SaveData, id: ItemId): number {
  return d.inv.reduce((n, s) => n + (s?.id === id ? s.n : 0), 0);
}
