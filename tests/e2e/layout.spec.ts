// Fenstergrössen: emuliertes Handy im Hochformat und ultrabreiter Bildschirm (Projekte «mobil» und «ultrabreit»).
// Emulation in Chromium, keine echten Geräte.
import { expect, test } from '@playwright/test';
import { enter, hasWebGL2, prefer3D, ROOMS } from './helpers';

/** Elemente, die über den sichtbaren Bereich hinausragen oder zu klein für einen Finger sind (läuft im Browser) */
const outside = (els: Element[], arg: { what: string; minSize: number }) => els
  .map((e) => ({ e, r: e.getBoundingClientRect() }))
  .filter(({ e, r }) => r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert]') && !e.closest('[hidden]'))
  .filter(({ r }) => r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 || r.width < arg.minSize || r.height < arg.minSize)
  .map(({ e, r }) => `${arg.what} «${(e.textContent ?? '').trim().slice(0, 24)}» ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}`);

test('Projektansicht: alle Projekte, keine waagrechte Bildlaufleiste, Knöpfe gross genug', async ({ page, isMobile }) => {
  await page.goto('/');
  await expect(page.locator('article.lite-project')).toHaveCount(ROOMS.length);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  if (isMobile) {
    const small = await page.locator('.lite button:visible').evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).map((e) => `${(e.textContent ?? '').trim().slice(0, 30)} ${Math.round(e.getBoundingClientRect().height)}px`));
    expect(small).toEqual([]);
  }
});

test('3D-Oberfläche in der Halle: Bedienelemente liegen im Bild', async ({ page, isMobile }) => {
  await prefer3D(page);
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'ohne WebGL 2 nicht prüfbar');
  await enter(page);
  await expect(page.locator('#ui')).toHaveClass(/is-touring/);
  await page.waitForTimeout(1600);
  const bad = await page.locator('.topbar button, .topbar select').evaluateAll(outside, { what: 'Leiste', minSize: isMobile ? 44 : 20 });
  expect(bad).toEqual([]);
});

test('3D-Oberfläche im Raum: Panel und Führungsleiste liegen im Bild und verdecken sich nicht', async ({ page, isMobile }) => {
  await prefer3D(page);
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'ohne WebGL 2 nicht prüfbar');
  const b = page.locator('.intro-actions button', { hasText: 'Führung' });
  await expect(b).toBeEnabled({ timeout: 120_000 });
  await b.click();
  await expect(page.locator('.panel-title')).toHaveText('Useless Mobs Reworked', { timeout: 30_000 });
  await page.waitForTimeout(1200);
  const guide = await page.locator('.guide').boundingBox();
  const view = page.viewportSize()!;
  expect(guide).not.toBeNull();
  expect(guide!.x).toBeGreaterThanOrEqual(0);
  expect(guide!.x + guide!.width).toBeLessThanOrEqual(view.width + 1);
  const buttons = await page.locator('.guide button').evaluateAll(outside, { what: 'Führung', minSize: isMobile ? 44 : 30 });
  expect(buttons).toEqual([]);
  // Die Leiste darf weder die Kopfzeile noch den Titel des Panels überdecken
  const top = await page.locator('.topbar').boundingBox();
  expect(guide!.y).toBeGreaterThanOrEqual(top!.y + top!.height - 1);
  const title = await page.locator('.panel-title').boundingBox();
  const overlap = title && !(title.x + title.width <= guide!.x || guide!.x + guide!.width <= title.x || title.y + title.height <= guide!.y || guide!.y + guide!.height <= title.y);
  expect(overlap).toBeFalsy();
});
