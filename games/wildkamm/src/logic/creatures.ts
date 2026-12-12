// Kreaturen: eigene Arten mit Stufen, Verhalten, Betäubung, Zähmung und Reiten. Das Verhalten ist eine kleine
// Zustandsmaschine, unabhängig von der Darstellung.
import type { ItemId } from './items.ts';

export type SpeciesId = 'moosbock' | 'stelzhuhn' | 'grathund' | 'panzerschnecke' | 'glutmaehne'
  // Echte Dinosaurier, nach Fossilbefunden in eigenem Stil gestaltet
  | 'raptor' | 'trex' | 'parasaurolophus' | 'triceratops' | 'stegosaurus' | 'brachiosaurus'
  // Wesen nach Sagen der Azteken und Inka, frei gestaltet
  | 'federschlange' | 'kondor' | 'jaguargeist' | 'ahuizotl' | 'amaru';

/** passiv: füttern, solange das Tier wach und ruhig ist; betaeuben: erst bewusstlos schlagen, dann füttern */
export type TameMethod = 'passiv' | 'betaeuben';

export interface Species {
  name: string;
  /** passiv: flieht; neutral: wehrt sich; jäger: greift an */
  temper: 'passiv' | 'neutral' | 'jaeger';
  health: number;
  speed: number;
  damage: number;
  /** Betäubungsgrenze auf Stufe 1 */
  torpor: number;
  tameMethod: TameMethod;
  /** Lieblingsfutter und wie viele Portionen es auf Stufe 1 zum Zähmen braucht */
  tameFood: ItemId;
  tameFeeds: number;
  loot: Partial<Record<ItemId, number>>;
  size: number;
  color: number;
  /** Nachts häufiger unterwegs */
  nocturnal: boolean;
  /** Sattel, mit dem man das gezähmte Tier reitet */
  saddle?: ItemId;
  /** Feueratem und Unempfindlichkeit gegen Brand */
  fire?: boolean;
  /** Fliegt: schwebt über dem Boden, gerittene steigen mit Leertaste und sinken mit Strg */
  flyer?: boolean;
  /** Geht ins Wasser (Ahuizotl) */
  swims?: boolean;
}

