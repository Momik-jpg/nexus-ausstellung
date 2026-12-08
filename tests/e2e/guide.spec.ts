// Führung: Start, «Weiter», Übernahme der Steuerung, Tastatur. Braucht WebGL 2.
import { expect, test } from '@playwright/test';
import { expectClean, hasWebGL2, prefer3D, watch } from './helpers';

const bar = '.guide';
// Die Seite ist in beforeEach schon geladen. Ein zweites Laden hier bräche die laufenden Downloads des ersten ab
// (in Firefox als Konsolenfehler sichtbar) und prüfte damit etwas, das kein Besucher tut.
const start = async (page: import('@playwright/test').Page) => {
  const b = page.locator('.intro-actions button', { hasText: 'Führung' });
  await expect(b).toBeEnabled({ timeout: 120_000 });
  await b.click();
  await expect(page.locator(bar)).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  await prefer3D(page);
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'ohne WebGL 2 gibt es keine Führung');
});

test('Start im ersten Raum, «Weiter» geht zum nächsten, das Panel folgt', async ({ page }) => {
  const problems = watch(page);
  await start(page);
  await expect(page.locator('.guide-now')).toHaveText('Führung · Raum 1 von 11 · Useless Mobs Reworked');
  await expect(page.locator('.panel-title')).toHaveText('Useless Mobs Reworked');
  await page.locator(`${bar} button`, { hasText: 'Weiter' }).click();
  await expect(page.locator('.guide-now')).toHaveText('Führung · Raum 2 von 11 · Project Ferrum');
  await expect(page.locator('.panel-title')).toHaveText('Project Ferrum');
  expectClean(problems);
});

// Je Eingabeart ein eigener Test mit frischer Seite
for (const [how, label] of [['wheel', 'Mausrad'], ['click', 'Klick in die Szene'], ['key', 'Taste']] as const) {
  test(`${label} übergibt die Steuerung; Tab lässt die Führung laufen`, async ({ page }) => {
    await start(page);
    await expect(page.locator('.panel-title')).toHaveText('Useless Mobs Reworked');
    await page.keyboard.press('Tab');
    await expect(page.locator(bar)).toBeVisible();
    const entries = await page.evaluate(() => history.length);
    if (how === 'wheel') { await page.mouse.move(500, 500); await page.mouse.wheel(0, 100); }
    if (how === 'click') await page.mouse.click(500, 500);
    if (how === 'key') await page.keyboard.press('k');
    await expect(page.locator(bar)).toBeHidden();
    // Man bleibt im Raum, die Adresse nennt ihn, der Verlauf bekommt genau einen Eintrag
    await expect(page.locator('.panel-title')).toHaveText('Useless Mobs Reworked');
    await expect(page).toHaveURL(/#umr$/);
    expect(await page.evaluate(() => history.length)).toBe(entries + 1);
    // Die Führung geht nach der Übernahme nicht von selbst weiter (Verweildauer 12 s)
    await page.waitForTimeout(13_500);
    await expect(page.locator('.panel-title')).toHaveText('Useless Mobs Reworked');
  });
}

test('«Beenden» schliesst die Leiste und gibt den Fokus an das Panel', async ({ page }) => {
  await start(page);
  await expect(page.locator('.panel-title')).toBeVisible();
  const end = page.locator(`${bar} button`, { hasText: 'Beenden' });
  await end.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(bar)).toBeHidden();
  expect(await page.evaluate(() => !!document.activeElement?.closest('.panel'))).toBe(true);
});
