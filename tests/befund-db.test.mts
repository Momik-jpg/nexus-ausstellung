// Versionstresor in IndexedDB: Transaktionen, Revision, Rückholbestand, Migration.
// Läuft gegen fake-indexeddb (eine Nachbildung in Node). Die echten Browser prüft tests/e2e/befund.spec.ts.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { IDBFactory } from 'fake-indexeddb';
import { DB_NAME, LEGACY_BACKUP_KEY, LEGACY_KEY, MAIN, migrateLegacy, openDb, parseRecord, RECORD_SCHEMA, STORE, type StoredVersion } from '../src/exhibits/befund-db.ts';
import { checkVersions, DIFF_CELLS, diffCost, diffLines, LIMITS, serializeExport, verifyHashes } from '../src/exhibits/befund-store.ts';

const now = Date.UTC(2026, 11, 6);
const clock = () => now;
const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const shaAsync = async (text: string) => sha(text);
let idn = 0;
const uuid = () => `u${++idn}`;
const ver = (content: string, id = uuid(), at = now - 1000): StoredVersion => ({ id, at, hash: sha(content), content });
const contents = (list: { content: string }[]) => list.map((v) => v.content);
let n = 0;
const t = async (name: string, fn: () => Promise<void> | void) => { await fn(); n++; console.log('ok', name); };
const okState = async (db: Awaited<ReturnType<typeof openDb>>) => { const r = await db.read(); assert.equal(r.kind, 'ok'); if (r.kind !== 'ok') throw new Error('beschädigt'); return r.state; };
/** Direkter Zugriff an der App vorbei (wie ein Eingriff über die Entwicklerwerkzeuge) */
const rawPut = (idb: IDBFactory, value: unknown, key = MAIN) => new Promise<void>((res, rej) => {
  const req = idb.open(DB_NAME, 1);
  req.onupgradeneeded = () => req.result.createObjectStore(STORE);
  req.onsuccess = () => { const tx = req.result.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(value, key); tx.oncomplete = () => { req.result.close(); res(); }; tx.onerror = () => rej(tx.error); };
});
const rawGet = (idb: IDBFactory, key: string) => new Promise<unknown>((res, rej) => {
  const req = idb.open(DB_NAME, 1);
  req.onsuccess = () => { const g = req.result.transaction(STORE, 'readonly').objectStore(STORE).get(key); g.onsuccess = () => { req.result.close(); res(g.result); }; g.onerror = () => rej(g.error); };
});
const rawKeys = (idb: IDBFactory) => new Promise<string[]>((res, rej) => {
  const req = idb.open(DB_NAME, 1);
  req.onsuccess = () => { const g = req.result.transaction(STORE, 'readonly').objectStore(STORE).getAllKeys(); g.onsuccess = () => { req.result.close(); res(g.result.map(String)); }; g.onerror = () => rej(g.error); };
});
const legacyMem = (init: Record<string, string> = {}, failKeys: string[] = []) => {
  const m = new Map(Object.entries(init));
  return { m, read: (k: string) => m.get(k) ?? null, write: (k: string, v: string) => { if (failKeys.includes(k)) return false; m.set(k, v); return true; }, remove: (k: string) => m.delete(k) };
};

await t('leere Datenbank: Revision 0, kein Bestand, kein Rückholbestand', async () => {
  const db = await openDb(new IDBFactory(), clock);
  assert.deepEqual(await okState(db), { revision: 0, versions: [], undo: null });
});

await t('Schreiben erhöht die Revision und übersteht ein neues Öffnen', async () => {
  const idb = new IDBFactory();
  const db = await openDb(idb, clock);
  const r = await db.commit(0, { type: 'replace', versions: [ver('eins')], undo: 'keep' });
  assert.equal(r.status, 'saved');
  db.close();
  const again = await okState(await openDb(idb, clock));
  assert.equal(again.revision, 1);
  assert.deepEqual(contents(again.versions), ['eins']);
});

