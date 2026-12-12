// Einstellungen des Spielers (Maus, Sicht, Ton), im Browser gespeichert.
export interface Settings {
  /** Mausempfindlichkeit (1 = normal) */
  sens: number;
  invertY: boolean;
  /** Sichtfeld in Grad */
  fov: number;
  /** Lautstärke 0..1 */
  volume: number;
  /** Musiklautstärke 0..1 (zusätzlich zur Gesamtlautstärke) */
  music: number;
  /** Bilder pro Sekunde anzeigen */
  fps: boolean;
  /** Ansicht: 3. Person (von hinten über die Schulter) oder 1. Person (aus den Augen); auch mit V */
  view: 'third' | 'first';
}

const KEY = 'wildkamm.settings';
const DEFAULTS: Settings = { sens: 1, invertY: false, fov: 70, volume: 0.8, music: 0.6, fps: false, view: 'third' };

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    const out = { ...DEFAULTS, ...raw };
    if (out.view !== 'first' && out.view !== 'third') out.view = 'third';
    return out;
  } catch {
    return { ...DEFAULTS };
  }
}

/** Die aktuellen Einstellungen; Änderungen wirken sofort und werden gespeichert */
export const settings: Settings = load();

export function saveSettings(): void {
  localStorage.setItem(KEY, JSON.stringify(settings));
}
