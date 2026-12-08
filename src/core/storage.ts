// localStorage kann fehlen (privates Fenster, Richtlinien) oder voll sein. Diese Helfer werfen nie.

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function readString(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

/** @returns false, wenn nicht gespeichert werden konnte */
export function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const STORAGE_FAILED = 'Speichern nicht möglich: Der Browser erlaubt hier keinen lokalen Speicher. Die Demo läuft trotzdem weiter.';

/**
 * Liest eine gespeicherte Zahl. Alles, was keine endliche Zahl im erlaubten Bereich ist (verändert, beschädigt,
 * aus einer anderen Version), ergibt den Ersatzwert, statt als NaN oder Unendlich weiterzuleben.
 */
export function parseStoredNumber(raw: string | null, fallback: number, min: number, max: number): number {
  if (raw === null || raw.trim() === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}