export const SPECIES: Record<SpeciesId, Species> = {
  moosbock: { name: 'Moosbock', temper: 'neutral', health: 90, speed: 4.2, damage: 9, torpor: 60, tameMethod: 'betaeuben', tameFood: 'koeder', tameFeeds: 3, loot: { fleisch: 3, fell: 3 }, size: 1.3, color: 0x6f7d4a, nocturnal: false, saddle: 'sattel_bock' },
  stelzhuhn: { name: 'Stelzhuhn', temper: 'passiv', health: 30, speed: 5.5, damage: 0, torpor: 20, tameMethod: 'passiv', tameFood: 'beeren', tameFeeds: 4, loot: { fleisch: 1, faser: 2 }, size: 0.7, color: 0xd9b27a, nocturnal: false },
  grathund: { name: 'Grathund', temper: 'jaeger', health: 70, speed: 6.4, damage: 11, torpor: 50, tameMethod: 'betaeuben', tameFood: 'braten', tameFeeds: 3, loot: { fleisch: 2, fell: 4 }, size: 1.0, color: 0x4a4f5c, nocturnal: true },
  panzerschnecke: { name: 'Panzerschnecke', temper: 'passiv', health: 140, speed: 1.2, damage: 0, torpor: 80, tameMethod: 'passiv', tameFood: 'beeren', tameFeeds: 6, loot: { fleisch: 2, stein: 6, harz: 3 }, size: 1.1, color: 0x9a6b4f, nocturnal: false },
  glutmaehne: { name: 'Glutmähne', temper: 'jaeger', health: 220, speed: 6.0, damage: 12, torpor: 110, tameMethod: 'betaeuben', tameFood: 'braten', tameFeeds: 6, loot: { fleisch: 5, fell: 6, harz: 4 }, size: 1.35, color: 0x6b3020, nocturnal: false, saddle: 'sattel_glut', fire: true },
  raptor: { name: 'Raptor', temper: 'jaeger', health: 120, speed: 8.2, damage: 13, torpor: 90, tameMethod: 'betaeuben', tameFood: 'braten', tameFeeds: 5, loot: { fleisch: 4, fell: 3 }, size: 1.0, color: 0xa8673a, nocturnal: false, saddle: 'sattel_raptor' },
  trex: { name: 'T. rex', temper: 'jaeger', health: 950, speed: 7.0, damage: 42, torpor: 620, tameMethod: 'betaeuben', tameFood: 'braten', tameFeeds: 14, loot: { fleisch: 22, fell: 12 }, size: 3.2, color: 0x5e5a3a, nocturnal: false, saddle: 'sattel_rex' },
  parasaurolophus: { name: 'Parasaurolophus', temper: 'passiv', health: 320, speed: 7.4, damage: 0, torpor: 220, tameMethod: 'betaeuben', tameFood: 'koeder', tameFeeds: 6, loot: { fleisch: 8, fell: 6 }, size: 2.0, color: 0x5f7a3a, nocturnal: false, saddle: 'sattel_para' },
  triceratops: { name: 'Triceratops', temper: 'neutral', health: 620, speed: 5.2, damage: 26, torpor: 360, tameMethod: 'betaeuben', tameFood: 'koeder', tameFeeds: 8, loot: { fleisch: 12, fell: 8 }, size: 2.2, color: 0x8a6a42, nocturnal: false, saddle: 'sattel_trike' },
  stegosaurus: { name: 'Stegosaurus', temper: 'neutral', health: 700, speed: 4.4, damage: 30, torpor: 420, tameMethod: 'betaeuben', tameFood: 'koeder', tameFeeds: 9, loot: { fleisch: 12, fell: 6, stein: 8 }, size: 2.0, color: 0x6a7452, nocturnal: false, saddle: 'sattel_stego' },
  federschlange: { name: 'Federschlange', temper: 'neutral', health: 380, speed: 7.6, damage: 18, torpor: 260, tameMethod: 'betaeuben', tameFood: 'koeder', tameFeeds: 8, loot: { fleisch: 5, fell: 6, faser: 10 }, size: 1.6, color: 0x1fa070, nocturnal: false, saddle: 'sattel_feder', flyer: true },
  kondor: { name: 'Riesenkondor', temper: 'jaeger', health: 260, speed: 8.6, damage: 15, torpor: 190, tameMethod: 'betaeuben', tameFood: 'braten', tameFeeds: 7, loot: { fleisch: 6, fell: 4 }, size: 1.4, color: 0x16161a, nocturnal: false, saddle: 'sattel_kondor', flyer: true },
  jaguargeist: { name: 'Jaguargeist', temper: 'jaeger', health: 210, speed: 8.8, damage: 17, torpor: 140, tameMethod: 'betaeuben', tameFood: 'braten', tameFeeds: 6, loot: { fleisch: 4, fell: 7 }, size: 1.15, color: 0x1c1c26, nocturnal: true, saddle: 'sattel_jaguar' },
  ahuizotl: { name: 'Ahuizotl', temper: 'jaeger', health: 90, speed: 7.8, damage: 9, torpor: 60, tameMethod: 'betaeuben', tameFood: 'braten', tameFeeds: 3, loot: { fleisch: 2, fell: 3 }, size: 0.8, color: 0x233848, nocturnal: false, swims: true },
  amaru: { name: 'Amaru', temper: 'neutral', health: 1800, speed: 4.6, damage: 48, torpor: 1100, tameMethod: 'betaeuben', tameFood: 'koeder', tameFeeds: 16, loot: { fleisch: 20, fell: 10, stein: 30, erz: 12 }, size: 2.2, color: 0x6e6a62, nocturnal: false },
  brachiosaurus: { name: 'Brachiosaurus', temper: 'neutral', health: 2600, speed: 4.2, damage: 55, torpor: 1500, tameMethod: 'betaeuben', tameFood: 'koeder', tameFeeds: 20, loot: { fleisch: 40, fell: 20 }, size: 4.0, color: 0x6f7f88, nocturnal: false, saddle: 'sattel_brachio' }
};

