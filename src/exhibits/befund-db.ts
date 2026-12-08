// Versionstresor in IndexedDB.
// Ein einziger Datensatz hält Bestand, Revision und Rückholbestand. Jede Änderung liest ihn, prüft die Revision und
// schreibt ihn in derselben Transaktion zurück. IndexedDB führt Schreibtransaktionen auf einem Objektspeicher über alle
// Tabs hinweg nacheinander aus: Zwischen Prüfen und Schreiben kann kein anderer Tab schreiben, und der Rückholbestand
// entsteht im selben Schritt wie die Änderung, nicht danach.
// Die Datenbank wird übergeben (Tests laufen gegen eine Nachbildung, der Browser gegen `indexedDB`).
import { checkVersions } from './befund-store.ts';

export const DB_NAME = 'nexus-befund';
export const STORE = 'state';
export const MAIN = 'main';
/** Format des Datensatzes. 2 = IndexedDB mit Revision; 1 war das Array in localStorage. */
export const RECORD_SCHEMA = 2;
export const LEGACY_KEY = 'nexus.befund.versions';
/** Unveränderte Kopie der alten localStorage-Daten nach geglückter Migration */
export const LEGACY_BACKUP_KEY = 'nexus.befund.versions.migrated';

export interface StoredVersion { id: string; at: number; hash: string; content: string }
export type UndoReason = 'import' | 'clear' | 'restore' | 'limit';
export interface Undo { versions: StoredVersion[]; at: number; reason: UndoReason }
export interface State { revision: number; versions: StoredVersion[]; undo: Undo | null }
export type ReadResult =
  | { kind: 'ok'; state: State }
  /** Der Datensatz ist nicht lesbar. Er bleibt unangetastet, bis er ausdrücklich ersetzt wird (dann mit Kopie). */
  | { kind: 'damaged'; raw: string; error: string };

export type Change =
  /** Bestand ersetzen. `capture` bewahrt den bisherigen Bestand in derselben Transaktion als Rückholbestand auf. */
  | { type: 'replace'; versions: StoredVersion[]; undo: 'keep' | 'capture'; reason?: UndoReason }
  /** Bestand und Rückholbestand tauschen */
  | { type: 'restore-undo' };

export type CommitResult =
  | { status: 'saved'; state: State }
  /** Ein anderer Tab hat inzwischen geschrieben. Nichts wurde verändert; `current` ist der Stand in der Datenbank. */
  | { status: 'conflict'; current: ReadResult }
  | { status: 'failed'; error: string };

export interface BefundDb {
  read(): Promise<ReadResult>;
  /**
   * @param expectedRevision Revision des Stands, aus dem die Änderung vorbereitet wurde. Der Aufrufer hält sie fest,
   * bevor er wartet oder rechnet; weicht die Datenbank davon ab, wird nichts geschrieben.
   * @param overwriteDamaged Einen unlesbaren Datensatz ersetzen. Er wird in derselben Transaktion unter einem
   * eigenen Schlüssel aufbewahrt.
   */
  commit(expectedRevision: number, change: Change, overwriteDamaged?: boolean): Promise<CommitResult>;
  close(): void;
}

const EMPTY: State = { revision: 0, versions: [], undo: null };
const REASONS: readonly string[] = ['import', 'clear', 'restore', 'limit'];

function parseVersions(list: unknown, what: string, now: number): { ok: true; versions: StoredVersion[] } | { ok: false; error: string } {
  if (!Array.isArray(list)) return { ok: false, error: `${what}: keine Versionsliste.` };
  const res = checkVersions(list, now);
  if (!res.ok) return { ok: false, error: `${what}: ${res.error}` };
  const out: StoredVersion[] = [];
  for (let i = 0; i < res.versions.length; i++) {
    const id = res.ids[i], hash = res.hashes[i];
    if (id === null) return { ok: false, error: `${what}: Version ${i + 1} hat keine gültige oder eine doppelte Kennung.` };
    // Im Datensatz gehört zu jeder Version eine Prüfsumme. Fehlt sie, wurde sie entfernt: als unpassend führen, nie still ergänzen.
    out.push({ id, at: res.versions[i].at, hash: hash ?? '', content: res.versions[i].content });
  }
  return { ok: true, versions: out };
}

