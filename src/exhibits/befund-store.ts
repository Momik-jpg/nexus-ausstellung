// Datengrenzen des Versionstresors (Befund-Demo). Reine Funktionen ohne DOM, damit sie testbar sind.
// Derselbe Validator gilt für gespeicherte und importierte Daten.

export interface Version {
  id: string; at: number; hash: string; content: string;
  /** Die gespeicherte Prüfsumme passt nicht zum Inhalt: Er wurde ausserhalb der App verändert oder ist beschädigt */
  tampered?: boolean;
}

/** SHA-256 als 64 Hex-Zeichen in Kleinbuchstaben */
export const HASH_RE = /^[0-9a-f]{64}$/;

export const LIMITS = {
  /** Grösste Importdatei; wird vor dem Einlesen geprüft */
  fileBytes: 1024 * 1024,
  /** Höchstzahl gespeicherter Versionen */
  versions: 16,
  /** Grösster Inhalt einer Version, gemessen in UTF-8-Bytes */
  contentBytes: 32 * 1024
} as const;

export const SCHEMA_VERSION = 1;
const MIN_TIME = Date.UTC(2000, 0, 1);

export const utf8Bytes = (s: string) => new TextEncoder().encode(s).length;

export interface ExportFile {
  app: 'nexus-befund';
  schemaVersion: number;
  exportedAt: string;
  /** Prüfsummen, keine Signaturen: sie belegen keine Urheberschaft */
  hashAlgorithm: 'SHA-256';
  versions: { at: number; hash: string; content: string }[];
}

/** Exportdatei genau so, wie sie heruntergeladen wird; die Grösse dieser Zeichenkette zählt für das Limit */
export function serializeExport(versions: Version[], now = new Date()): string {
  const file: ExportFile = {
    app: 'nexus-befund',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    hashAlgorithm: 'SHA-256',
    versions: versions.map((v) => ({ at: v.at, hash: v.hash, content: v.content }))
  };
  return JSON.stringify(file, null, 2);
}

export type Checked =
  | {
    ok: true; versions: { at: number; content: string }[];
    /** Prüfsummen, wie sie in den Daten stehen (ungeprüft); null, wo keine Zeichenkette steht */
    hashes: (string | null)[];
    /** Kennungen aus den Daten; null, wo keine brauchbare steht */
    ids: (string | null)[];
  }
  | { ok: false; error: string };

/**
 * Prüft beliebige Daten (aus Datei oder Speicher) und übernimmt nur bekannte Felder in neue Objekte.
 * Akzeptiert das aktuelle Exportformat und die alte Form (reines Array von Versionen).
 */
export function checkVersions(data: unknown, now = Date.now()): Checked {
  let list: unknown;
  if (Array.isArray(data)) {
    list = data; // altes Format ohne Hülle: migrieren
  } else if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    if (d.app !== 'nexus-befund') return { ok: false, error: 'Die Datei ist kein Befund-Export von NEXUS.' };
    if (d.schemaVersion !== SCHEMA_VERSION) return { ok: false, error: `Unbekannte Formatversion (${String(d.schemaVersion)}).` };
    list = d.versions;
  } else {
    return { ok: false, error: 'Die Datei enthält keine Versionsliste.' };
  }
  if (!Array.isArray(list)) return { ok: false, error: 'Die Datei enthält keine Versionsliste.' };
  if (list.length > LIMITS.versions) return { ok: false, error: `Zu viele Versionen (${list.length}); erlaubt sind höchstens ${LIMITS.versions}.` };
  const out: { at: number; content: string }[] = [];
  const hashes: (string | null)[] = [], ids: (string | null)[] = [];
  for (let i = 0; i < list.length; i++) {
    const v = list[i] as Record<string, unknown> | null;
    if (!v || typeof v !== 'object') return { ok: false, error: `Version ${i + 1} ist kein Objekt.` };
    const at = v.at, content = v.content;
    if (typeof at !== 'number' || !Number.isFinite(at) || at < MIN_TIME || at > now + 86_400_000) return { ok: false, error: `Version ${i + 1} hat keinen gültigen Zeitpunkt.` };
    if (typeof content !== 'string') return { ok: false, error: `Version ${i + 1} hat keinen Textinhalt.` };
    if (utf8Bytes(content) > LIMITS.contentBytes) return { ok: false, error: `Version ${i + 1} ist grösser als ${LIMITS.contentBytes / 1024} KiB.` };
    out.push({ at, content });
    // Überlange Angaben sind keine Prüfsumme: als unpassend merken, aber nicht mitschleppen
    hashes.push(typeof v.hash === 'string' ? (v.hash.length <= 128 ? v.hash : '?') : null);
    ids.push(typeof v.id === 'string' && /^[0-9a-zA-Z-]{1,64}$/.test(v.id) && !ids.includes(v.id) ? v.id : null);
  }
  return { ok: true, versions: out, hashes, ids };
}

