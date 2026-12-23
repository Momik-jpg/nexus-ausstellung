// Grafikkarten liefern für `pow` mit negativer Basis keine Zahl, und das Leuchten macht aus einem solchen Bildpunkt eine
// schwarze Bildhälfte. Die Software-Darstellung der Browsertests zeigt den Fehler nicht, darum prüft dieser Test die Quelle:
// Jede Basis muss mit max() oder clamp() nach unten begrenzt sein.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => join('src', f));

test('Shader: pow() nur mit nach unten begrenzter Basis', () => {
  const bad: string[] = [];
  let seen = 0;
  for (const f of files) readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (/^\s*(\/\/|\*)/.test(line)) return;
    for (const m of line.matchAll(/(?<![\w.])pow\(\s*(\w*)/g)) { seen++; if (!/^(max|clamp)$/.test(m[1])) bad.push(`${f}:${i + 1} ${line.trim()}`); }
  });
  assert.ok(seen >= 5, 'Suchmuster findet die bekannten Stellen nicht mehr');
  assert.deepEqual(bad, []);
});
