import assert from 'node:assert/strict';
import { apply, BASE, check, OLD, STEPS, tokens } from '../src/exhibits/ini.ts';

// Alle Schritte nacheinander: Nichts geht verloren, jede Prüfung ist grün
let cur = [...BASE];
for (const s of STEPS) {
  const next = apply(cur, s), c = check(cur, next);
  assert.ok(c.ok, s.name);
  assert.ok(c.added > 0, s.name);
  cur = next;
}
assert.ok(check(BASE, cur).ok);
assert.ok(cur.includes('DifficultyOffset=1.000000'));
assert.equal(cur[cur.indexOf('DifficultyOffset=1.000000') + 1], 'XPMultiplier=3.000000');
assert.equal(check(BASE, apply(BASE, STEPS[0])).changed, 2);

// Die alte Datei als Vorlage wird abgelehnt, weil Schlüssel fehlen
const bad = check(cur, OLD);
assert.equal(bad.ok, false);
assert.ok(bad.missing.includes('ServerSettings.XPMultiplier') && bad.missing.includes('[RareSightings]'));

// Umsortieren und doppelte Schlüssel fallen auf
assert.equal(check(['[A]', 'x=1', 'y=2'], ['[A]', 'y=2', 'x=1']).ok, false);
assert.equal(check(['[A]', 'x=1'], ['[A]', 'x=1', 'x=2']).ok, false);
// Fehlt der verlangte Schlüssel, entsteht keine neue Datei
assert.throws(() => apply(OLD, STEPS[0]), /OverrideOfficialDifficulty/);
assert.deepEqual(tokens(['[A]', 'x = 1', '; Notiz', '']), ['[A]', 'A.x', null, null]);
console.log('ini: ok');