/**
 * Alle Tiere sind gegenüber ihrer gebauten Gestalt auf 70 % verkleinert, damit sie zur Welt passen (1-m-Blöcke,
 * Bäume, Berge). `size` oben ist die gebaute Grösse; nach dieser Zeile gilt überall die verkleinerte, auch für
 * Reichweite, Kollision und Sitzhöhe.
 */
export const BODY_SCALE = 0.7;
for (const sp of Object.values(SPECIES)) sp.size *= BODY_SCALE;

export const MAX_WILD_LEVEL = 30;

export type Mode = 'wandern' | 'fliehen' | 'jagen' | 'folgen' | 'warten' | 'bewusstlos' | 'geritten' | 'tot';

export interface CreatureState {
  uid: number;
  species: SpeciesId;
  level: number;
  x: number;
  z: number;
  heading: number;
  health: number;
  torpor: number;
  mode: Mode;
  /** Zähmfortschritt 0..1 */
  tame: number;
  /** Zähmwirksamkeit 0..1: sinkt, wenn man das bewusstlose Tier verletzt */
  eff: number;
  /** Futter, das man einem bewusstlosen Tier gegeben hat; es frisst davon alle 3 Sekunden */
  stash: number;
  eatTimer: number;
  tamed: boolean;
  saddled: boolean;
  name?: string;
  /** Ziel beim Wandern */
  tx: number;
  tz: number;
  attackCd: number;
  /** Zeit bis zur Rückkehr in den Normalzustand nach Erschrecken */
  calm: number;
  /** Sekunden, die das Tier noch brennt */
  burn: number;
  /** Abklingzeit des Feueratems */
  breathCd: number;
  /** Flughöhe über Boden oder Wasser (nur fliegende Arten) */
  alt?: number;
  /** Wovor das Tier flieht (fehlt: vor dem Spieler) */
  fleeX?: number;
  fleeZ?: number;
}

/** Arten, die in Herden leben */
export const HERD: Partial<Record<SpeciesId, [number, number]>> = { moosbock: [2, 4], stelzhuhn: [3, 5], parasaurolophus: [2, 4], triceratops: [1, 3], stegosaurus: [1, 2], brachiosaurus: [1, 2], grathund: [1, 3] };

/** Werte einer Kreatur auf ihrer Stufe */
export function stats(c: Pick<CreatureState, 'species' | 'level'>) {
  const sp = SPECIES[c.species];
  const l = c.level - 1;
  return {
    health: Math.round(sp.health * (1 + l * 0.06)),
    damage: sp.damage * (1 + l * 0.04),
    torpor: Math.round(sp.torpor * (1 + l * 0.08)),
    speed: sp.speed * (1 + Math.min(l, 40) * 0.004),
    /** Futterportionen bis zur Zähmung: höhere Stufen brauchen mehr */
    feeds: sp.tameFeeds + Math.floor(c.level / 6)
  };
}

export interface Senses {
  px: number;
  pz: number;
  /** Ein Gegner in Reichweite, den gezähmte Begleiter angreifen */
  enemy?: CreatureState;
  night: boolean;
  /** Herde: Mitte der Artgenossen in der Nähe, und ob einer flieht oder kämpft (mit Ort der Gefahr) */
  herd?: { x: number; z: number; n: number; alarm?: { x: number; z: number; fight: boolean } };
  /** Nächster wilder Jäger einer anderen Art in der Nähe */
  threat?: { x: number; z: number; d: number };
  /** Der Spieler rennt (erschreckt scheue Tiere auf grössere Entfernung) */
  loud?: boolean;
}