// ---------- (d) aus dem Audit: Der vorbereitete Bestand ist veraltet, wenn endlich geschrieben wird ----------
await t('veralteter Stand: Wer aus Revision 1 vorbereitet hat, schreibt nicht über Revision 2', async () => {
  const idb = new IDBFactory();
  const a = await openDb(idb, clock), b = await openDb(idb, clock);
  await a.commit(0, { type: 'replace', versions: [ver('Basis')], undo: 'keep' });
  // Tab B liest Revision 1 und bereitet seinen Bestand vor
  const seenByB = (await okState(b)).revision;
  const preparedByB = [ver('Basis'), ver('von B')];
  // Inzwischen sichert Tab A; B erfährt davon (oder auch nicht), sein vorbereiteter Bestand bleibt veraltet
  assert.equal((await a.commit(1, { type: 'replace', versions: [ver('Basis'), ver('von A')], undo: 'keep' })).status, 'saved');
  const r = await b.commit(seenByB, { type: 'replace', versions: preparedByB, undo: 'keep' });
  assert.equal(r.status, 'conflict');
  assert.deepEqual(contents((await okState(b)).versions), ['Basis', 'von A']);
});

// ---------- (c) aus dem Audit: zwei Tabs schreiben im selben Augenblick ----------
await t('gleichzeitig: Von zwei Schreibern mit demselben Ausgangsstand gewinnt genau einer, nichts geht verloren', async () => {
  for (let round = 0; round < 50; round++) {
    const idb = new IDBFactory();
    const a = await openDb(idb, clock), b = await openDb(idb, clock);
    await a.commit(0, { type: 'replace', versions: [ver('Basis')], undo: 'keep' });
    // Beide Aufrufe starten, bevor einer fertig ist; die Reihenfolge wechselt
    const calls = [
      () => a.commit(1, { type: 'replace', versions: [ver('Basis'), ver('A')], undo: 'keep' }),
      () => b.commit(1, { type: 'replace', versions: [ver('Basis'), ver('B')], undo: 'keep' })
    ];
    if (round % 2) calls.reverse();
    const results = await Promise.all(calls.map((c) => c()));
    assert.deepEqual(results.map((r) => r.status).sort(), ['conflict', 'saved']);
    const state = await okState(a);
    assert.equal(state.revision, 2);
    assert.equal(state.versions.length, 2);
    const winner = results.find((r) => r.status === 'saved');
    if (winner?.status === 'saved') assert.deepEqual(contents(state.versions), contents(winner.state.versions));
  }
});
await t('zwölf Schreibvorgänge aus vier Tabs gleichzeitig, mit Wiederholung nach Konflikt: Alle zwölf Versionen sind am Ende da', async () => {
  const idb = new IDBFactory();
  const tabs = await Promise.all(Array.from({ length: 4 }, () => openDb(idb, clock)));
  const add = async (tab: (typeof tabs)[number], content: string) => {
    for (;;) {
      const s = await okState(tab);
      const r = await tab.commit(s.revision, { type: 'replace', versions: [...s.versions, ver(content)].slice(-LIMITS.versions), undo: 'keep' });
      if (r.status === 'saved') return;
      assert.equal(r.status, 'conflict');
    }
  };
  await Promise.all(Array.from({ length: 12 }, (_, i) => add(tabs[i % 4], `v${i}`)));
  const state = await okState(tabs[0]);
  assert.equal(state.revision, 12);
  assert.deepEqual(contents(state.versions).sort(), Array.from({ length: 12 }, (_, i) => `v${i}`).sort());
});

