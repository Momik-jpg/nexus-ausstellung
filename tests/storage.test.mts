// Gespeicherte Zahlen (Rekord im Arcade-Raum): veränderte Einträge dürfen nicht als NaN weiterleben.
import assert from 'node:assert/strict';
import { parseStoredNumber } from '../src/core/storage.ts';

let n = 0;
const check = (name: string, fn: () => void) => { fn(); n++; console.log(`  ok  ${name}`); };

check('gültige Zahl wird übernommen', () => {
  assert.equal(parseStoredNumber('1200', 0, 0, 1e9), 1200);
  assert.equal(parseStoredNumber('0', 5, 0, 1e9), 0);
});
check('fehlender oder leerer Eintrag ergibt den Ersatzwert', () => {
  assert.equal(parseStoredNumber(null, 0, 0, 1e9), 0);
  assert.equal(parseStoredNumber('', 7, 0, 1e9), 7);
  assert.equal(parseStoredNumber('   ', 7, 0, 1e9), 7);
});
check('veränderter Eintrag: kein NaN, kein Unendlich, kein Wert ausserhalb des Bereichs', () => {
  for (const raw of ['abc', 'NaN', 'Infinity', '-Infinity', '-5', '1e99', '{"a":1}', '12abc', 'null', 'undefined']) {
    const v = parseStoredNumber(raw, 0, 0, 1e9);
    assert.equal(v, 0, raw);
  }
  // Der Fehler vor der Korrektur: Number('abc') ist NaN, und kein Spielstand ist grösser als NaN
  assert.equal(100 > Number('abc' || 0), false);
});

console.log(`storage: ${n} Prüfungen bestanden`);
