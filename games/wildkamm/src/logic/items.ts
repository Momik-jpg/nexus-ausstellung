// Gegenstände, Rezepte und Bauteile. Alle Namen und Werte sind eigene Erfindungen für WILDKAMM.

export type ItemId =
  | 'holz' | 'stein' | 'faser' | 'beeren' | 'feuerstein' | 'erz' | 'metall' | 'fleisch' | 'braten' | 'fell' | 'harz'
  | 'steinaxt' | 'steinhacke' | 'speer' | 'metallaxt' | 'metallhacke' | 'feldflasche' | 'feldflasche_voll'
  | 'lagerfeuer' | 'werkbank' | 'schmelzofen' | 'truhe' | 'schlafmatte'
  | 'fundament' | 'wand' | 'tuerrahmen' | 'decke' | 'zaun' | 'fenster' | 'treppe' | 'dach' | 'koeder'
  | 'knueppel' | 'daemmerbeere' | 'sattel_bock' | 'sattel_glut' | 'blasrohr' | 'daemmerpfeil'
  | 'sattel_raptor' | 'sattel_rex' | 'sattel_para' | 'sattel_trike' | 'sattel_stego' | 'sattel_brachio'
  | 'sattel_feder' | 'sattel_kondor' | 'sattel_jaguar';

/** blasrohr: Fernwaffe, verschiesst Dämmerpfeile (betäubt auf Distanz) */
export type ToolKind = 'axt' | 'hacke' | 'waffe' | 'knueppel' | 'blasrohr';

export interface ItemDef {
  name: string;
  stack: number;
  /** Nahrung: Sättigung, Durst, Leben */
  food?: { hunger: number; thirst: number; health: number };
  tool?: { kind: ToolKind; power: number; damage: number; durability: number; torpor?: number };
  /** Gewicht pro Stück (Tragkraft) */
  weight: number;
  /** Platzierbares Bauteil oder Gerät */
  place?: PlaceKind;
}

export type PlaceKind = 'lagerfeuer' | 'werkbank' | 'schmelzofen' | 'truhe' | 'schlafmatte' | 'fundament' | 'wand' | 'tuerrahmen' | 'decke' | 'zaun' | 'fenster' | 'treppe' | 'dach';

