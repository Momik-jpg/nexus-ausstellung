// Führung: reine Regeln, ohne DOM (Tests).

/** Tasten, die die Führung nicht beenden: Mit ihnen erreicht man die Leiste der Führung per Tastatur. */
export function guideKeepsKey(key: string): boolean {
  return key === 'Tab' || key === 'Shift' || key === 'Control' || key === 'Alt' || key === 'Meta' || key === 'CapsLock';
}

/** Dauer der Führung ohne Kamerafahrten: Räume mal Verweildauer, in Sekunden */
export function guideDwellSeconds(rooms: number, dwellMs: number): number {
  return Math.max(0, rooms) * Math.max(0, dwellMs) / 1000;
}
