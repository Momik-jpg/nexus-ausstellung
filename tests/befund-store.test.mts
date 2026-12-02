// Prüft die Datengrenzen des Versionstresors. Ausführen: npm test
import assert from 'node:assert/strict';
import { checkVersions, diffLines, diffSummary, fitsExport, LIMITS, rescueRaw, RESCUE_SLOTS, serializeExport, utf8Bytes } from '../src/exhibits/befund-store.ts';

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
console.log(`${n} Prüfungen bestanden`);
