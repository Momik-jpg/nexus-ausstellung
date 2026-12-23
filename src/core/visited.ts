// Besuchte Räume: reine Regeln ohne DOM (Tests). Gespeichert wird eine Liste von Projektkürzeln in diesem Browser.

export const VISITED_KEY = 'nexus.visited';

/** Gespeicherte Liste prüfen: nur bekannte Räume, jeder einmal. Alles andere ergibt eine leere Liste. */
export function parseVisited(stored: unknown, ids: readonly string[]): Set<string> {
  return new Set(Array.isArray(stored) ? ids.filter((id) => stored.includes(id)) : []);
}

/** Nächster noch nicht besuchter Raum nach `from` (−1 = vom Eingang aus), am Ende geht es vorne weiter; null, wenn alle besucht sind. */
export function nextUnvisited(ids: readonly string[], visited: ReadonlySet<string>, from: number): number | null {
  for (let k = 1; k <= ids.length; k++) {
    const i = (from + k) % ids.length;
    if (i >= 0 && !visited.has(ids[i])) return i;
  }
  return null;
}

/** Lage im Plan: 0 = Stirnwand, 1 = Eingang. Die Räume stehen im Grundriss versetzt, jeder belegt zwei von `count + 1` Zeilen. */
export function planY(z: number, firstZ: number, lastZ: number, count: number): number {
  const i = ((z - firstZ) / (lastZ - firstZ)) * (count - 1);
  return Math.min(0.985, Math.max(0.015, (count - i) / (count + 1)));
}