export const ITEMS: Record<ItemId, ItemDef> = {
  holz: { name: 'Holz', stack: 100, weight: 0.5 },
  stein: { name: 'Stein', stack: 100, weight: 1 },
  faser: { name: 'Faser', stack: 100, weight: 0.1 },
  beeren: { name: 'Sumpfbeeren', stack: 50, food: { hunger: 8, thirst: 4, health: 0 }, weight: 0.1 },
  feuerstein: { name: 'Feuerstein', stack: 100, weight: 0.5 },
  erz: { name: 'Kupfererz', stack: 100, weight: 1 },
  metall: { name: 'Kupferbarren', stack: 100, weight: 1 },
  fleisch: { name: 'Rohes Fleisch', stack: 30, food: { hunger: 10, thirst: -4, health: -6 }, weight: 0.3 },
  braten: { name: 'Braten', stack: 30, food: { hunger: 32, thirst: -2, health: 10 }, weight: 0.3 },
  fell: { name: 'Fell', stack: 50, weight: 0.3 },
  harz: { name: 'Harz', stack: 50, weight: 0.2 },
  steinaxt: { name: 'Steinaxt', stack: 1, tool: { kind: 'axt', power: 2, damage: 12, durability: 80 }, weight: 3 },
  steinhacke: { name: 'Steinhacke', stack: 1, tool: { kind: 'hacke', power: 2, damage: 10, durability: 80 }, weight: 3 },
  speer: { name: 'Holzspeer', stack: 1, tool: { kind: 'waffe', power: 1, damage: 24, durability: 60 }, weight: 3 },
  metallaxt: { name: 'Kupferaxt', stack: 1, tool: { kind: 'axt', power: 4, damage: 20, durability: 220 }, weight: 4 },
  metallhacke: { name: 'Kupferhacke', stack: 1, tool: { kind: 'hacke', power: 4, damage: 16, durability: 220 }, weight: 4 },
  feldflasche: { name: 'Feldflasche (leer)', stack: 1, weight: 1 },
  feldflasche_voll: { name: 'Feldflasche (voll)', stack: 1, food: { hunger: 0, thirst: 45, health: 0 }, weight: 2 },
  koeder: { name: 'Beerenköder', stack: 20, weight: 0.2 },
  lagerfeuer: { name: 'Lagerfeuer', stack: 5, place: 'lagerfeuer', weight: 6 },
  werkbank: { name: 'Werkbank', stack: 2, place: 'werkbank', weight: 12 },
  schmelzofen: { name: 'Schmelzofen', stack: 2, place: 'schmelzofen', weight: 20 },
  truhe: { name: 'Truhe', stack: 5, place: 'truhe', weight: 6 },
  schlafmatte: { name: 'Schlafmatte', stack: 2, place: 'schlafmatte', weight: 3 },
  fundament: { name: 'Holzfundament', stack: 50, place: 'fundament', weight: 8 },
  wand: { name: 'Holzwand', stack: 50, place: 'wand', weight: 6 },
  tuerrahmen: { name: 'Türrahmen', stack: 50, place: 'tuerrahmen', weight: 5 },
  decke: { name: 'Holzdecke', stack: 50, place: 'decke', weight: 6 },
  zaun: { name: 'Palisade', stack: 50, place: 'zaun', weight: 4 },
  fenster: { name: 'Fensterwand', stack: 50, place: 'fenster', weight: 5 },
  treppe: { name: 'Holztreppe', stack: 20, place: 'treppe', weight: 7 },
  dach: { name: 'Giebeldach', stack: 20, place: 'dach', weight: 8 },
  knueppel: { name: 'Holzknüppel', stack: 1, tool: { kind: 'knueppel', power: 1, damage: 4, durability: 90, torpor: 18 }, weight: 3 },
  daemmerbeere: { name: 'Dämmerbeere', stack: 50, food: { hunger: 2, thirst: 0, health: 0 }, weight: 0.1 },
  sattel_bock: { name: 'Moosbock-Sattel', stack: 1, weight: 8 },
  sattel_glut: { name: 'Glutmähnen-Sattel', stack: 1, weight: 10 },
  blasrohr: { name: 'Blasrohr', stack: 1, tool: { kind: 'blasrohr', power: 0, damage: 2, durability: 120, torpor: 55 }, weight: 2 },
  daemmerpfeil: { name: 'Dämmerpfeil', stack: 50, weight: 0.05 },
  sattel_raptor: { name: 'Raptor-Sattel', stack: 1, weight: 7 },
  sattel_para: { name: 'Parasaurolophus-Sattel', stack: 1, weight: 10 },
  sattel_trike: { name: 'Triceratops-Sattel', stack: 1, weight: 14 },
  sattel_stego: { name: 'Stegosaurus-Sattel', stack: 1, weight: 15 },
  sattel_rex: { name: 'T.-rex-Sattel', stack: 1, weight: 22 },
  sattel_brachio: { name: 'Brachiosaurus-Plattform', stack: 1, weight: 30 },
  sattel_feder: { name: 'Federschlangen-Sattel', stack: 1, weight: 9 },
  sattel_kondor: { name: 'Kondor-Sattel', stack: 1, weight: 8 },
  sattel_jaguar: { name: 'Jaguar-Sattel', stack: 1, weight: 7 }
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
  { out: 'knueppel', count: 1, needs: { holz: 8, faser: 4 }, station: 'hand', time: 1.5 },
  { out: 'blasrohr', count: 1, needs: { holz: 6, faser: 12, harz: 2 }, station: 'hand', time: 2 },
  { out: 'daemmerpfeil', count: 3, needs: { daemmerbeere: 4, faser: 2, feuerstein: 1 }, station: 'hand', time: 1 },
  { out: 'werkbank', count: 1, needs: { holz: 25, stein: 15, faser: 10 }, station: 'hand', time: 3 },
  { out: 'fundament', count: 1, needs: { holz: 12, stein: 4 }, station: 'werkbank', time: 1 },
  { out: 'wand', count: 1, needs: { holz: 10, faser: 2 }, station: 'werkbank', time: 1 },
  { out: 'tuerrahmen', count: 1, needs: { holz: 8, faser: 2 }, station: 'werkbank', time: 1 },
  { out: 'decke', count: 1, needs: { holz: 10, faser: 2 }, station: 'werkbank', time: 1 },
  { out: 'zaun', count: 1, needs: { holz: 6 }, station: 'werkbank', time: 0.8 },
  { out: 'fenster', count: 1, needs: { holz: 8, faser: 3 }, station: 'werkbank', time: 1 },
  { out: 'treppe', count: 1, needs: { holz: 12, faser: 2 }, station: 'werkbank', time: 1.2 },
  { out: 'dach', count: 1, needs: { holz: 12, faser: 4, stein: 2 }, station: 'werkbank', time: 1.5 },
  { out: 'truhe', count: 1, needs: { holz: 20, faser: 6 }, station: 'werkbank', time: 2 },
  { out: 'feldflasche', count: 1, needs: { fell: 3, faser: 6, harz: 2 }, station: 'werkbank', time: 2 },
  { out: 'schmelzofen', count: 1, needs: { stein: 40, holz: 10, feuerstein: 6 }, station: 'werkbank', time: 3 },
  { out: 'sattel_bock', count: 1, needs: { fell: 12, faser: 20, holz: 10 }, station: 'werkbank', time: 3 },
  { out: 'sattel_glut', count: 1, needs: { fell: 20, metall: 6, harz: 6, faser: 20 }, station: 'werkbank', time: 4 },
  { out: 'sattel_raptor', count: 1, needs: { fell: 14, faser: 20, holz: 8 }, station: 'werkbank', time: 3 },
  { out: 'sattel_para', count: 1, needs: { fell: 18, faser: 25, holz: 12 }, station: 'werkbank', time: 3 },
  { out: 'sattel_trike', count: 1, needs: { fell: 25, faser: 30, holz: 15, harz: 4 }, station: 'werkbank', time: 4 },
  { out: 'sattel_stego', count: 1, needs: { fell: 25, faser: 30, holz: 15, harz: 6 }, station: 'werkbank', time: 4 },
  { out: 'sattel_rex', count: 1, needs: { fell: 40, metall: 12, harz: 10, faser: 40 }, station: 'werkbank', time: 5 },
  { out: 'sattel_brachio', count: 1, needs: { fell: 60, metall: 20, holz: 60, harz: 15, faser: 50 }, station: 'werkbank', time: 6 },
  { out: 'sattel_feder', count: 1, needs: { fell: 20, faser: 30, harz: 6, metall: 4 }, station: 'werkbank', time: 4 },
  { out: 'sattel_kondor', count: 1, needs: { fell: 16, faser: 25, harz: 4, metall: 3 }, station: 'werkbank', time: 4 },
  { out: 'sattel_jaguar', count: 1, needs: { fell: 14, faser: 20, holz: 8, harz: 2 }, station: 'werkbank', time: 3 },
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
      return { beeren: 2 + (tool ? 0 : 1), faser: 1, daemmerbeere: 1 };
    case 'faser':
      return { faser: 3 };
    case 'stein':
      return pick ? { stein: 2 + pick * 2, feuerstein: 1 + Math.floor(pick / 2) } : { stein: 1, feuerstein: axe ? 1 : 0 };
    case 'erz':
      // Erz verlangt eine Hacke
      return pick ? { erz: pick, stein: 1 } : { stein: 1 };
  }
}
