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
