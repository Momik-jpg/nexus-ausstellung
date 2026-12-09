// Gegenstände, Rezepte und Bauteile. Alle Namen und Werte sind eigene Erfindungen für WILDKAMM.

export type ItemId =
  | 'holz' | 'stein' | 'faser' | 'beeren' | 'feuerstein' | 'erz' | 'metall' | 'fleisch' | 'braten' | 'fell' | 'harz'
  | 'steinaxt' | 'steinhacke' | 'speer' | 'metallaxt' | 'metallhacke' | 'feldflasche' | 'feldflasche_voll'
  | 'lagerfeuer' | 'werkbank' | 'schmelzofen' | 'truhe' | 'schlafmatte'
  | 'fundament' | 'wand' | 'tuerrahmen' | 'decke' | 'zaun' | 'koeder';

export type ToolKind = 'axt' | 'hacke' | 'waffe';

export interface ItemDef {
  name: string;
  stack: number;
  /** Nahrung: Sättigung, Durst, Leben */
  food?: { hunger: number; thirst: number; health: number };
  tool?: { kind: ToolKind; power: number; damage: number; durability: number };
  /** Platzierbares Bauteil oder Gerät */
  place?: PlaceKind;
  icon: string;
}

export type PlaceKind = 'lagerfeuer' | 'werkbank' | 'schmelzofen' | 'truhe' | 'schlafmatte' | 'fundament' | 'wand' | 'tuerrahmen' | 'decke' | 'zaun';

export const ITEMS: Record<ItemId, ItemDef> = {
  holz: { name: 'Holz', stack: 100, icon: '🪵' },
  stein: { name: 'Stein', stack: 100, icon: '🪨' },
  faser: { name: 'Faser', stack: 100, icon: '🌾' },
  beeren: { name: 'Sumpfbeeren', stack: 50, icon: '🫐', food: { hunger: 8, thirst: 4, health: 0 } },
  feuerstein: { name: 'Feuerstein', stack: 100, icon: '◆' },
  erz: { name: 'Kupfererz', stack: 100, icon: '⛰' },
  metall: { name: 'Kupferbarren', stack: 100, icon: '▬' },
  fleisch: { name: 'Rohes Fleisch', stack: 30, icon: '🥩', food: { hunger: 10, thirst: -4, health: -6 } },
  braten: { name: 'Braten', stack: 30, icon: '🍖', food: { hunger: 32, thirst: -2, health: 10 } },
  fell: { name: 'Fell', stack: 50, icon: '🧶' },
  harz: { name: 'Harz', stack: 50, icon: '💧' },
  steinaxt: { name: 'Steinaxt', stack: 1, icon: '🪓', tool: { kind: 'axt', power: 2, damage: 12, durability: 80 } },
  steinhacke: { name: 'Steinhacke', stack: 1, icon: '⛏', tool: { kind: 'hacke', power: 2, damage: 10, durability: 80 } },
  speer: { name: 'Holzspeer', stack: 1, icon: '🗡', tool: { kind: 'waffe', power: 1, damage: 24, durability: 60 } },
  metallaxt: { name: 'Kupferaxt', stack: 1, icon: '🪓', tool: { kind: 'axt', power: 4, damage: 20, durability: 220 } },
  metallhacke: { name: 'Kupferhacke', stack: 1, icon: '⛏', tool: { kind: 'hacke', power: 4, damage: 16, durability: 220 } },
  feldflasche: { name: 'Feldflasche (leer)', stack: 1, icon: '🫙' },
  feldflasche_voll: { name: 'Feldflasche (voll)', stack: 1, icon: '🧴', food: { hunger: 0, thirst: 45, health: 0 } },
  koeder: { name: 'Beerenköder', stack: 20, icon: '🍡' },
  lagerfeuer: { name: 'Lagerfeuer', stack: 5, icon: '🔥', place: 'lagerfeuer' },
  werkbank: { name: 'Werkbank', stack: 2, icon: '🛠', place: 'werkbank' },
  schmelzofen: { name: 'Schmelzofen', stack: 2, icon: '🏭', place: 'schmelzofen' },
  truhe: { name: 'Truhe', stack: 5, icon: '📦', place: 'truhe' },
  schlafmatte: { name: 'Schlafmatte', stack: 2, icon: '🛏', place: 'schlafmatte' },
  fundament: { name: 'Holzfundament', stack: 50, icon: '⬛', place: 'fundament' },
  wand: { name: 'Holzwand', stack: 50, icon: '▮', place: 'wand' },
  tuerrahmen: { name: 'Türrahmen', stack: 50, icon: '🚪', place: 'tuerrahmen' },
  decke: { name: 'Holzdecke', stack: 50, icon: '▭', place: 'decke' },
  zaun: { name: 'Palisade', stack: 50, icon: '🚧', place: 'zaun' }
};

