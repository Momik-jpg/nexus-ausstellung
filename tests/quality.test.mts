// Prüft die Qualitätssteuerung ohne Browser. Ausführen: npm test
import assert from 'node:assert/strict';
import { AdaptiveQuality } from '../src/core/quality.ts';

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };
/** Simuliert Sekunden mit konstanter Bildrate */
const run = (q: AdaptiveQuality, fps: number, seconds: number) => { for (let i = 0; i < fps * seconds; i++) q.tick(1 / fps); };

t('manuelles Ultra senkt bei Überlast nur die Auflösung, nie die Stufe', () => {
  const q = new AdaptiveQuality('high', 'ultra');
  const tiers: string[] = [];
  q.onTier = (x) => tiers.push(x);
  run(q, 15, 12);
  assert.equal(q.tier, 'ultra');
  assert.deepEqual(tiers, []);
  assert.equal(q.resScale, 0.6);
});
t('manuelles Ultra hebt die Auflösung bei Reserve wieder an', () => {
  const q = new AdaptiveQuality('high', 'ultra');
  run(q, 15, 12);
  run(q, 60, 30);
  assert.equal(q.resScale, 1);
  assert.equal(q.tier, 'ultra');
});
t('Auto senkt bei starker Überlast weiterhin die Stufe', () => {
  const q = new AdaptiveQuality('ultra', 'auto');
  run(q, 15, 4);
  assert.notEqual(q.tier, 'ultra');
});
console.log(`${n} Prüfungen bestanden`);
