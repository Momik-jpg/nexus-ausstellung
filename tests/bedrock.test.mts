// Prüft, dass der Modell-Loader Dateiinhalte nur als Daten liest. Ausführen: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKeys } from '../src/exhibits/bedrock.ts';

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };

t('Zahlen-Schlüssel werden gelesen, X und Y der Rotation gespiegelt', () => {
  const issues = new Set<string>();
  const keys = parseKeys({ '0.0': { vector: [10, 20, 30], easing: 'linear' }, '0.5': [1, 2, 3] }, 'rotation', issues)!;
  assert.deepEqual(keys.map((k) => [k.t, ...k.v]), [[0, -10, -20, 30], [0.5, -1, -2, 3]]);
  assert.equal(issues.size, 0);
});
t('Molang-Ausdrücke werden gemeldet und nie ausgewertet', () => {
  const issues = new Set<string>();
  (globalThis as Record<string, unknown>).__ausgefuehrt = false;
  const evil = 'globalThis.__ausgefuehrt = true';
  const keys = parseKeys({ '0.0': { vector: [evil, 0, 0] }, '1.0': [0, 0, 0] }, 'rotation', issues)!;
  assert.equal(keys.length, 1);
  assert.equal(parseKeys(evil, 'rotation', issues), undefined);
  assert.ok(issues.has('Molang-Ausdruck'));
  assert.equal((globalThis as Record<string, unknown>).__ausgefuehrt, false);
});
t('andere Easing-Kurven werden gemeldet', () => {
  const issues = new Set<string>();
  parseKeys({ '0.0': { vector: [0, 0, 0], easing: 'easeInOutSine' } }, 'position', issues);
  assert.equal([...issues].length, 1);
  assert.ok([...issues][0].startsWith('Easing'));
});
t('die ausgelieferte UMR-Animationsdatei enthält nichts, was der Loader überspringt', () => {
  const file = JSON.parse(readFileSync(new URL('../public/models/umr/silverfish_v08.animation.json', import.meta.url), 'utf-8')) as { animations: Record<string, { animation_length?: number; bones?: Record<string, Record<string, unknown>> }> };
  const issues = new Set<string>();
  const names = Object.keys(file.animations).map((k) => k.split('.').pop());
  assert.deepEqual(names.sort(), ['attack', 'idle', 'walk']);
  let tracks = 0;
  for (const a of Object.values(file.animations)) for (const ch of Object.values(a.bones ?? {})) {
    for (const kind of ['rotation', 'position'] as const) { const k = parseKeys(ch[kind], kind, issues); if (k) { tracks++; assert.ok(k.length > 0); } }
    assert.equal(ch.scale, undefined);
  }
  assert.ok(tracks > 0);
  assert.deepEqual([...issues], []);
});
console.log(`${n} Prüfungen bestanden`);