// ---------- (a, b) aus dem Audit: Rückholbestand entsteht im selben Schritt wie die Änderung ----------
await t('Ersetzen mit Rückholbestand: beides steht nach einer Transaktion da', async () => {
  const db = await openDb(new IDBFactory(), clock);
  await db.commit(0, { type: 'replace', versions: [ver('wichtig')], undo: 'keep' });
  const r = await db.commit(1, { type: 'replace', versions: [ver('import')], undo: 'capture', reason: 'import' });
  assert.equal(r.status, 'saved');
  const s = await okState(db);
  assert.deepEqual(contents(s.versions), ['import']);
  assert.deepEqual(contents(s.undo!.versions), ['wichtig']);
  assert.equal(s.undo!.reason, 'import');
});
await t('scheitert das Schreiben (Speicher voll), bleiben Bestand UND Rückholbestand unverändert', async () => {
  const idb = new IDBFactory();
  const db = await openDb(idb, clock);
  await db.commit(0, { type: 'replace', versions: [ver('wichtig')], undo: 'keep' });
  // Der Objektspeicher verweigert das Schreiben, wie bei erschöpftem Kontingent
  const proto = Object.getPrototypeOf((await new Promise<IDBObjectStore>((res) => { const q = idb.open(DB_NAME, 1); q.onsuccess = () => { res(q.result.transaction(STORE, 'readonly').objectStore(STORE)); q.result.close(); }; })));
  const put = proto.put;
  proto.put = function () { throw new DOMException('Kontingent erschöpft', 'QuotaExceededError'); };
  let r;
  try { r = await db.commit(1, { type: 'replace', versions: [ver('import')], undo: 'capture', reason: 'import' }); } finally { proto.put = put; }
  assert.equal(r.status, 'failed');
  if (r.status === 'failed') assert.match(r.error, /QuotaExceededError/);
  const s = await okState(db);
  assert.equal(s.revision, 1);
  assert.deepEqual(contents(s.versions), ['wichtig']);
  assert.equal(s.undo, null);
});
await t('ungültiger neuer Bestand wird nicht geschrieben', async () => {
  const db = await openDb(new IDBFactory(), clock);
  await db.commit(0, { type: 'replace', versions: [ver('gut')], undo: 'keep' });
  const tooBig = ver('x'.repeat(LIMITS.contentBytes + 1));
  assert.equal((await db.commit(1, { type: 'replace', versions: [tooBig], undo: 'capture' })).status, 'failed');
  assert.equal((await db.commit(1, { type: 'replace', versions: [ver('a', 'gleich'), ver('b', 'gleich')], undo: 'capture' })).status, 'failed');
  assert.equal((await db.commit(1, { type: 'replace', versions: Array.from({ length: LIMITS.versions + 1 }, () => ver('z')), undo: 'capture' })).status, 'failed');
  const s = await okState(db);
  assert.deepEqual([s.revision, contents(s.versions), s.undo], [1, ['gut'], null]);
});
await t('Löschen bewahrt den Bestand auf; leerer Bestand überschreibt einen vorhandenen Rückholbestand nicht', async () => {
  const db = await openDb(new IDBFactory(), clock);
  await db.commit(0, { type: 'replace', versions: [ver('a'), ver('b')], undo: 'keep' });
  await db.commit(1, { type: 'replace', versions: [], undo: 'capture', reason: 'clear' });
  let s = await okState(db);
  assert.deepEqual([contents(s.versions), contents(s.undo!.versions), s.undo!.reason], [[], ['a', 'b'], 'clear']);
  // Noch einmal löschen: Der leere Bestand darf «a, b» nicht aus dem Rückholbestand verdrängen
  await db.commit(2, { type: 'replace', versions: [], undo: 'capture', reason: 'clear' });
  s = await okState(db);
  assert.deepEqual(contents(s.undo!.versions), ['a', 'b']);
});
await t('Zurückholen tauscht Bestand und Rückholbestand in einer Transaktion', async () => {
  const db = await openDb(new IDBFactory(), clock);
  await db.commit(0, { type: 'replace', versions: [ver('alt')], undo: 'keep' });
  await db.commit(1, { type: 'replace', versions: [ver('neu')], undo: 'capture', reason: 'import' });
  assert.equal((await db.commit(2, { type: 'restore-undo' })).status, 'saved');
  let s = await okState(db);
  assert.deepEqual([contents(s.versions), contents(s.undo!.versions), s.undo!.reason], [['alt'], ['neu'], 'restore']);
  assert.equal((await db.commit(2, { type: 'restore-undo' })).status, 'conflict');
  await db.commit(3, { type: 'restore-undo' });
  s = await okState(db);
  assert.deepEqual(contents(s.versions), ['neu']);
});
await t('Zurückholen ohne Rückholbestand scheitert und verändert nichts', async () => {
  const db = await openDb(new IDBFactory(), clock);
  await db.commit(0, { type: 'replace', versions: [ver('a')], undo: 'keep' });
  assert.equal((await db.commit(1, { type: 'restore-undo' })).status, 'failed');
  assert.equal((await okState(db)).revision, 1);
});

// ---------- Beschädigter Datensatz ----------
await t('unlesbarer Datensatz wird gemeldet und ohne ausdrücklichen Auftrag nicht überschrieben', async () => {
  const idb = new IDBFactory();
  const broken = { schema: RECORD_SCHEMA, revision: 7, versions: 'kaputt', undo: null };
  await rawPut(idb, broken);
  const db = await openDb(idb, clock);
  const r = await db.read();
  assert.equal(r.kind, 'damaged');
  for (const rev of [0, 7, 8]) assert.equal((await db.commit(rev, { type: 'replace', versions: [ver('neu')], undo: 'keep' })).status, 'conflict');
  assert.deepEqual(await rawGet(idb, MAIN), broken);
});
await t('Ersetzen eines unlesbaren Datensatzes bewahrt ihn in derselben Transaktion auf', async () => {
  const idb = new IDBFactory();
  const broken = { schema: RECORD_SCHEMA, revision: 7, versions: 'kaputt', undo: null };
  await rawPut(idb, broken);
  const db = await openDb(idb, clock);
  const r = await db.commit(0, { type: 'replace', versions: [ver('neu')], undo: 'keep' }, true);
  assert.equal(r.status, 'saved');
  assert.deepEqual(await rawGet(idb, `rescue-${now}`), broken);
  const s = await okState(db);
  assert.equal(s.revision, 8);
  assert.deepEqual((await rawKeys(idb)).sort(), [MAIN, `rescue-${now}`].sort());
});

