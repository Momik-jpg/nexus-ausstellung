// Prüft die Datengrenzen des Versionstresors. Ausführen: npm test
import assert from 'node:assert/strict';
import { checkVersions, LIMITS, serializeExport, utf8Bytes } from '../src/exhibits/befund-store.ts';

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
console.log(`${n} Prüfungen bestanden`);
