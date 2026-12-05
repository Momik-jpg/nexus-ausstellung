// Prüft die Datengrenzen des Versionstresors. Ausführen: npm test
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkVersions, commitRaw, diffLines, diffSummary, fitsExport, HASH_RE, LIMITS, rescueRaw, RESCUE_SLOTS, serializeExport, serializeStore, utf8Bytes, verifyHashes } from '../src/exhibits/befund-store.ts';

const now = Date.UTC(2026, 11, 1);
const v = (content: string, at = now - 1000) => ({ id: 'x', at, hash: 'h', content });
let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };

t('gültiger Export wird wieder angenommen', () => {
  const r = checkVersions(JSON.parse(serializeExport([v('Hallo'), v('Wörter mit "Anführungszeichen"\nund Zeilenumbruch')])), now);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.versions[1].content, 'Wörter mit "Anführungszeichen"\nund Zeilenumbruch');
});
t('altes Format (Array) wird migriert', () => {
  assert.equal(checkVersions([{ at: now - 5, content: 'a' }], now).ok, true);
});
t('fremde App wird abgelehnt', () => {
  assert.equal(checkVersions({ app: 'andere', schemaVersion: 1, versions: [] }, now).ok, false);
});
t('unbekannte Formatversion wird abgelehnt', () => {
  assert.equal(checkVersions({ app: 'nexus-befund', schemaVersion: 2, versions: [] }, now).ok, false);
});
t('zu viele Versionen werden abgelehnt statt still gekürzt', () => {
  assert.equal(checkVersions(Array.from({ length: LIMITS.versions + 1 }, () => ({ at: now - 5, content: 'a' })), now).ok, false);
});
t('zu grosse Version wird abgelehnt', () => {
  assert.equal(checkVersions([{ at: now - 5, content: 'ä'.repeat(LIMITS.contentBytes / 2 + 1) }], now).ok, false);
});
t('ungültige Zeitpunkte werden abgelehnt', () => {
  for (const at of [NaN, Infinity, -1, 0, now + 3 * 86_400_000, '2026-01-01']) assert.equal(checkVersions([{ at, content: 'a' }], now).ok, false, String(at));
});
t('Nicht-Texte und Null werden abgelehnt', () => {
  assert.equal(checkVersions([{ at: now - 5, content: 5 }], now).ok, false);
  assert.equal(checkVersions([null], now).ok, false);
  assert.equal(checkVersions(null, now).ok, false);
  assert.equal(checkVersions('text', now).ok, false);
});
t('__proto__ im Import verändert keine Prototypen', () => {
  const evil = JSON.parse('{"app":"nexus-befund","schemaVersion":1,"versions":[{"at":' + (now - 5) + ',"content":"a","__proto__":{"polluted":true}}]}');
  const r = checkVersions(evil, now);
  assert.equal(r.ok, true);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  if (r.ok) assert.deepEqual(Object.keys(r.versions[0]).sort(), ['at', 'content']);
});
t('maximaler Bestand mit Umlauten und Sonderzeichen passt in das Importlimit oder wird beim Sichern erkannt', () => {
  // Schlimmster Fall pro Version: Anführungszeichen verdoppeln sich beim Escaping
  const worst = '"'.repeat(LIMITS.contentBytes);
  const full = Array.from({ length: LIMITS.versions }, () => v(worst));
  const size = utf8Bytes(serializeExport(full));
  // Die App verweigert das Sichern, wenn size > fileBytes. Hier nur festhalten, dass die Prüfung nötig ist.
  assert.ok(size > LIMITS.fileBytes, `Grenzfall ${size} Bytes sollte über dem Limit liegen`);
  const ok = Array.from({ length: LIMITS.versions }, () => v('äöü «x» \n'.repeat(250)));
  const s2 = serializeExport(ok);
  assert.ok(utf8Bytes(s2) <= LIMITS.fileBytes);
  const r = checkVersions(JSON.parse(s2), now);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.versions[15].content, ok[15].content);
});
t('erlaubter Import im alten Format, dessen Export zu gross würde, wird vor der Übernahme erkannt', () => {
  // Grenzfall aus der externen Prüfung: 16 × 32'740 Anführungszeichen, Eingabe knapp unter 1 MiB
  const legacy = JSON.stringify(Array.from({ length: 16 }, () => ({ at: now - 5, content: '"'.repeat(32_740) })));
  const inBytes = utf8Bytes(legacy);
  assert.ok(inBytes <= LIMITS.fileBytes, `Eingabe ${inBytes} Bytes muss erlaubt sein`);
  const r = checkVersions(JSON.parse(legacy), now);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const next = r.versions.map((x) => ({ id: 'x', at: x.at, content: x.content, hash: 'f'.repeat(64) }));
  assert.ok(utf8Bytes(serializeExport(next)) > LIMITS.fileBytes);
  assert.equal(fitsExport(next), false);
  // Ein normaler voller Bestand bleibt erlaubt
  assert.equal(fitsExport(next.map((x) => ({ ...x, content: 'kurz' }))), true);
});
const mem = (init: Record<string, string> = {}, failWrites = false) => {
  const m = new Map(Object.entries(init));
  return { m, read: (k: string) => m.get(k) ?? null, write: (k: string, v: string) => { if (failWrites) return false; m.set(k, v); return true; } };
};
t('Rettung schreibt in einen freien Platz und meldet ihn', () => {
  const s = mem();
  assert.deepEqual(rescueRaw('kaputt', 'r', s.read, s.write), { status: 'saved', key: 'r' });
  assert.equal(s.m.get('r'), 'kaputt');
});
t('vorhandene ältere Rettung wird nicht überschrieben', () => {
  const s = mem({ r: 'alt' });
  assert.deepEqual(rescueRaw('neu', 'r', s.read, s.write), { status: 'saved', key: 'r.1' });
  assert.equal(s.m.get('r'), 'alt');
  assert.equal(s.m.get('r.1'), 'neu');
});
t('identische Rettung wird erkannt statt doppelt gespeichert', () => {
  const s = mem({ r: 'alt', 'r.1': 'neu' });
  assert.deepEqual(rescueRaw('neu', 'r', s.read, s.write), { status: 'already', key: 'r.1' });
});
t('fehlgeschlagenes Schreiben oder volle Plätze melden einen Fehler', () => {
  assert.deepEqual(rescueRaw('x', 'r', mem({}, true).read, mem({}, true).write), { status: 'failed' });
  const full: Record<string, string> = {};
  for (let i = 0; i < RESCUE_SLOTS; i++) full[i ? `r.${i}` : 'r'] = `alt${i}`;
  const s = mem(full);
  assert.deepEqual(rescueRaw('x', 'r', s.read, s.write), { status: 'failed' });
});
t('Zeilenvergleich zeigt genau die geänderten Zeilen', () => {
  const d = diffLines('eins\nzwei\ndrei', 'eins\nzwei geändert\ndrei\nvier');
  assert.deepEqual(d, [
    { type: 'same', text: 'eins' }, { type: 'del', text: 'zwei' }, { type: 'add', text: 'zwei geändert' },
    { type: 'same', text: 'drei' }, { type: 'add', text: 'vier' }
  ]);
  assert.deepEqual(diffSummary(d), { added: 2, removed: 1 });
});
t('Zeilenvergleich: gleiche und leere Texte, Rekonstruktion beider Seiten', () => {
  assert.deepEqual(diffSummary(diffLines('a\nb', 'a\nb')), { added: 0, removed: 0 });
  assert.deepEqual(diffLines('', ''), []);
  assert.deepEqual(diffLines('', 'neu'), [{ type: 'add', text: 'neu' }]);
  const before = 'a\nb\nc\nd\ne\nb', after = 'b\nc\nx\ne\ne\na';
  const d = diffLines(before, after);
  // Aus dem Vergleich lassen sich beide Texte verlustfrei zurückgewinnen
  assert.equal(d.filter((x) => x.type !== 'add').map((x) => x.text).join('\n'), before);
  assert.equal(d.filter((x) => x.type !== 'del').map((x) => x.text).join('\n'), after);
});
t('Zeilenvergleich blockiert bei sehr grossen Texten nicht', () => {
  const big = Array.from({ length: 2500 }, (_, i) => `z${i}`).join('\n');
  const d = diffLines(big, big + '\nneu');
  assert.equal(d.filter((x) => x.type !== 'del').map((x) => x.text).join('\n'), big + '\nneu');
});