/** Ob dieser Bestand als Exportdatei unter dem eigenen Importlimit bleibt. Vor jeder Übernahme prüfen, nicht erst beim Export. */
export function fitsExport(versions: Version[], now = new Date()): boolean {
  return utf8Bytes(serializeExport(versions, now)) <= LIMITS.fileBytes;
}

/**
 * Vergleicht die Prüfsummen aus den Daten mit den nachgerechneten.
 * `mismatched`: Eine Prüfsumme steht da, passt aber nicht zum Inhalt (auch: ist keine gültige SHA-256-Angabe).
 * `missing`: Es steht keine da (alte Daten); das ist kein Hinweis auf eine Veränderung.
 */
export function verifyHashes(claimed: readonly (string | null)[], actual: readonly string[]): { mismatched: number[]; missing: number[] } {
  const mismatched: number[] = [], missing: number[] = [];
  actual.forEach((h, i) => {
    const c = claimed[i] ?? null;
    if (c === null || c === '') missing.push(i);
    else if (c.toLowerCase() !== h) mismatched.push(i);
  });
  return { mismatched, missing };
}

/** So liegt der Bestand im Browser-Speicher: nur bekannte Felder, in fester Reihenfolge */
export function serializeStore(versions: readonly Version[]): string {
  return JSON.stringify(versions.map((v) => ({ id: v.id, at: v.at, hash: v.hash, content: v.content })));
}

export type CommitResult = 'saved' | 'conflict' | 'failed';
/**
 * Schreibt nur, wenn im Speicher noch steht, was diese Seite zuletzt gelesen oder geschrieben hat.
 * Sonst hat ein anderer Tab inzwischen gespeichert: `conflict`, und nichts wird überschrieben.
 * Das Schreiben wird durch Zurücklesen geprüft.
 */
export function commitRaw(
  key: string,
  expected: string | null,
  next: string,
  read: (key: string) => string | null,
  write: (key: string, value: string) => boolean
): CommitResult {
  if (read(key) !== expected) return 'conflict';
  if (!write(key, next)) return 'failed';
  return read(key) === next ? 'saved' : 'failed';
}

export type RescueResult = { status: 'saved' | 'already'; key: string } | { status: 'failed' };
/** Höchstzahl Rettungsplätze; ältere Rettungen werden nie überschrieben */
export const RESCUE_SLOTS = 8;

/**
 * Bewahrt beschädigte Speicherdaten unverändert auf. Überschreibt keine vorhandene Rettung,
 * prüft das Schreiben durch Zurücklesen und meldet nur das tatsächliche Ergebnis.
 */
export function rescueRaw(
  raw: string,
  baseKey: string,
  read: (key: string) => string | null,
  write: (key: string, value: string) => boolean
): RescueResult {
  for (let i = 0; i < RESCUE_SLOTS; i++) {
    const key = i === 0 ? baseKey : `${baseKey}.${i}`;
    const existing = read(key);
    if (existing === raw) return { status: 'already', key };
    if (existing !== null) continue;
    return write(key, raw) && read(key) === raw ? { status: 'saved', key } : { status: 'failed' };
  }
  return { status: 'failed' };
}

export interface DiffLine { type: 'same' | 'add' | 'del'; text: string }

/** Ab dieser Zeilenzahl (Produkt beider Seiten) wird nicht mehr zeilengenau verglichen */
const DIFF_CELLS = 4_000_000;

/**
 * Zeilenvergleich zweier Texte (längste gemeinsame Teilfolge). `del` steht nur im alten, `add` nur im neuen Text.
 * Sehr grosse Texte werden als «alles entfernt, alles neu» gemeldet statt den Browser zu blockieren.
 */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before === '' ? [] : before.split('\n'), b = after === '' ? [] : after.split('\n');
  if (a.length * b.length > DIFF_CELLS) return [...a.map((text): DiffLine => ({ type: 'del', text })), ...b.map((text): DiffLine => ({ type: 'add', text }))];
  const n = a.length, m = b.length;
  // lcs[i][j]: Länge der längsten gemeinsamen Teilfolge von a[i..] und b[j..]
  const lcs: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push({ type: 'same', text: a[i] }); i++; j++; }
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) out.push({ type: 'del', text: a[i++] });
    else out.push({ type: 'add', text: b[j++] });
  }
  while (i < n) out.push({ type: 'del', text: a[i++] });
  while (j < m) out.push({ type: 'add', text: b[j++] });
  return out;
}

/** Zählt geänderte Zeilen für die Statuszeile */
export function diffSummary(d: DiffLine[]): { added: number; removed: number } {
  return { added: d.filter((x) => x.type === 'add').length, removed: d.filter((x) => x.type === 'del').length };
}