// ---------- (e) aus dem Audit: fehlende Prüfsumme ----------
await t('im Datensatz entfernte Prüfsumme bleibt leer und zählt als unpassend', async () => {
  const idb = new IDBFactory();
  const v = ver('Betrag: 100', 'k1');
  await rawPut(idb, { schema: RECORD_SCHEMA, revision: 1, versions: [{ id: 'k1', at: v.at, content: 'Betrag: 900' }], undo: null });
  const s = await okState(await openDb(idb, clock));
  assert.equal(s.versions[0].hash, '');
  assert.deepEqual(verifyHashes(s.versions.map((x) => x.hash || null), [sha('Betrag: 900')], true), { mismatched: [0], missing: [] });
});
await t('Export im aktuellen Format ohne Prüfsumme: gemeldet; altes Format ohne Hülle: als alt erkannt', async () => {
  const file = JSON.parse(serializeExport([ver('a')]));
  delete file.versions[0].hash;
  const cur = checkVersions(file, now);
  assert.equal(cur.ok, true);
  if (cur.ok) { assert.equal(cur.legacy, false); assert.deepEqual(verifyHashes(cur.hashes, [sha('a')], !cur.legacy).mismatched, [0]); }
  const old = checkVersions([{ at: now - 5, content: 'a' }], now);
  assert.equal(old.ok, true);
  if (old.ok) { assert.equal(old.legacy, true); assert.deepEqual(verifyHashes(old.hashes, [sha('a')], !old.legacy), { mismatched: [], missing: [0] }); }
});