// ---------- Prüfsummen: Eine veränderte Datei muss auffallen (bis 5. Dezember 2026 wurden Prüfsummen nie verglichen) ----------
const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const real = (content: string, at = now - 1000, id = 'a1') => ({ id, at, hash: sha(content), content });
t('unveränderter Export: alle Prüfsummen passen', () => {
  const r = checkVersions(JSON.parse(serializeExport([real('eins'), real('zwei', now - 500, 'a2')])), now);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(verifyHashes(r.hashes, r.versions.map((x) => sha(x.content))), { mismatched: [], missing: [] });
});
t('Inhalt nach dem Export verändert: Die betroffene Version wird gemeldet', () => {
  const file = JSON.parse(serializeExport([real('Betrag: 100'), real('unverändert', now - 500, 'a2')]));
  file.versions[0].content = 'Betrag: 900';
  const r = checkVersions(file, now);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(verifyHashes(r.hashes, r.versions.map((x) => sha(x.content))), { mismatched: [0], missing: [] });
});
t('Prüfsumme verändert oder verstümmelt: gilt als nicht passend, nicht als fehlend', () => {
  const actual = [sha('a'), sha('b'), sha('c')];
  assert.deepEqual(verifyHashes([sha('x'), 'kein-hash', actual[2].slice(0, 63)], actual), { mismatched: [0, 1, 2], missing: [] });
});
t('fehlende Prüfsumme (altes Format) ist kein Befund; Grossschreibung zählt nicht als Abweichung', () => {
  const actual = [sha('a'), sha('b'), sha('c')];
  assert.deepEqual(verifyHashes([null, '', actual[2].toUpperCase()], actual), { mismatched: [], missing: [0, 1] });
  const r = checkVersions([{ at: now - 5, content: 'alt' }, { at: now - 4, content: 'b', hash: 42 }], now);
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.hashes, [null, null]);
});
t('Kennungen: nur brauchbare und keine doppelten werden übernommen', () => {
  const r = checkVersions([{ at: now - 5, content: 'a', id: 'k1' }, { at: now - 4, content: 'b', id: 'k1' }, { at: now - 3, content: 'c', id: '<img>' }, { at: now - 2, content: 'd', id: 7 }], now);
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.ids, ['k1', null, null, null]);
});
t('Speicherformat enthält nur bekannte Felder und wird wieder angenommen', () => {
  const raw = serializeStore([{ ...real('x'), tampered: true }]);
  assert.deepEqual(Object.keys(JSON.parse(raw)[0]), ['id', 'at', 'hash', 'content']);
  const r = checkVersions(JSON.parse(raw), now);
  assert.equal(r.ok, true);
  if (r.ok) { assert.equal(r.ids[0], 'a1'); assert.match(r.hashes[0]!, HASH_RE); }
});

