// Die ganze Führung ohne Eingriff, in Echtzeit (rund 3 Minuten). Läuft nur in Chromium.
import { expect, test } from '@playwright/test';
import { expectClean, hasWebGL2, prefer3D, ROOMS, watch } from './helpers';

test('ganze Führung: alle zwölf Räume in der Reihenfolge der Ausstellung, Ende im letzten Raum', async ({ page }) => {
  test.setTimeout(300_000);
  await prefer3D(page);
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'ohne WebGL 2 gibt es keine Führung');
  const problems = watch(page);
  const b = page.locator('.intro-actions button', { hasText: 'Führung' });
  await expect(b).toBeEnabled({ timeout: 120_000 });
  const t0 = Date.now();
  await b.click();
  for (const [i, [, name]] of ROOMS.entries()) {
    await expect(page.locator('.guide-now')).toHaveText(`Führung · Raum ${i + 1} von 12 · ${name}`, { timeout: 25_000 });
    await expect(page.locator('.panel-title')).toHaveText(name);
  }
  await expect(page.locator('.guide')).toBeHidden({ timeout: 25_000 });
  const seconds = (Date.now() - t0) / 1000;
  test.info().annotations.push({ type: 'gemessen', description: `Dauer der Führung mit reduzierter Bewegung: ${seconds.toFixed(1)} s` });
  // Zwölf Räume zu zwölf Sekunden; mit reduzierter Bewegung entfallen die Kamerafahrten
  expect(seconds).toBeGreaterThan(12 * 12 - 1);
  expect(seconds).toBeLessThan(12 * 12 + 40);
  await expect(page.locator('.toast.is-on')).toContainText('Führung beendet');
  await expect(page).toHaveURL(/#wildkamm$/);
  await expect(page.locator('.panel-title')).toHaveText('WILDKAMM');
  expectClean(problems);
});
