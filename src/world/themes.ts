// Stimmung je Raum: Bodenbelag, Lichtfarben und Leitfarbe. Gestalterische Entscheidungen für NEXUS,
// keine Aussagen über die Originalprojekte.

export type Finish = 'wood' | 'carpet' | 'stone' | 'arcade' | 'none';

export interface RoomTheme {
  /** Leitfarbe: Deckenlichtband im Raum, Lichtschwelle, Bodenmarke und Schild im Gang */
  color: number;
  finish: Finish;
  /** Tönung des Bodenbelags */
  floor: number;
  /** Farbe der Bodenstrahler an den Wänden */
  uplight: number;
  /** Stärke des farbigen Deckenlichts (0 = keines, dunkler Raum) */
  cove: number;
  /** Ein Wort zur Stimmung, erscheint auf der Bodenmarke im Gang */
  mood: string;
}

export const THEMES: Record<string, RoomTheme> = {
  // Labor mit Terrarium-Stimmung: Schiefer, grünliches Licht
  umr: { color: 0x7fe0a8, finish: 'stone', floor: 0xa9b8ad, uplight: 0xdff5e6, cove: 1, mood: 'Labor' },
  // Schmiede: dunkler Teppich, glutfarbenes Licht
  ferrum: { color: 0xff8a4c, finish: 'carpet', floor: 0x3a3836, uplight: 0xffd9bd, cove: 1, mood: 'Werkstatt' },
  // Leitstand: tiefblauer Teppich, kühles Blau
  agentdock: { color: 0x7aa2ff, finish: 'carpet', floor: 0x2c3654, uplight: 0xdbe6ff, cove: 1, mood: 'Leitstand' },
  // Spielhalle: gemusterter Teppich, violettes Licht
  orbit: { color: 0xc96bff, finish: 'arcade', floor: 0xffffff, uplight: 0xe9d4ff, cove: 1.2, mood: 'Spielhalle' },
  // Serverraum: eigener Doppelboden, kaltes Blau
  server: { color: 0x6fb6ff, finish: 'none', floor: 0xffffff, uplight: 0xd6eaff, cove: 0.9, mood: 'Serverraum' },
  // Lesesaal: helles Holz, warmes Bernstein
  countdown: { color: 0xffc56b, finish: 'wood', floor: 0xffffff, uplight: 0xffe6c2, cove: 0.9, mood: 'Lesesaal' },
  // Funklabor: eigener Feldboden, Türkis
  classroom: { color: 0x5fe3c0, finish: 'none', floor: 0xffffff, uplight: 0xd4f7ee, cove: 0.9, mood: 'Funklabor' },
  // Lernatelier: Holz, helles Tageslichtblau
  ml: { color: 0x8fb8ff, finish: 'wood', floor: 0xe6dccf, uplight: 0xfff0dc, cove: 0.8, mood: 'Atelier' },
  // Waffenkammer: dunkler Stein, Fackelorange
  cvp: { color: 0xff9a3d, finish: 'stone', floor: 0x9a8f86, uplight: 0xffd2a6, cove: 1, mood: 'Kammer' },
  // Archiv: dunkles Nussholz, papierweisses Licht
  befund: { color: 0xbfe6ff, finish: 'wood', floor: 0x8f7a68, uplight: 0xf2f6ff, cove: 0.8, mood: 'Archiv' },
  // Schattentheater: bleibt dunkel
  umbra: { color: 0xffd9a8, finish: 'none', floor: 0xffffff, uplight: 0xffffff, cove: 0, mood: 'Theater' },
  // Inselmodell: Schiefer, frisches Grün
  wildkamm: { color: 0x9fd27a, finish: 'stone', floor: 0x8f9a86, uplight: 0xe8f5dc, cove: 1, mood: 'Insel' }
};

export const DEFAULT_THEME: RoomTheme = { color: 0xffd9a8, finish: 'none', floor: 0xffffff, uplight: 0xffe6c2, cove: 0.8, mood: '' };
export const themeFor = (id: string): RoomTheme => THEMES[id] ?? DEFAULT_THEME;