// ---------- Zwei Tabs: Der spätere Schreiber darf den früheren nicht still überschreiben ----------
t('Schreiben gelingt, wenn der Speicher unverändert ist, und wird zurückgelesen', () => {
  const s = mem({ k: 'alt' });
  assert.equal(commitRaw('k', 'alt', 'neu', s.read, s.write), 'saved');
  assert.equal(s.m.get('k'), 'neu');
  const empty = mem();
  assert.equal(commitRaw('k', null, 'erste', empty.read, empty.write), 'saved');
});
t('zwei Tabs mit demselben Ausgangsstand: Der zweite bekommt einen Konflikt, der erste Stand bleibt', () => {
  const s = mem({ k: '[]' });
  const tabA = '[]', tabB = '[]';
  assert.equal(commitRaw('k', tabA, '["A"]', s.read, s.write), 'saved');
  assert.equal(commitRaw('k', tabB, '["B"]', s.read, s.write), 'conflict');
  assert.equal(s.m.get('k'), '["A"]');
});
t('anderer Tab hat gelöscht oder neu angelegt: ebenfalls Konflikt', () => {
  const gone = mem();
  assert.equal(commitRaw('k', '["alt"]', '["neu"]', gone.read, gone.write), 'conflict');
  const created = mem({ k: '["fremd"]' });
  assert.equal(commitRaw('k', null, '["neu"]', created.read, created.write), 'conflict');
  assert.equal(created.m.get('k'), '["fremd"]');
});
t('Speicher voll oder gesperrt: gescheitert, nichts verändert', () => {
  const s = mem({ k: 'alt' }, true);
  assert.equal(commitRaw('k', 'alt', 'neu', s.read, s.write), 'failed');
  assert.equal(s.m.get('k'), 'alt');
  // Schreiben meldet Erfolg, aber der Wert steht nicht da (z. B. abgeschnitten)
  const lying = { read: () => 'alt' as string | null, write: () => true };
  assert.equal(commitRaw('k', 'alt', 'neu', lying.read, lying.write), 'failed');
});

