// Prüft die Qualitätssteuerung ohne Browser. Ausführen: npm test
import assert from 'node:assert/strict';
import { AdaptiveQuality, frameStats, guessTier, MIN_RES, MIN_RES_LOW, RECOVER_WINDOWS, msaaFor, pixelRatioFor, renderMsaaFor, resolutionReport, routeStats, settingsFor , diagnoseDrift, diagnoseSummary, mean, type DiagnoseRow } from '../src/core/quality.ts';

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };
/** Simuliert Sekunden mit konstanter Bildrate */
const run = (q: AdaptiveQuality, fps: number, seconds: number) => { for (let i = 0; i < fps * seconds; i++) q.tick(1 / fps); };

t('manuelles Ultra behält bei Überlast Stufe und volle Auflösung', () => {
  const q = new AdaptiveQuality('high', 'ultra');
  const tiers: string[] = [];
  q.onTier = (x) => tiers.push(x);
  run(q, 15, 12);
  assert.equal(q.tier, 'ultra');
  assert.deepEqual(tiers, []);
  assert.equal(q.resScale, 1);
});
t('manuelles Niedrig senkt bei Überlast die Auflösung bis 80 % und hebt sie bei Reserve wieder an', () => {
  const q = new AdaptiveQuality('high', 'low');
  run(q, 12, 12);
  assert.equal(q.tier, 'low');
  assert.equal(q.resScale, MIN_RES_LOW);
  run(q, 60, 12);
  assert.equal(q.tier, 'low');
  assert.equal(q.resScale, 1);
});
t('Auto senkt die Auflösung höchstens auf 90 % und hebt sie bei Reserve wieder an', () => {
  const q = new AdaptiveQuality('high', 'auto');
  const seen: number[] = [];
  q.onResolution = (r) => seen.push(r);
  run(q, 45, 4);
  assert.equal(q.resScale, MIN_RES);
  assert.equal(q.tier, 'high');
  run(q, 60, 8);
  assert.equal(q.resScale, 1);
  run(q, 45, 30);
  assert.ok(seen.every((r) => r >= 0.9));
});
t('Auto senkt bei starker Überlast weiterhin die Stufe', () => {
  const q = new AdaptiveQuality('ultra', 'auto');
  run(q, 15, 4);
  assert.notEqual(q.tier, 'ultra');
});
t('Auto steigt nach einem Abstieg bei langer Reserve genau einmal wieder auf', () => {
  const q = new AdaptiveQuality('medium', 'auto');
  run(q, 15, 4);
  assert.equal(q.tier, 'low');
  run(q, 60, 10);
  assert.equal(q.tier, 'low'); // kurze Reserve genügt nicht
  run(q, 60, RECOVER_WINDOWS + 5);
  assert.equal(q.tier, 'medium');
  run(q, 15, 4);
  assert.equal(q.tier, 'low');
  run(q, 60, RECOVER_WINDOWS * 3);
  assert.equal(q.tier, 'low'); // kein zweites Mal
});
t('Auto steigt auch bei 61 fps mit p95 27 ms wieder auf (gemeldeter Fall)', () => {
  const q = new AdaptiveQuality('medium', 'auto');
  run(q, 15, 4);
  assert.equal(q.tier, 'low');
  // 61 fps, jedes 20. Bild doppelt so lang wie üblich
  for (let s = 0; s < RECOVER_WINDOWS + 6; s++) for (let i = 0; i < 60; i++) q.tick(i % 20 === 0 ? 0.027 : 0.016);
  assert.equal(q.tier, 'medium');
});
t('Intel Iris Xe startet auf Hoch, ältere Intel-Grafik auf Niedrig', () => {
  const g = globalThis as unknown as { navigator: unknown; matchMedia: unknown; window: unknown };
  const nav = g.navigator, mm = g.matchMedia, win = g.window;
  Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: 8, deviceMemory: 8 }, configurable: true });
  g.matchMedia = () => ({ matches: false });
  g.window = { innerWidth: 1280, devicePixelRatio: 1.5 };
  const gl = (name: string) => ({ getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }), getParameter: () => name }) as unknown as WebGL2RenderingContext;
  assert.equal(guessTier(gl('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x0000A7A1) Direct3D11 vs_5_0 ps_5_0, D3D11)')).tier, 'high');
  assert.equal(guessTier(gl('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)')).tier, 'low');
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
  g.matchMedia = mm; g.window = win;
});
t('Stufe Hoch rendert einen 3440 × 1440 grossen Bereich in voller Auflösung', () => {
  (globalThis as unknown as { window: { devicePixelRatio: number } }).window = { devicePixelRatio: 1 };
  assert.equal(pixelRatioFor(settingsFor('high'), 3440, 1440, 1), 1);
  // Auch bei Überlast bleibt die Auflösung bei mindestens 90 %
  assert.ok(pixelRatioFor(settingsFor('high'), 3440, 1440, MIN_RES) >= 0.9);
  assert.ok(pixelRatioFor(settingsFor('medium'), 1920, 1080, MIN_RES) >= 0.9);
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
t('adaptive Drosselung auf 5K behält zwei MSAA-Samples; kleineres Fenster erhält vier', () => {
  (globalThis as unknown as { window: { devicePixelRatio: number } }).window = { devicePixelRatio: 1 };
  const tier = settingsFor('ultra');
  const w = 5120, h = 2880;
  const reduced = pixelRatioFor(tier, w, h, 0.8);
  assert.equal(msaaFor(tier, w * h * reduced ** 2), 4); // unerwünschte Wahl bei Verwendung des gedrosselten Puffers
  assert.equal(renderMsaaFor(tier, w, h), 2);
  assert.equal(renderMsaaFor(tier, 1920, 1080), 4);
});

t('Kantenglättung wird auf sehr grossen Bildern halbiert', () => {
  assert.equal(msaaFor(settingsFor('ultra'), 8.3e6), 4);
  assert.equal(msaaFor(settingsFor('ultra'), 16e6), 2);
  assert.equal(msaaFor(settingsFor('medium'), 16e6), 2);
});
t('adaptive Skalierung verkleinert den Zeichenpuffer auf jeder Stufe und Bildschirmgrösse wirklich', () => {
  (globalThis as unknown as { window: { devicePixelRatio: number } }).window = { devicePixelRatio: 1 };
  for (const tier of ['low', 'medium', 'high', 'ultra'] as const) for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440], [3440, 1440], [3840, 2160], [5000, 5000]]) {
    const full = pixelRatioFor(settingsFor(tier), w, h, 1), reduced = pixelRatioFor(settingsFor(tier), w, h, MIN_RES);
    assert.ok(Math.abs(reduced / full - MIN_RES) < 1e-9, `${tier} ${w}x${h}: ${full} -> ${reduced}`);
  }
});
t('Auflösungsbericht nennt Achsen- und Pixelanteil und die wirksame Begrenzung', () => {
  (globalThis as unknown as { window: { devicePixelRatio: number } }).window = { devicePixelRatio: 1 };
  const r = resolutionReport(settingsFor('low'), 2560, 1440, 1024, 576, 0.8);
  assert.equal(Math.round(r.axis * 100), 40);
  assert.equal(Math.round(r.pixels * 100), 16);
  assert.equal(r.limit, 'Mindestschärfe');
  assert.equal(resolutionReport(settingsFor('high'), 1920, 1080, 1920, 1080, 1).limit, 'keine');
  assert.equal(resolutionReport(settingsFor('medium'), 3440, 1440, 2973, 1245, 1).limit, 'Pixelbudget');
  (globalThis as unknown as { window: { devicePixelRatio: number } }).window = { devicePixelRatio: 3 };
  assert.equal(resolutionReport(settingsFor('high'), 390, 844, 585, 1266, 1).limit, 'Stufenobergrenze');
});
t('Vergleichsmessung: Median und p95, eingefrorene Regelung ändert nichts', () => {
  assert.deepEqual(frameStats([]), { medianMs: 0, p95Ms: 0 });
  const ms = [...Array.from({ length: 95 }, () => 16.7), ...Array.from({ length: 5 }, () => 50)];
  assert.equal(frameStats(ms).medianMs, 16.7);
  assert.equal(frameStats(ms).p95Ms, 50);
  const q = new AdaptiveQuality('ultra', 'auto');
  q.frozen = true;
  run(q, 10, 8);
  assert.equal(q.tier, 'ultra');
  assert.equal(q.resScale, 1);
  assert.ok(q.stats.fps > 0, 'Messwerte laufen weiter');
});
t('Messroute: längstes Bild und Bilder über 50 ms', () => {
  const r = routeStats([16, 17, 16, 120, 51, 50, 16]);
  assert.equal(r.maxMs, 120);
  assert.equal(r.longFrames, 2);
  assert.equal(r.medianMs, 17);
  assert.deepEqual(routeStats([]), { medianMs: 0, p95Ms: 0, maxMs: 0, longFrames: 0 });
});
t('Durchgangsdiagnose: Ersparnis nach Grafikkartenzeit geordnet, volles Bild ist der Bezug', () => {
  const row = (key: string, gpuMs: number | null, frameMedianMs = 16.7): DiagnoseRow => ({ key, label: key, frames: 100, frameMedianMs, frameP95Ms: frameMedianMs, gpuMs, passes: gpuMs === null ? null : [{ label: 'Szene', ms: gpuMs }] });
  const s = diagnoseSummary([row('all', 10), row('bloom', 9), row('msaa', 6), row('shadows', 8)]);
  assert.deepEqual(s.map((x) => x.key), ['msaa', 'shadows', 'bloom']);
  assert.equal(s[0].basis, 'gpu');
  assert.ok(Math.abs(s[0].savedMs - 4) < 1e-9 && Math.abs(s[0].share - 0.4) < 1e-9);
});
t('Durchgangsdiagnose: ohne Grafikkartenzeit zählt der Bildabstand, und das wird gekennzeichnet', () => {
  const row = (key: string, frameMedianMs: number): DiagnoseRow => ({ key, label: key, frames: 100, frameMedianMs, frameP95Ms: frameMedianMs, gpuMs: null, passes: null });
  const s = diagnoseSummary([row('all', 40), row('ao', 30), row('pixels', 20)]);
  assert.deepEqual(s.map((x) => [x.key, x.savedMs, x.basis]), [['pixels', 20, 'frame'], ['ao', 10, 'frame']]);
  // Eine Variante kann auch teurer messen als das volle Bild (Messrauschen): Die Ersparnis ist dann negativ, nicht null
  assert.ok(diagnoseSummary([row('all', 20), row('bloom', 21)])[0].savedMs < 0);
  assert.deepEqual(diagnoseSummary([row('ao', 30)]), []);
  assert.deepEqual(diagnoseSummary([row('all', 0), row('ao', 0)]), []);
});
t('Durchgangsdiagnose: Kontrollmessung am Ende geht in den Bezugswert ein und zeigt Abweichung', () => {
  const row = (key: string, gpuMs: number): DiagnoseRow => ({ key, label: key, frames: 100, frameMedianMs: 16.7, frameP95Ms: 16.7, gpuMs, passes: [{ label: 'Szene', ms: gpuMs }] });
  const rows = [row('all', 12), row('ao', 8), row('all2', 8)];
  const s = diagnoseSummary(rows);
  assert.deepEqual(s.map((x) => x.key), ['ao']);
  assert.ok(Math.abs(s[0].savedMs - 2) < 1e-9, 'Bezug ist das Mittel aus 12 und 8');
  assert.ok(Math.abs(diagnoseDrift(rows)! - 0.4) < 1e-9);
  assert.equal(diagnoseDrift([row('all', 12)]), null);
});
t('Mittelwert: leere Liste ergibt 0', () => {
  assert.equal(mean([]), 0);
  assert.equal(mean([2, 4, 9]), 5);
});
console.log(`${n} Prüfungen bestanden`);
