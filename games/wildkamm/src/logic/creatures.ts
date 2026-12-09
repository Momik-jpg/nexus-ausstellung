// Kreaturen: eigene Arten mit Verhalten, Beute und Zähmung. Das Verhalten ist eine kleine Zustandsmaschine,
// unabhängig von der Darstellung.
import type { ItemId } from './items.ts';

export type SpeciesId = 'moosbock' | 'stelzhuhn' | 'grathund' | 'panzerschnecke';

export interface Species {
  name: string;
  /** passiv: flieht; neutral: wehrt sich; jäger: greift an */
  temper: 'passiv' | 'neutral' | 'jaeger';
  health: number;
  speed: number;
  damage: number;
  /** Lieblingsfutter zum Zähmen und wie viele Fütterungen es braucht */
  tameFood: ItemId;
  tameFeeds: number;
  loot: Partial<Record<ItemId, number>>;
  size: number;
  color: number;
  /** Nachts häufiger unterwegs */
  nocturnal: boolean;
}

export const SPECIES: Record<SpeciesId, Species> = {
  moosbock: { name: 'Moosbock', temper: 'neutral', health: 90, speed: 4.2, damage: 9, tameFood: 'koeder', tameFeeds: 3, loot: { fleisch: 3, fell: 3 }, size: 1.3, color: 0x6f7d4a, nocturnal: false },
  stelzhuhn: { name: 'Stelzhuhn', temper: 'passiv', health: 30, speed: 5.5, damage: 0, tameFood: 'beeren', tameFeeds: 4, loot: { fleisch: 1, faser: 2 }, size: 0.7, color: 0xd9b27a, nocturnal: false },
  grathund: { name: 'Grathund', temper: 'jaeger', health: 70, speed: 6.4, damage: 11, tameFood: 'braten', tameFeeds: 3, loot: { fleisch: 2, fell: 4 }, size: 1.0, color: 0x4a4f5c, nocturnal: true },
  panzerschnecke: { name: 'Panzerschnecke', temper: 'passiv', health: 140, speed: 1.2, damage: 0, tameFood: 'beeren', tameFeeds: 6, loot: { fleisch: 2, stein: 6, harz: 3 }, size: 1.1, color: 0x9a6b4f, nocturnal: false }
};

export type Mode = 'wandern' | 'fliehen' | 'jagen' | 'folgen' | 'warten' | 'tot';

export interface CreatureState {
  uid: number;
  species: SpeciesId;
  x: number;
  z: number;
  heading: number;
  health: number;
  mode: Mode;
  /** Zähmfortschritt (Anzahl Fütterungen); bei Erreichen von tameFeeds gezähmt */
  feeds: number;
  tamed: boolean;
  name?: string;
  /** Ziel beim Wandern */
  tx: number;
  tz: number;
  attackCd: number;
  /** Zeit bis zur Rückkehr in den Normalzustand nach Erschrecken */
  calm: number;
}

export interface Senses {
  px: number;
  pz: number;
  /** Ein Gegner in Reichweite, den gezähmte Begleiter angreifen */
  enemy?: CreatureState;
  night: boolean;
}

export interface Intent {
  /** Gewünschte Richtung (normiert) und Geschwindigkeitsfaktor */
  dx: number;
  dz: number;
  speed: number;
  /** Ziel eines Angriffs in diesem Schritt */
  attack?: 'spieler' | CreatureState;
}