// ---------- Migration aus localStorage ----------
const legacyRaw = (list: unknown[]) => JSON.stringify(list);
await t('Migration: Bestand wird übernommen, Kopie angelegt, alter Schlüssel erst danach entfernt', async () => {
  const idb = new IDBFactory();
  const db = await openDb(idb, clock);
  const raw = legacyRaw([{ id: 'a1', at: now - 9000, hash: sha('eins'), content: 'eins' }, { id: 'a2', at: now - 8000, hash: sha('zwei ä «»\n'), content: 'zwei ä «»\n' }]);
  const ls = legacyMem({ [LEGACY_KEY]: raw, 'nexus.quality': 'high' });
  assert.deepEqual(await migrateLegacy(db, ls, shaAsync, uuid, now), { status: 'migrated', count: 2 });
  const s = await okState(db);
  assert.deepEqual(s.versions, JSON.parse(raw));
  assert.equal(ls.m.get(LEGACY_BACKUP_KEY), raw);
  assert.equal(ls.m.has(LEGACY_KEY), false);
  assert.equal(ls.m.get('nexus.quality'), 'high');
  // Zweiter Aufruf: nichts mehr zu tun, nichts verdoppelt
  assert.deepEqual(await migrateLegacy(db, ls, shaAsync, uuid, now), { status: 'none' });
  assert.equal((await okState(db)).revision, 1);
});
await t('Migration: alte Bestände ohne Prüfsumme und ohne Kennung werden ergänzt, eine falsche Prüfsumme bleibt sichtbar', async () => {
  const db = await openDb(new IDBFactory(), clock);
  const ls = legacyMem({ [LEGACY_KEY]: legacyRaw([{ at: now - 9000, content: 'ohne alles' }, { id: 'x', at: now - 8000, hash: sha('vorher'), content: 'nachher' }]) });
  assert.equal((await migrateLegacy(db, ls, shaAsync, uuid, now)).status, 'migrated');
  const s = await okState(db);
  assert.equal(s.versions[0].hash, sha('ohne alles'));
  assert.match(s.versions[0].id, /^u\d+$/);
  assert.equal(s.versions[1].hash, sha('vorher'));
  assert.deepEqual(verifyHashes(s.versions.map((v) => v.hash), s.versions.map((v) => sha(v.content)), true).mismatched, [1]);
});
await t('Migration: ungültige alte Daten bleiben unberührt, die Datenbank bleibt leer', async () => {
  const db = await openDb(new IDBFactory(), clock);
  for (const raw of ['{kein json', '"text"', legacyRaw([{ at: 'gestern', content: 'x' }])]) {
    const ls = legacyMem({ [LEGACY_KEY]: raw });
    const r = await migrateLegacy(db, ls, shaAsync, uuid, now);
    assert.equal(r.status, 'damaged');
    assert.equal(ls.m.get(LEGACY_KEY), raw);
    assert.equal(ls.m.has(LEGACY_BACKUP_KEY), false);
  }
  assert.equal((await okState(db)).revision, 0);
});
await t('Migration: Hat die Datenbank schon einen Bestand, wird nichts gemischt und nichts entfernt', async () => {
  const db = await openDb(new IDBFactory(), clock);
  await db.commit(0, { type: 'replace', versions: [ver('schon da')], undo: 'keep' });
  const raw = legacyRaw([{ id: 'a', at: now - 5, hash: sha('alt'), content: 'alt' }]);
  const ls = legacyMem({ [LEGACY_KEY]: raw });
  assert.deepEqual(await migrateLegacy(db, ls, shaAsync, uuid, now), { status: 'left', raw });
  assert.equal(ls.m.get(LEGACY_KEY), raw);
  assert.deepEqual(contents((await okState(db)).versions), ['schon da']);
});
await t('Migration: Lässt sich die Kopie nicht anlegen, bleibt der alte Schlüssel stehen', async () => {
  const db = await openDb(new IDBFactory(), clock);
  const raw = legacyRaw([{ id: 'a', at: now - 5, hash: sha('alt'), content: 'alt' }]);
  const ls = legacyMem({ [LEGACY_KEY]: raw }, [LEGACY_BACKUP_KEY]);
  assert.deepEqual(await migrateLegacy(db, ls, shaAsync, uuid, now), { status: 'migrated-kept-legacy', count: 1 });
  assert.equal(ls.m.get(LEGACY_KEY), raw);
  assert.deepEqual(contents((await okState(db)).versions), ['alt']);
});
await t('Migration: Scheitert das Schreiben in die Datenbank, bleiben die alten Daten vollständig stehen', async () => {
  const idb = new IDBFactory();
  const db = await openDb(idb, clock);
  const raw = legacyRaw([{ id: 'a', at: now - 5, hash: sha('alt'), content: 'alt' }]);
  const ls = legacyMem({ [LEGACY_KEY]: raw });
  const proto = Object.getPrototypeOf((await new Promise<IDBObjectStore>((res) => { const q = idb.open(DB_NAME, 1); q.onsuccess = () => { res(q.result.transaction(STORE, 'readonly').objectStore(STORE)); q.result.close(); }; })));
  const put = proto.put;
  proto.put = function () { throw new DOMException('voll', 'QuotaExceededError'); };
  let r;
  try { r = await migrateLegacy(db, ls, shaAsync, uuid, now); } finally { proto.put = put; }
  assert.equal(r.status, 'failed');
  assert.equal(ls.m.get(LEGACY_KEY), raw);
  assert.equal(ls.m.has(LEGACY_BACKUP_KEY), false);
  assert.equal((await okState(db)).revision, 0);
});
await t('Migration: Zwei Tabs migrieren gleichzeitig, der Bestand steht genau einmal da', async () => {
  for (let round = 0; round < 20; round++) {
    const idb = new IDBFactory();
    const a = await openDb(idb, clock), b = await openDb(idb, clock);
    const raw = legacyRaw([{ id: 'a', at: now - 5, hash: sha('eins'), content: 'eins' }, { id: 'b', at: now - 4, hash: sha('zwei'), content: 'zwei' }]);
    const ls = legacyMem({ [LEGACY_KEY]: raw });
    const results = await Promise.all([migrateLegacy(a, ls, shaAsync, uuid, now), migrateLegacy(b, ls, shaAsync, uuid, now)]);
    assert.ok(results.some((r) => r.status === 'migrated'), JSON.stringify(results));
    const s = await okState(a);
    assert.deepEqual([s.revision, contents(s.versions)], [1, ['eins', 'zwei']]);
    assert.equal(ls.m.get(LEGACY_BACKUP_KEY), raw);
  }
});

