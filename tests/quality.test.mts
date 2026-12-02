// Prüft die Qualitätssteuerung ohne Browser. Ausführen: npm test
import assert from 'node:assert/strict';
import { AdaptiveQuality, MIN_RES, msaaFor, pixelRatioFor, renderResolutionFor, settingsFor } from '../src/core/quality.ts';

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
  assert.equal(q.resScale, MIN_RES);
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
t('Stufe Hoch rendert einen 3440 × 1440 grossen Bereich in voller Auflösung', () => {
  (globalThis as unknown as { window: { devicePixelRatio: number } }).window = { devicePixelRatio: 1 };
  assert.equal(pixelRatioFor(settingsFor('high'), 3440, 1440, 1), 1);
  // Auch bei Überlast bleibt die Auflösung bei mindestens 80 %
  assert.ok(pixelRatioFor(settingsFor('high'), 3440, 1440, MIN_RES) >= 0.8);
  assert.ok(pixelRatioFor(settingsFor('medium'), 1920, 1080, MIN_RES) >= 0.8);
});
t('volle Auflösung auf gängigen Bildschirmen, garantierte Mindestschärfe auf sehr grossen', () => {
  const at = (tier: 'low' | 'medium' | 'high' | 'ultra', w: number, h: number, dpr = 1) => {
    (globalThis as unknown as { window: { devicePixelRatio: number } }).window = { devicePixelRatio: dpr };
    return pixelRatioFor(settingsFor(tier), w, h, 1);
  };
  assert.equal(at('medium', 2560, 1440), 1);
  assert.equal(at('high', 3840, 2160), 1);
  assert.equal(at('high', 2560, 1440, 1.5), 1.5); // 4K mit 150 % Skalierung: native Auflösung
  assert.equal(at('ultra', 5120, 2880), 1);
  // 5000 × 5000: nie unter 80 % auf Hoch und Ultra, 70 % auf Mittel
  assert.ok(at('high', 5000, 5000) >= 0.8);
  assert.ok(at('ultra', 5000, 5000) >= 0.8);
  assert.ok(at('medium', 5000, 5000) >= 0.7);
  // nie mehr Pixel, als der Bildschirm hat
  assert.equal(at('ultra', 1280, 720), 1);
});
t('Kantenglättung wird auf sehr grossen Bildern halbiert', () => {
  assert.equal(msaaFor(settingsFor('ultra'), 8.3e6), 4);
  assert.equal(msaaFor(settingsFor('ultra'), 16e6), 2);
  assert.equal(msaaFor(settingsFor('medium'), 16e6), 2);
});
t('Niedrig reduziert den Zeichenpuffer auf Ultrawide und 4K tatsächlich bei Überlast', () => {
  (globalThis as unknown as { window: { devicePixelRatio: number } }).window = { devicePixelRatio: 1 };
  const q = new AdaptiveQuality('low', 'low');
  run(q, 15, 12);
  assert.equal(q.resScale, MIN_RES);
  for (const [w, h] of [[3440, 1440], [3840, 2160]]) {
    const normal = renderResolutionFor(settingsFor('low'), w, h, 1);
    const reduced = renderResolutionFor(settingsFor('low'), w, h, q.resScale);
    assert.equal(normal.pixelRatio, 0.5);
    assert.equal(reduced.pixelRatio, 0.4);
    assert.ok(w * h * reduced.pixelRatio ** 2 < w * h * normal.pixelRatio ** 2);
  }
});
t('die Kantenglättung folgt einer Vergrösserung und Verkleinerung der Ansicht', () => {
  (globalThis as unknown as { window: { devicePixelRatio: number } }).window = { devicePixelRatio: 1 };
  const s = settingsFor('ultra');
  const samples = [[1920, 1080], [5120, 2880], [1920, 1080]]
    .map(([w, h]) => renderResolutionFor(s, w, h, 1).samples);
  assert.deepEqual(samples, [4, 2, 4]);
});
t('dynamische Auflösungsreduktion schaltet die Kantenglättung nicht wieder hoch', () => {
  (globalThis as unknown as { window: { devicePixelRatio: number } }).window = { devicePixelRatio: 1 };
  const s = settingsFor('ultra');
  const normal = renderResolutionFor(s, 5120, 2880, 1);
  const reduced = renderResolutionFor(s, 5120, 2880, MIN_RES);
  assert.equal(normal.samples, 2);
  assert.equal(reduced.pixelRatio, 0.8);
  assert.ok(5120 * 2880 * reduced.pixelRatio ** 2 < 10e6);
  assert.equal(reduced.samples, 2);
});
console.log(`${n} Prüfungen bestanden`);
