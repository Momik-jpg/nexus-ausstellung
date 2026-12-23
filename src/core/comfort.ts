// Regler für Sichtfeld, Umsehen und Kopfbewegung: Grenzen und Prüfung, ohne DOM (Tests).

export interface Comfort {
  /** Zusätzliche Grad zum Bildwinkel der jeweiligen Ansicht */
  fov: number;
  /** Faktor auf die Drehung beim Ziehen */
  look: number;
  /** Anteil von Wippen, Schwanken und Mitgehen des Blicks (0 = ruhig) */
  sway: number;
}

export const COMFORT_KEY = 'nexus.comfort';
export const COMFORT_DEFAULT: Comfort = { fov: 0, look: 1, sway: 1 };
export const COMFORT_RANGE: Record<keyof Comfort, { min: number; max: number; step: number }> = {
  fov: { min: -10, max: 20, step: 1 },
  look: { min: 0.4, max: 2, step: 0.1 },
  sway: { min: 0, max: 1, step: 0.1 }
};

/** Fehlende oder unbrauchbare Werte fallen einzeln auf die Vorgabe zurück. */
export function parseComfort(stored: unknown): Comfort {
  const out = { ...COMFORT_DEFAULT };
  if (stored === null || typeof stored !== 'object') return out;
  for (const k of Object.keys(out) as (keyof Comfort)[]) {
    const v = (stored as Record<string, unknown>)[k], { min, max } = COMFORT_RANGE[k];
    if (typeof v === 'number' && v >= min && v <= max) out[k] = v;
  }
  return out;
}