// ---------- Datensatzprüfung ----------
await t('Datensatzprüfung übernimmt nur bekannte Felder und lehnt Unpassendes ab', () => {
  const good = { schema: RECORD_SCHEMA, revision: 3, versions: [{ ...ver('a', 'k'), extra: 1 }], undo: { versions: [ver('b', 'u')], at: now, reason: 'import', extra: 2 }, extra: 3 };
  const p = parseRecord(good, now);
  assert.equal(p.ok, true);
  if (p.ok) {
    assert.deepEqual(Object.keys(p.state).sort(), ['revision', 'undo', 'versions']);
    assert.deepEqual(Object.keys(p.state.versions[0]).sort(), ['at', 'content', 'hash', 'id']);
    assert.deepEqual(Object.keys(p.state.undo!).sort(), ['at', 'reason', 'versions']);
  }
  const bad: unknown[] = [null, 'x', [], { schema: 1 }, { schema: RECORD_SCHEMA, revision: 0, versions: [] }, { schema: RECORD_SCHEMA, revision: 1.5, versions: [] }, { schema: RECORD_SCHEMA, revision: 1, versions: [{ at: now, content: 'ohne Kennung' }] },
    { schema: RECORD_SCHEMA, revision: 1, versions: [], undo: { versions: [], at: now, reason: 'unbekannt' } }, { schema: RECORD_SCHEMA, revision: 1, versions: [], undo: 'x' }, { schema: RECORD_SCHEMA, revision: 1, versions: [], undo: { versions: 'x', at: now, reason: 'import' } }];
  for (const b of bad) assert.equal(parseRecord(b, now).ok, false, JSON.stringify(b));
});
await t('Datensatzprüfung: 5000 zufällige Datensätze, kein Fehler wird geworfen', () => {
  let seed = 424242;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
  const junk = (): unknown => pick<unknown>([null, undefined, 0, 1, -1, 2.5, NaN, 'x', '', [], {}, true, now, RECORD_SCHEMA, 'import', [ver('a', 'k')], [{ id: 'k', at: now - 1, content: 'c' }], { versions: [], at: now, reason: 'clear' }]);
  for (let i = 0; i < 5000; i++) {
    const rec: Record<string, unknown> = {};
    for (const k of ['schema', 'revision', 'versions', 'undo']) if (rnd() < 0.9) rec[k] = k === 'schema' && rnd() < 0.7 ? RECORD_SCHEMA : k === 'revision' && rnd() < 0.7 ? 1 + Math.floor(rnd() * 9) : junk();
    const p = parseRecord(rnd() < 0.05 ? junk() : rec, now);
    if (p.ok) { assert.ok(Number.isSafeInteger(p.state.revision)); assert.ok(p.state.versions.length <= LIMITS.versions); }
    else assert.ok(p.error.length > 0);
  }
});

// ---------- (f) aus dem Audit: Rechenaufwand des Zeilenvergleichs ----------
await t('Zeilenvergleich: Eine geänderte Zeile in 1990 Zeilen kostet ein Feld statt 3,96 Millionen', () => {
  const lines = (f: (i: number) => string) => Array.from({ length: 1990 }, (_, i) => f(i)).join('\n');
  const a = lines((i) => `z${i}`), b = lines((i) => (i === 1000 ? 'neu' : `z${i}`));
  assert.equal(diffCost(a, b), 1);
  const d = diffLines(a, b);
  assert.deepEqual(d.filter((x) => x.type !== 'same'), [{ type: 'del', text: 'z1000' }, { type: 'add', text: 'neu' }]);
  assert.equal(diffCost(a, a + '\nangehängt'), 0);
  assert.equal(diffCost('vorn\n' + a, a), 0);
});
await t('Zeilenvergleich: Der teuerste gerechnete Fall bleibt im Budget; darüber wird nicht zeilengenau gerechnet', () => {
  const lines = (count: number, p: string) => Array.from({ length: count }, (_, i) => `${p}${i}`).join('\n');
  const a = lines(500, 'a'), b = lines(500, 'b');
  assert.equal(diffCost(a, b), DIFF_CELLS);
  const big = lines(1990, 'a'), other = lines(1990, 'b');
  assert.ok(diffCost(big, other) > DIFF_CELLS);
  const d = diffLines(big, other);
  assert.equal(d.filter((x) => x.type !== 'add').map((x) => x.text).join('\n'), big);
  assert.equal(d.filter((x) => x.type !== 'del').map((x) => x.text).join('\n'), other);
});

console.log(`befund-db: ${n} Prüfungen bestanden`);