/** Bestimmt den Zustand und die Bewegungsabsicht einer Kreatur für diesen Schritt */
export function think(c: CreatureState, s: Senses, dt: number, rand: () => number): Intent {
  const sp = SPECIES[c.species];
  c.attackCd = Math.max(0, c.attackCd - dt);
  c.calm = Math.max(0, c.calm - dt);
  if (c.mode === 'tot') return { dx: 0, dz: 0, speed: 0 };
  const toP = { x: s.px - c.x, z: s.pz - c.z };
  const dP = Math.hypot(toP.x, toP.z) || 1;

  if (c.tamed) {
    if (s.enemy && c.mode === 'folgen' && sp.damage > 0) {
      const ex = s.enemy.x - c.x;
      const ez = s.enemy.z - c.z;
      const de = Math.hypot(ex, ez) || 1;
      if (de < 1.6 + sp.size && c.attackCd === 0) {
        c.attackCd = 1.1;
        return { dx: 0, dz: 0, speed: 0, attack: s.enemy };
      }
      return { dx: ex / de, dz: ez / de, speed: 1.1 };
    }
    if (c.mode === 'warten') return { dx: 0, dz: 0, speed: 0 };
    c.mode = 'folgen';
    if (dP > 4) return { dx: toP.x / dP, dz: toP.z / dP, speed: dP > 12 ? 1.3 : 0.8 };
    return { dx: 0, dz: 0, speed: 0 };
  }

  const aggroRange = sp.temper === 'jaeger' ? (s.night ? 26 : 14) : 0;
  if (c.mode === 'jagen' || (aggroRange && dP < aggroRange)) {
    // Wird ein Zähmversuch gerade gefüttert, bleibt die Kreatur friedlich
    if (c.calm > 0) return { dx: 0, dz: 0, speed: 0 };
    c.mode = dP > aggroRange * 1.8 && sp.temper === 'jaeger' ? 'wandern' : 'jagen';
    if (c.mode === 'jagen') {
      if (dP < 1.4 + sp.size && c.attackCd === 0) {
        c.attackCd = 1.2;
        return { dx: 0, dz: 0, speed: 0, attack: 'spieler' };
      }
      if (sp.temper === 'neutral' && dP > 30) c.mode = 'wandern';
      return { dx: toP.x / dP, dz: toP.z / dP, speed: 1.15 };
    }
  }

  if (c.mode === 'fliehen') {
    if (dP > 28) c.mode = 'wandern';
    return { dx: -toP.x / dP, dz: -toP.z / dP, speed: 1.3 };
  }

  // Wandern zu einem zufälligen Ziel in der Nähe
  const tdx = c.tx - c.x;
  const tdz = c.tz - c.z;
  const dt2 = Math.hypot(tdx, tdz);
  if (dt2 < 1.5 || rand() < dt * 0.05) {
    c.tx = c.x + (rand() - 0.5) * 30;
    c.tz = c.z + (rand() - 0.5) * 30;
    return { dx: 0, dz: 0, speed: 0 };
  }
  return { dx: tdx / dt2, dz: tdz / dt2, speed: 0.35 };
}

/** Schaden an einer Kreatur. Gibt true zurück, wenn sie dabei stirbt. */
export function hurt(c: CreatureState, amount: number): boolean {
  if (c.mode === 'tot') return false;
  c.health -= amount;
  c.feeds = 0; // Wer verletzt wird, vergisst das Futter
  if (c.health <= 0) {
    c.health = 0;
    c.mode = 'tot';
    return true;
  }
  if (!c.tamed) {
    const t = SPECIES[c.species].temper;
    c.mode = t === 'passiv' ? 'fliehen' : 'jagen';
    c.calm = 0;
  }
  return false;
}

export type FeedResult = 'falsches_futter' | 'fortschritt' | 'gezaehmt' | 'schon_zahm' | 'unruhig';

/** Füttern: Fliehende und gereizte neutrale Tiere nehmen kein Futter. Jäger lassen sich mit ihrem Futter
 *  auch mitten im Angriff besänftigen; jede Fütterung beruhigt für 8 Sekunden. Verletzen setzt den Fortschritt zurück. */
export function feed(c: CreatureState, item: ItemId): FeedResult {
  const sp = SPECIES[c.species];
  if (c.tamed) return 'schon_zahm';
  if (item !== sp.tameFood) return 'falsches_futter';
  if (c.mode === 'fliehen' || (c.mode === 'jagen' && sp.temper === 'neutral')) return 'unruhig';
  c.feeds += 1;
  c.calm = 8;
  c.mode = 'wandern';
  if (c.feeds >= sp.tameFeeds) {
    c.tamed = true;
    c.mode = 'folgen';
    c.health = sp.health;
    return 'gezaehmt';
  }
  return 'fortschritt';
}

let nextUid = 1;
export function setUidBase(n: number): void {
  nextUid = Math.max(nextUid, n);
}

export function spawnCreature(species: SpeciesId, x: number, z: number): CreatureState {
  return { uid: nextUid++, species, x, z, heading: 0, health: SPECIES[species].health, mode: 'wandern', feeds: 0, tamed: false, tx: x, tz: z, attackCd: 0, calm: 0 };
}