/** Prüft einen Datensatz aus der Datenbank und übernimmt nur bekannte Felder in neue Objekte */
export function parseRecord(rec: unknown, now = Date.now()): { ok: true; state: State } | { ok: false; error: string } {
  if (rec === undefined) return { ok: true, state: EMPTY };
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return { ok: false, error: 'Der Datensatz ist kein Objekt.' };
  const r = rec as Record<string, unknown>;
  if (r.schema !== RECORD_SCHEMA) return { ok: false, error: `Unbekanntes Datensatzformat (${String(r.schema)}).` };
  if (typeof r.revision !== 'number' || !Number.isSafeInteger(r.revision) || r.revision < 1) return { ok: false, error: 'Der Datensatz hat keine gültige Revision.' };
  const v = parseVersions(r.versions, 'Bestand', now);
  if (!v.ok) return v;
  let undo: Undo | null = null;
  if (r.undo !== null && r.undo !== undefined) {
    const u = r.undo as Record<string, unknown>;
    if (typeof u !== 'object' || Array.isArray(u)) return { ok: false, error: 'Der Rückholbestand ist kein Objekt.' };
    const uv = parseVersions(u.versions, 'Rückholbestand', now);
    if (!uv.ok) return uv;
    if (typeof u.at !== 'number' || !Number.isFinite(u.at)) return { ok: false, error: 'Der Rückholbestand hat keinen Zeitpunkt.' };
    if (typeof u.reason !== 'string' || !REASONS.includes(u.reason)) return { ok: false, error: 'Der Rückholbestand nennt keinen bekannten Anlass.' };
    undo = { versions: uv.versions, at: u.at, reason: u.reason as UndoReason };
  }
  return { ok: true, state: { revision: r.revision, versions: v.versions, undo } };
}

const toRecord = (s: State) => ({ schema: RECORD_SCHEMA, revision: s.revision, versions: s.versions, undo: s.undo });
const describe = (e: unknown) => (e instanceof Error || (typeof DOMException !== 'undefined' && e instanceof DOMException) ? `${(e as Error).name}: ${(e as Error).message}` : String(e));
const rawOf = (rec: unknown) => { try { return JSON.stringify(rec) ?? String(rec); } catch { return String(rec); } };