export interface Intent {
  /** Gewünschte Richtung (normiert) und Geschwindigkeitsfaktor */
  dx: number;
  dz: number;
  speed: number;
  /** Ziel eines Angriffs in diesem Schritt */
  attack?: 'spieler' | CreatureState;
  /** Feueratem auf dieses Ziel */
  breath?: 'spieler' | CreatureState;
}

const still = (): Intent => ({ dx: 0, dz: 0, speed: 0 });

/** Bestimmt den Zustand und die Bewegungsabsicht einer Kreatur für diesen Schritt */
export function think(c: CreatureState, s: Senses, dt: number, rand: () => number): Intent {
  const sp = SPECIES[c.species];
  c.attackCd = Math.max(0, c.attackCd - dt);
  c.breathCd = Math.max(0, c.breathCd - dt);
  c.calm = Math.max(0, c.calm - dt);
  if (c.mode === 'tot' || c.mode === 'bewusstlos' || c.mode === 'geritten') return still();
  const toP = { x: s.px - c.x, z: s.pz - c.z };
  const dP = Math.hypot(toP.x, toP.z) || 1;

  if (c.tamed) {
    if (s.enemy && c.mode === 'folgen' && sp.damage > 0) {
      const ex = s.enemy.x - c.x;
      const ez = s.enemy.z - c.z;
      const de = Math.hypot(ex, ez) || 1;
      if (sp.fire && de < 9 && de > 3 && c.breathCd === 0) {
        c.breathCd = 5;
        return { dx: ex / de, dz: ez / de, speed: 0, breath: s.enemy };
      }
      if (de < 1.6 + sp.size && c.attackCd === 0) {
        c.attackCd = 1.1;
        return { dx: 0, dz: 0, speed: 0, attack: s.enemy };
      }
      return { dx: ex / de, dz: ez / de, speed: 1.1 };
    }
    if (c.mode === 'warten') return still();
    c.mode = 'folgen';
    if (dP > 4) return { dx: toP.x / dP, dz: toP.z / dP, speed: dP > 12 ? 1.3 : 0.8 };
    return still();
  }

  const aggroRange = sp.temper === 'jaeger' ? (s.night ? 26 : 14) : 0;
  if (c.mode === 'jagen' || (aggroRange && dP < aggroRange)) {
    // Wird ein Zähmversuch gerade gefüttert, bleibt die Kreatur friedlich
    if (c.calm > 0) return still();
    c.mode = dP > aggroRange * 1.8 && sp.temper === 'jaeger' ? 'wandern' : 'jagen';
    if (c.mode === 'jagen') {
      if (sp.fire && dP > 4 && dP < 10 && c.breathCd === 0) {
        c.breathCd = 6;
        return { dx: toP.x / dP, dz: toP.z / dP, speed: 0, breath: 'spieler' };
      }
      if (dP < 1.4 + sp.size && c.attackCd === 0) {
        c.attackCd = 1.2;
        return { dx: 0, dz: 0, speed: 0, attack: 'spieler' };
      }
      if (sp.temper === 'neutral' && dP > 30) c.mode = 'wandern';
      return { dx: toP.x / dP, dz: toP.z / dP, speed: 1.15 };
    }
  }

  // Herde: Gefahr für einen ist Gefahr für alle. Scheue Tiere fliehen mit, wehrhafte verteidigen die Herde.
  if (c.mode === 'wandern' && s.herd?.alarm) {
    const a = s.herd.alarm;
    if (a.fight && sp.temper !== 'passiv' && dP < 30) c.mode = 'jagen';
    else if (!a.fight || sp.temper === 'passiv') {
      c.mode = 'fliehen';
      c.fleeX = a.x;
      c.fleeZ = a.z;
    }
    if (c.mode === 'jagen') return { dx: toP.x / dP, dz: toP.z / dP, speed: 1.15 };
  }
  // Scheue Tiere fliehen vor Raubtieren und vor einem rennenden Spieler
  if (c.mode === 'wandern' && sp.temper === 'passiv') {
    if (s.threat && s.threat.d < 12 + sp.size * 2) {
      c.mode = 'fliehen';
      c.fleeX = s.threat.x;
      c.fleeZ = s.threat.z;
    } else if (s.loud && dP < 9 && c.calm === 0) {
      c.mode = 'fliehen';
      c.fleeX = undefined;
      c.fleeZ = undefined;
    }
  }

  if (c.mode === 'fliehen') {
    const fx = (c.fleeX ?? s.px) - c.x;
    const fz = (c.fleeZ ?? s.pz) - c.z;
    const dF = Math.hypot(fx, fz) || 1;
    if (dF > 28 && dP > 20) {
      c.mode = 'wandern';
      c.fleeX = c.fleeZ = undefined;
    }
    // Im Zickzack weg von der Gefahr, leicht zur Herde hin
    const wob = Math.sin(c.uid * 1.7 + c.x * 0.15) * 0.35;
    let dx = -fx / dF + -fz / dF * wob;
    let dz = -fz / dF + fx / dF * wob;
    if (s.herd && s.herd.n > 0) {
      const hx = s.herd.x - c.x, hz = s.herd.z - c.z;
      const dh = Math.hypot(hx, hz) || 1;
      if (dh > 4) { dx += (hx / dh) * 0.3; dz += (hz / dh) * 0.3; }
    }
    const dl = Math.hypot(dx, dz) || 1;
    return { dx: dx / dl, dz: dz / dl, speed: 1.3 };
  }

  // Wandern zu einem zufälligen Ziel in der Nähe; Herdentiere bleiben beisammen
  const tdx = c.tx - c.x;
  const tdz = c.tz - c.z;
  const dt2 = Math.hypot(tdx, tdz);
  if (dt2 < 1.5 || rand() < dt * 0.05) {
    const h = s.herd && s.herd.n > 0 ? s.herd : null;
    const ox = h ? h.x : c.x;
    const oz = h ? h.z : c.z;
    const spread = h ? 12 : 30;
    c.tx = ox + (rand() - 0.5) * spread;
    c.tz = oz + (rand() - 0.5) * spread;
    return still();
  }
  if (s.herd && s.herd.n > 0 && Math.hypot(s.herd.x - c.x, s.herd.z - c.z) > 14) {
    // Zu weit weg von der Herde: aufschliessen
    const hx = s.herd.x - c.x, hz = s.herd.z - c.z;
    const dh = Math.hypot(hx, hz);
    return { dx: hx / dh, dz: hz / dh, speed: 0.7 };
  }
  return { dx: tdx / dt2, dz: tdz / dt2, speed: 0.35 };
}

