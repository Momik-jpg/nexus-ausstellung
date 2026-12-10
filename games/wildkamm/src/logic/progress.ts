// Spielerstufen: Erfahrung aus Sammeln, Fertigen, Jagen und Zähmen; jede Stufe gibt einen Punkt für einen Wert.

export type StatId = 'leben' | 'ausdauer' | 'gewicht' | 'nahkampf' | 'kaelte';

export const STAT_NAME: Record<StatId, string> = {
  leben: 'Leben',
  ausdauer: 'Ausdauer',
  gewicht: 'Tragkraft',
  nahkampf: 'Nahkampf',
  kaelte: 'Kälteschutz'
};

export interface Progress {
  level: number;
  xp: number;
  points: number;
  stats: Record<StatId, number>;
}

export const MAX_LEVEL = 60;

export function freshProgress(): Progress {
  return { level: 1, xp: 0, points: 0, stats: { leben: 0, ausdauer: 0, gewicht: 0, nahkampf: 0, kaelte: 0 } };
}

/** Erfahrung, die man für den Aufstieg von Stufe `level` auf die nächste braucht */
export function xpToNext(level: number): number {
  return Math.round(30 * Math.pow(level, 1.45));
}

/** Erfahrung gutschreiben. Gibt die Zahl der gewonnenen Stufen zurück. */
export function gainXp(p: Progress, amount: number): number {
  let gained = 0;
  p.xp += amount;
  while (p.level < MAX_LEVEL && p.xp >= xpToNext(p.level)) {
    p.xp -= xpToNext(p.level);
    p.level += 1;
    p.points += 1;
    gained += 1;
  }
  if (p.level >= MAX_LEVEL) p.xp = 0;
  return gained;
}

export function spendPoint(p: Progress, stat: StatId): boolean {
  if (p.points <= 0) return false;
  p.points -= 1;
  p.stats[stat] += 1;
  return true;
}

/** Abgeleitete Werte: Lebenswerte bleiben als Prozent gespeichert, diese Grössen skalieren sie */
export function derived(p: Progress) {
  return {
    maxHealth: 100 + p.stats.leben * 10,
    maxStamina: 100 + p.stats.ausdauer * 10,
    maxWeight: 150 + p.stats.gewicht * 15,
    melee: 1 + p.stats.nahkampf * 0.06,
    /** Anteil, um den Kälte langsamer wirkt */
    coldResist: Math.min(0.75, p.stats.kaelte * 0.08)
  };
}