// ---------- Fuzzing: Beliebige Eingaben dürfen nie einen Fehler werfen oder die Grenzen umgehen ----------
t('Fuzzing: 20 000 zufällige Eingaben, kein Fehler, Grenzen eingehalten', () => {
  let seed = 0x9e3779b9;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
  const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
  const str = () => pick(['', 'a', 'ä«»\n', '\u0000\u0001', '\ud800', '__proto__', '<script>alert(1)</script>', 'x'.repeat(Math.floor(rnd() * 40)), 'y'.repeat(LIMITS.contentBytes + 1), 'f'.repeat(64)]);
  const scalar = (): unknown => pick<unknown>(['h'.repeat(5000), null, undefined, true, false, 0, -1, 1.5, NaN, Infinity, -Infinity, 1e308, now, now - 1, now + 86_400_001, Date.UTC(1999, 0, 1), str(), [], {}]);
  const version = (): unknown => {
    if (rnd() < 0.15) return scalar();
    const o: Record<string, unknown> = {};
    if (rnd() < 0.9) o.at = rnd() < 0.7 ? now - Math.floor(rnd() * 1e6) : scalar();
    if (rnd() < 0.9) o.content = rnd() < 0.7 ? str() : scalar();
    if (rnd() < 0.5) o.hash = scalar();
    if (rnd() < 0.5) o.id = scalar();
    if (rnd() < 0.2) o[str()] = scalar();
    return o;
  };
  const listOf = () => Array.from({ length: Math.floor(rnd() * (LIMITS.versions + 3)) }, version);
  const doc = (): unknown => {
    const k = rnd();
    if (k < 0.1) return scalar();
    if (k < 0.5) return listOf();
    return { app: pick<unknown>(['nexus-befund', 'nexus-befund', 'x', 1, null]), schemaVersion: pick<unknown>([1, 1, 2, '1', null]), versions: rnd() < 0.85 ? listOf() : scalar(), [str()]: scalar() };
  };
  let accepted = 0;
  for (let i = 0; i < 20000; i++) {
    const input = doc();
    // Auch der Weg über JSON, wie beim echten Import
    const viaJson = rnd() < 0.5 ? JSON.parse(JSON.stringify(input ?? null)) : input;
    const r = checkVersions(viaJson, now);
    if (!r.ok) { assert.equal(typeof r.error, 'string'); assert.ok(r.error.length > 0); continue; }
    accepted++;
    assert.ok(r.versions.length <= LIMITS.versions);
    assert.equal(r.hashes.length, r.versions.length);
    assert.equal(r.ids.length, r.versions.length);
    for (const x of r.versions) {
      assert.deepEqual(Object.keys(x).sort(), ['at', 'content']);
      assert.ok(Number.isFinite(x.at) && x.at <= now + 86_400_000);
      assert.equal(typeof x.content, 'string');
      assert.ok(utf8Bytes(x.content) <= LIMITS.contentBytes);
    }
    for (const h of r.hashes) assert.ok(h === null || (typeof h === 'string' && h.length <= 128));
    const known = r.ids.filter((x) => x !== null);
    assert.equal(new Set(known).size, known.length);
    // Angenommenes übersteht Speichern und erneutes Lesen unverändert
    const stored = r.versions.map((x, k) => ({ id: r.ids[k] ?? `n${k}`, at: x.at, hash: sha(x.content), content: x.content }));
    const again = checkVersions(JSON.parse(serializeStore(stored)), now);
    assert.equal(again.ok, true);
    if (again.ok) assert.deepEqual(again.versions, r.versions);
  }
  assert.ok(accepted > 500, `nur ${accepted} angenommene Eingaben: Der Generator trifft den gültigen Bereich zu selten`);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});
t('Fuzzing: Zeilenvergleich ergibt aus dem alten immer den neuen Text', () => {
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const text = () => Array.from({ length: Math.floor(rnd() * 12) }, () => ['a', 'b', '', 'ä ö', 'x\r'][Math.floor(rnd() * 5)]).join('\n');
  for (let i = 0; i < 3000; i++) {
    const a = text(), b = text();
    const d = diffLines(a, b);
    assert.equal(d.filter((x) => x.type !== 'add').map((x) => x.text).join('\n'), a);
    assert.equal(d.filter((x) => x.type !== 'del').map((x) => x.text).join('\n'), b);
  }
});
console.log(`${n} Prüfungen bestanden`);