/**
 * Schaden und Betäubung. Gibt zurück, ob die Kreatur dabei stirbt oder bewusstlos wird.
 * Wer ein bewusstloses Tier verletzt, senkt die Zähmwirksamkeit.
 */
export function hurt(c: CreatureState, amount: number, torpor = 0): 'tot' | 'bewusstlos' | null {
  if (c.mode === 'tot') return null;
  c.health -= amount;
  if (c.health <= 0) {
    c.health = 0;
    c.mode = 'tot';
    c.saddled = false;
    return 'tot';
  }
  if (c.mode === 'bewusstlos') {
    if (amount > 0) c.eff = Math.max(0, c.eff - 0.06 - amount / 400);
    c.torpor = Math.min(stats(c).torpor, c.torpor + torpor);
    return null;
  }
  if (c.tamed) return null;
  // Wer passiv gezähmt wird, vergisst das Futter, sobald man ihn verletzt
  if (SPECIES[c.species].tameMethod === 'passiv') c.tame = 0;
  c.torpor += torpor;
  if (c.torpor >= stats(c).torpor) {
    c.torpor = stats(c).torpor;
    c.mode = 'bewusstlos';
    c.tame = 0;
    c.eff = 1;
    c.stash = 0;
    c.eatTimer = 0;
    return 'bewusstlos';
  }
  const t = SPECIES[c.species].temper;
  c.mode = t === 'passiv' ? 'fliehen' : 'jagen';
  c.calm = 0;
  return null;
}