/** Öffnet die Datenbank. Wirft, wenn der Browser IndexedDB nicht anbietet oder sperrt. */
export function openDb(idb: IDBFactory, now: () => number = Date.now): Promise<BefundDb> {
  return new Promise((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try { req = idb.open(DB_NAME, 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
    req.onblocked = () => reject(new Error('Die Datenbank ist durch einen anderen Tab blockiert.'));
    req.onerror = () => reject(req.error ?? new Error('IndexedDB lässt sich nicht öffnen.'));
    req.onsuccess = () => {
      const db = req.result;
      // Ein neuerer Tab will das Format ändern: Platz machen statt ihn zu blockieren
      db.onversionchange = () => db.close();
      const toResult = (rec: unknown): ReadResult => {
        const p = parseRecord(rec, now());
        return p.ok ? { kind: 'ok', state: p.state } : { kind: 'damaged', raw: rawOf(rec), error: p.error };
      };
      resolve({
        close: () => db.close(),
        read: () => new Promise<ReadResult>((res, rej) => {
          let tx: IDBTransaction;
          try { tx = db.transaction(STORE, 'readonly'); } catch (e) { rej(e); return; }
          const get = tx.objectStore(STORE).get(MAIN);
          get.onsuccess = () => res(toResult(get.result));
          get.onerror = () => rej(get.error);
        }),
        commit: (expectedRevision, change, overwriteDamaged = false) => new Promise<CommitResult>((res) => {
          let tx: IDBTransaction;
          try { tx = db.transaction(STORE, 'readwrite'); } catch (e) { res({ status: 'failed', error: describe(e) }); return; }
          let outcome: CommitResult = { status: 'failed', error: 'Die Transaktion wurde nicht abgeschlossen.' };
          // Gemeldet wird erst, wenn die Transaktion wirklich abgeschlossen ist; ein Abbruch lässt alles unverändert
          tx.oncomplete = () => res(outcome);
          // Die Ursache nennen, wenn sie bekannt ist (zum Beispiel erschöpftes Kontingent)
          let cause: string | null = null;
          tx.onabort = () => res({ status: 'failed', error: cause ?? describe(tx.error ?? 'Transaktion abgebrochen') });
          const os = tx.objectStore(STORE);
          const get = os.get(MAIN);
          get.onsuccess = () => {
            try {
              const cur = toResult(get.result);
              let base: State;
              if (cur.kind === 'damaged') {
                if (!overwriteDamaged) { outcome = { status: 'conflict', current: cur }; return; }
                // Den unlesbaren Datensatz in derselben Transaktion aufbewahren
                os.put(get.result, `rescue-${now()}`);
                const rev = (get.result as { revision?: unknown } | null)?.revision;
                base = { ...EMPTY, revision: typeof rev === 'number' && Number.isSafeInteger(rev) && rev > 0 ? rev : 0 };
              } else {
                if (cur.state.revision !== expectedRevision) { outcome = { status: 'conflict', current: cur }; return; }
                base = cur.state;
              }
              let next: State;
              if (change.type === 'restore-undo') {
                if (!base.undo) { outcome = { status: 'failed', error: 'Es gibt keinen Rückholbestand.' }; return; }
                next = { revision: base.revision + 1, versions: base.undo.versions, undo: base.versions.length ? { versions: base.versions, at: now(), reason: 'restore' } : null };
              } else {
                const undo = change.undo === 'capture' && base.versions.length ? { versions: base.versions, at: now(), reason: change.reason ?? 'import' } : base.undo;
                next = { revision: base.revision + 1, versions: change.versions.map((v) => ({ id: v.id, at: v.at, hash: v.hash, content: v.content })), undo };
              }
              // Nichts schreiben, was beim nächsten Lesen als beschädigt gälte
              const check = parseRecord(toRecord(next), now());
              if (!check.ok) { outcome = { status: 'failed', error: check.error }; return; }
              os.put(toRecord(next), MAIN);
              outcome = { status: 'saved', state: check.state };
            } catch (e) {
              cause = describe(e);
              outcome = { status: 'failed', error: cause };
              try { tx.abort(); } catch { /* schon beendet */ }
            }
          };
          get.onerror = () => { outcome = { status: 'failed', error: describe(get.error) }; };
        })
      });
    };
  });
}

const sameVersions = (a: StoredVersion[], b: StoredVersion[]) => a.length === b.length && a.every((v, i) => v.id === b[i].id && v.at === b[i].at && v.hash === b[i].hash && v.content === b[i].content);

export interface LegacyAccess {
  read(key: string): string | null;
  write(key: string, value: string): boolean;
  remove(key: string): boolean;
}
export type Migration =
  | { status: 'none' }
  /** Übernommen; die alten Daten liegen unverändert unter LEGACY_BACKUP_KEY */
  | { status: 'migrated'; count: number }
  /** Übernommen, aber die Kopie liess sich nicht anlegen: Die alten Daten bleiben deshalb an ihrem Platz stehen */
  | { status: 'migrated-kept-legacy'; count: number }
  /** Die Datenbank hatte schon einen Bestand; die alten Daten bleiben unberührt */
  | { status: 'left'; raw: string }
  /** Die alten Daten sind ungültig; sie bleiben unberührt */
  | { status: 'damaged'; raw: string; error: string }
  | { status: 'failed'; error: string };

/**
 * Übernimmt den Bestand aus localStorage (Format bis 5. Dezember 2026) einmalig in die Datenbank.
 * Reihenfolge: in die Datenbank schreiben, zurücklesen und vergleichen, Kopie anlegen, erst dann den alten Schlüssel
 * entfernen. Bricht irgendein Schritt ab, bleiben die alten Daten stehen.
 */
export async function migrateLegacy(
  db: BefundDb,
  legacy: LegacyAccess,
  sha: (text: string) => Promise<string>,
  uuid: () => string,
  now = Date.now()
): Promise<Migration> {
  const raw = legacy.read(LEGACY_KEY);
  if (raw === null) return { status: 'none' };
  let cur: ReadResult;
  try { cur = await db.read(); } catch (e) { return { status: 'failed', error: describe(e) }; }
  if (cur.kind === 'damaged' || cur.state.revision > 0) return { status: 'left', raw };
  let parsed: unknown = null;
  try { parsed = JSON.parse(raw); } catch { /* unten als ungültig behandelt */ }
  const res = checkVersions(parsed, now);
  if (!res.ok) return { status: 'damaged', raw, error: res.error };
  const versions: StoredVersion[] = [];
  for (let i = 0; i < res.versions.length; i++) {
    const v = res.versions[i];
    // Im alten Format gab es Bestände ohne Prüfsumme: Nur dort wird sie ergänzt. Eine vorhandene bleibt, wie sie ist.
    versions.push({ id: res.ids[i] ?? uuid(), at: v.at, hash: res.hashes[i] ?? await sha(v.content), content: v.content });
  }
  const done = await db.commit(0, { type: 'replace', versions, undo: 'keep' });
  if (done.status === 'conflict') return { status: 'left', raw };
  if (done.status === 'failed') return { status: 'failed', error: done.error };
  // Zurücklesen: Erst wenn der Bestand nachweislich in der Datenbank steht, wird der alte Schlüssel angefasst
  const back = await db.read();
  if (back.kind !== 'ok' || !sameVersions(back.state.versions, versions)) return { status: 'failed', error: 'Der übernommene Bestand liess sich nicht zurücklesen.' };
  if (!legacy.write(LEGACY_BACKUP_KEY, raw) || legacy.read(LEGACY_BACKUP_KEY) !== raw) return { status: 'migrated-kept-legacy', count: versions.length };
  legacy.remove(LEGACY_KEY);
  return { status: 'migrated', count: versions.length };
}