/** Gerät, in dessen Nähe (4 m) ein Rezept gefertigt werden muss */
export type Station = 'hand' | 'werkbank' | 'lagerfeuer' | 'schmelzofen';

export interface Recipe {
  out: ItemId;
  count: number;
  needs: Partial<Record<ItemId, number>>;
  station: Station;
  /** Fertigungszeit in Sekunden */
  time: number;
}

export const RECIPES: Recipe[] = [
  { out: 'steinaxt', count: 1, needs: { holz: 3, stein: 2, faser: 4 }, station: 'hand', time: 1.5 },
  { out: 'steinhacke', count: 1, needs: { holz: 3, stein: 3, faser: 4 }, station: 'hand', time: 1.5 },
  { out: 'speer', count: 1, needs: { holz: 6, feuerstein: 2, faser: 6 }, station: 'hand', time: 2 },
  { out: 'lagerfeuer', count: 1, needs: { holz: 8, stein: 12, feuerstein: 1 }, station: 'hand', time: 2 },
  { out: 'schlafmatte', count: 1, needs: { faser: 20, fell: 4 }, station: 'hand', time: 2 },
  { out: 'koeder', count: 2, needs: { beeren: 6, faser: 2 }, station: 'hand', time: 1 },
  { out: 'werkbank', count: 1, needs: { holz: 25, stein: 15, faser: 10 }, station: 'hand', time: 3 },
  { out: 'fundament', count: 1, needs: { holz: 12, stein: 4 }, station: 'werkbank', time: 1 },
  { out: 'wand', count: 1, needs: { holz: 10, faser: 2 }, station: 'werkbank', time: 1 },
  { out: 'tuerrahmen', count: 1, needs: { holz: 8, faser: 2 }, station: 'werkbank', time: 1 },
  { out: 'decke', count: 1, needs: { holz: 10, faser: 2 }, station: 'werkbank', time: 1 },
  { out: 'zaun', count: 1, needs: { holz: 6 }, station: 'werkbank', time: 0.8 },
  { out: 'truhe', count: 1, needs: { holz: 20, faser: 6 }, station: 'werkbank', time: 2 },
  { out: 'feldflasche', count: 1, needs: { fell: 3, faser: 6, harz: 2 }, station: 'werkbank', time: 2 },
  { out: 'schmelzofen', count: 1, needs: { stein: 40, holz: 10, feuerstein: 6 }, station: 'werkbank', time: 3 },
  { out: 'braten', count: 1, needs: { fleisch: 1, holz: 1 }, station: 'lagerfeuer', time: 3 },
  { out: 'metall', count: 1, needs: { erz: 2, holz: 1 }, station: 'schmelzofen', time: 3 },
  { out: 'metallaxt', count: 1, needs: { metall: 6, holz: 4, harz: 2 }, station: 'werkbank', time: 3 },
  { out: 'metallhacke', count: 1, needs: { metall: 6, holz: 4, harz: 2 }, station: 'werkbank', time: 3 }
];

/** Ertrag beim Abbau eines Rohstoffknotens, abhängig vom Werkzeug */
export function harvestYield(node: 'baum' | 'busch' | 'stein' | 'erz' | 'faser', tool: ItemDef['tool'] | undefined): Partial<Record<ItemId, number>> {
  const axe = tool?.kind === 'axt' ? tool.power : 0;
  const pick = tool?.kind === 'hacke' ? tool.power : 0;
  switch (node) {
    case 'baum':
      // Mit blosser Hand gibt ein Baum wenig Holz, dafür Faser und mit Axt etwas Harz
      return axe ? { holz: 2 + axe * 2, harz: axe >= 4 ? 1 : 0 } : { holz: 1, faser: 1 };
    case 'busch':
      return { beeren: 2 + (tool ? 0 : 1), faser: 1 };
    case 'faser':
      return { faser: 3 };
    case 'stein':
      return pick ? { stein: 2 + pick * 2, feuerstein: 1 + Math.floor(pick / 2) } : { stein: 1, feuerstein: axe ? 1 : 0 };
    case 'erz':
      // Erz verlangt eine Hacke
      return pick ? { erz: pick, stein: 1 } : { stein: 1 };
  }
}