export type FeedResult = 'falsches_futter' | 'fortschritt' | 'gezaehmt' | 'schon_zahm' | 'unruhig' | 'erst_betaeuben' | 'eingelagert';

/**
 * Füttern mit E.
 * Passive Arten: wach und ruhig füttern; jede Portion beruhigt für 8 Sekunden, Verletzen setzt zurück.
 * Betäubungsarten: nur bewusstlos; das Futter kommt in ihren Vorrat, sie fressen alle 3 Sekunden davon.
 */
export function feed(c: CreatureState, item: ItemId): FeedResult {
  const sp = SPECIES[c.species];
  if (c.tamed) return 'schon_zahm';
  if (item !== sp.tameFood) return 'falsches_futter';
  if (sp.tameMethod === 'betaeuben') {
    if (c.mode !== 'bewusstlos') return 'erst_betaeuben';
    c.stash += 1;
    return 'eingelagert';
  }
  if (c.mode === 'fliehen' || c.mode === 'bewusstlos' || (c.mode === 'jagen' && sp.temper === 'neutral')) return 'unruhig';
  c.calm = 8;
  c.mode = 'wandern';
  c.tame = Math.min(1, c.tame + 1 / stats(c).feeds);
  if (c.tame >= 0.999) {
    finishTame(c);
    return 'gezaehmt';
  }
  return 'fortschritt';
}

/** Ein Simulationsschritt eines bewusstlosen Tiers: Betäubung klingt ab, Vorrat wird gefressen. */
export function tickUnconscious(c: CreatureState, dt: number): 'aufgewacht' | 'gezaehmt' | null {
  if (c.mode !== 'bewusstlos') return null;
  c.torpor -= dt * (1 + stats(c).torpor * 0.006);
  if (c.stash > 0) {
    c.eatTimer -= dt;
    if (c.eatTimer <= 0) {
      c.stash -= 1;
      c.eatTimer = 3;
      c.tame = Math.min(1, c.tame + 1 / stats(c).feeds);
      if (c.tame >= 0.999) {
        finishTame(c);
        return 'gezaehmt';
      }
    }
  }
  if (c.torpor <= 0) {
    c.torpor = 0;
    c.mode = 'jagen';
    c.calm = 0;
    c.tame = 0;
    c.stash = 0;
    return 'aufgewacht';
  }
  return null;
}

/** Bonusstufen beim Zähmen: bis zur Hälfte der Wildstufe, je nach Wirksamkeit */
export function tameBonus(level: number, eff: number): number {
  return Math.floor(level * 0.5 * eff);
}

function finishTame(c: CreatureState): void {
  c.tamed = true;
  c.level += tameBonus(c.level, c.eff);
  c.mode = 'folgen';
  c.torpor = 0;
  c.stash = 0;
  c.health = stats(c).health;
}

let nextUid = 1;
export function setUidBase(n: number): void {
  nextUid = Math.max(nextUid, n);
}

export function spawnCreature(species: SpeciesId, x: number, z: number, level = 1): CreatureState {
  const c: CreatureState = { uid: nextUid++, species, level, x, z, heading: 0, health: 0, torpor: 0, mode: 'wandern', tame: 0, eff: 1, stash: 0, eatTimer: 0, tamed: false, saddled: false, tx: x, tz: z, attackCd: 0, calm: 0, burn: 0, breathCd: 0 };
  c.health = stats(c).health;
  return c;
}

/** Ergänzt Felder, die in älteren Spielständen fehlen */
export function upgradeCreature(c: Partial<CreatureState> & Pick<CreatureState, 'species' | 'x' | 'z' | 'uid'>): CreatureState {
  const base = spawnCreature(c.species, c.x, c.z, c.level ?? 1);
  return { ...base, ...c, uid: c.uid } as CreatureState;
}
