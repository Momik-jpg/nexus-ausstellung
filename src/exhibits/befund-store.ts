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
    /** Altes Format (reines Array ohne Hülle): Nur dort dürfen Prüfsummen fehlen */
    legacy: boolean;
  }
  | { ok: false; error: string };

/**
 * Prüft beliebige Daten (aus Datei oder Speicher) und übernimmt nur bekannte Felder in neue Objekte.
 * Akzeptiert das aktuelle Exportformat und die alte Form (reines Array von Versionen).
 */
export function checkVersions(data: unknown, now = Date.now()): Checked {
  let list: unknown;
  const legacy = Array.isArray(data);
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
  return { ok: true, versions: out, hashes, ids, legacy };
}

/** Ob dieser Bestand als Exportdatei unter dem eigenen Importlimit bleibt. Vor jeder Übernahme prüfen, nicht erst beim Export. */
export function fitsExport(versions: Version[], now = new Date()): boolean {
  return utf8Bytes(serializeExport(versions, now)) <= LIMITS.fileBytes;
}

/**
 * Vergleicht die Prüfsummen aus den Daten mit den nachgerechneten.
 * `mismatched`: Eine Prüfsumme steht da, passt aber nicht zum Inhalt (auch: ist keine gültige SHA-256-Angabe).
 * `missing`: Es steht keine da. Das ist nur im alten Format ohne Hülle unverdächtig. Mit `required` (aktuelles
 * Exportformat, Datensatz in der Datenbank) zählt eine fehlende Prüfsumme als unpassend: Sie wurde entfernt.
 */
export function verifyHashes(claimed: readonly (string | null)[], actual: readonly string[], required = false): { mismatched: number[]; missing: number[] } {
  const mismatched: number[] = [], missing: number[] = [];
  actual.forEach((h, i) => {
    const c = claimed[i] ?? null;
    if (c === null || c === '') (required ? mismatched : missing).push(i);
    else if (c.toLowerCase() !== h) mismatched.push(i);
  });
  return { mismatched, missing };
}

export interface DiffLine { type: 'same' | 'add' | 'del'; text: string }

/**
 * Rechenbudget des Zeilenvergleichs: Produkt der Zeilenzahlen beider Seiten nach dem Abtrennen des gemeinsamen
 * Anfangs und Schlusses. Der Vergleich läuft bei jeder Eingabe im Hauptthread; gemessen (Node 24, Entwicklungsgerät,
 * 6. Dezember 2026) kostete die alte Grenze von 4 Mio. Feldern 85 bis 220 ms je Aufruf. Mit 250 000 Feldern und
 * abgetrenntem Anfang und Schluss bleibt der teuerste Fall unter einem Bild.
 */
export const DIFF_CELLS = 250_000;

/** Wie viele Felder der Vergleich für diese zwei Texte rechnen muss (0: nur Anfang und Schluss verglichen) */
export function diffCost(before: string, after: string): number {
  const a = before === '' ? [] : before.split('\n'), b = after === '' ? [] : after.split('\n');
  const { head, tail } = commonEnds(a, b);
  return (a.length - head - tail) * (b.length - head - tail);
}

function commonEnds(a: string[], b: string[]): { head: number; tail: number } {
  const max = Math.min(a.length, b.length);
  let head = 0;
  while (head < max && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < max - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  return { head, tail };
}

/**
 * Zeilenvergleich zweier Texte (längste gemeinsame Teilfolge). `del` steht nur im alten, `add` nur im neuen Text.
 * Gleiche Zeilen am Anfang und am Schluss werden vorab abgetrennt: Eine übliche Bearbeitung ändert wenige Zeilen,
 * dann bleibt fast nichts zu rechnen. Übersteigt der Rest das Budget, wird er als «entfernt, dann neu» gemeldet,
 * statt die Oberfläche zu blockieren.
 */
export function diffLines(before: string, after: string): DiffLine[] {
  const a0 = before === '' ? [] : before.split('\n'), b0 = after === '' ? [] : after.split('\n');
  const { head, tail } = commonEnds(a0, b0);
  const a = a0.slice(head, a0.length - tail), b = b0.slice(head, b0.length - tail);
  const out: DiffLine[] = a0.slice(0, head).map((text): DiffLine => ({ type: 'same', text }));
  const n = a.length, m = b.length;
  if (n * m > DIFF_CELLS) {
    for (const text of a) out.push({ type: 'del', text });
    for (const text of b) out.push({ type: 'add', text });
  } else if (n && m) {
    // lcs[i * w + j]: Länge der längsten gemeinsamen Teilfolge von a[i..] und b[j..]; ein zusammenhängender Speicherblock
    const w = m + 1;
    const lcs = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i * w + j] = a[i] === b[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) { out.push({ type: 'same', text: a[i] }); i++; j++; }
      else if (lcs[(i + 1) * w + j] >= lcs[i * w + j + 1]) out.push({ type: 'del', text: a[i++] });
      else out.push({ type: 'add', text: b[j++] });
    }
    while (i < n) out.push({ type: 'del', text: a[i++] });
    while (j < m) out.push({ type: 'add', text: b[j++] });
  } else {
    for (const text of a) out.push({ type: 'del', text });
    for (const text of b) out.push({ type: 'add', text });
  }
  for (const text of a0.slice(a0.length - tail)) out.push({ type: 'same', text });
  return out;
}

/** Zählt geänderte Zeilen für die Statuszeile */
export function diffSummary(d: DiffLine[]): { added: number; removed: number } {
  return { added: d.filter((x) => x.type === 'add').length, removed: d.filter((x) => x.type === 'del').length };
}
