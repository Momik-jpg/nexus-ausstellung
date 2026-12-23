// Übersichtsplan, besuchte Räume, Regler und Bedienen am Objekt. Braucht WebGL 2.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { enter, expectClean, hasWebGL2, prefer3D, ROOMS, watch } from './helpers';

test.beforeEach(async ({ page }) => {
  await prefer3D(page);
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'ohne WebGL 2 nicht prüfbar');
});

test('Plan: Taste M öffnet, ein Raum führt direkt hin, der Besuch bleibt nach dem Neuladen markiert', async ({ page }) => {
  const problems = watch(page);
  await enter(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('m');
  const plan = page.locator('dialog.plan');
  await expect(plan).toBeVisible();
  await expect(plan.locator('.plan-room')).toHaveCount(ROOMS.length);
  await expect(plan.locator('.plan-count')).toContainText(`0 von ${ROOMS.length}`);
  const axe = await new AxeBuilder({ page }).include('dialog.plan').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
  await plan.locator('.plan-room', { hasText: 'ASA & AI Home Server' }).click();
  await expect(plan).toBeHidden();
  await expect(page.locator('.panel-title')).toHaveText('ASA & AI Home Server', { timeout: 30_000 });
  await page.locator('.topbar button', { hasText: 'Plan' }).click();
  const here = plan.locator('[aria-current=location]');
  await expect(here).toContainText('ASA & AI Home Server');
  await expect(here).toContainText('Du bist hier');
  await page.keyboard.press('Escape');
  // Escape schliesst nur den Plan, der Raum bleibt offen
  await expect(plan).toBeHidden();
  await expect(page.locator('.panel-title')).toBeVisible();
  await page.reload();
  await enter(page, 'server');
  await expect(page.locator('.rail-item.is-visited')).toHaveCount(1);
  expectClean(problems);
});

test('Regler: Sichtfeld wird gespeichert und lässt sich zurücksetzen', async ({ page }) => {
  await enter(page);
  await page.locator('.topbar button', { hasText: 'Info' }).click();
  const fov = page.getByLabel('Sichtfeld');
  await fov.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.comfort output').first()).toHaveText('+2°');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nexus.comfort')!).fov)).toBe(2);
  await page.getByRole('button', { name: 'Regler zurücksetzen' }).click();
  await expect(page.locator('.comfort output').first()).toHaveText('normal');
});

test('Bedienen am Objekt: Klick auf die Säule reiht eine Aufgabe ein, Ziehen darüber nicht', async ({ page }) => {
  await enter(page, 'agentdock');
  // Die Säule steht im freien Teil der Ansicht: die Stelle über den Mauszeiger suchen
  const spot = await (async () => {
    for (const y of [560, 500, 440, 620, 380]) for (let x = 340; x <= 860; x += 40) {
      await page.mouse.move(x, y);
      if (await page.evaluate(() => getComputedStyle(document.getElementById('gl')!).cursor === 'pointer')) return { x: x + 4, y };
    }
    return null;
  })();
  expect(spot).not.toBeNull();
  const log = page.locator('.ctl-log li');
  await page.mouse.move(spot!.x, spot!.y);
  await page.mouse.down();
  await page.mouse.move(spot!.x + 120, spot!.y + 10, { steps: 6 });
  await page.mouse.up();
  await expect(log).toHaveCount(0);
  await page.mouse.move(spot!.x - 60, spot!.y, { steps: 3 });
  await page.mouse.down();
  await page.mouse.move(spot!.x - 180, spot!.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  await page.mouse.click(spot!.x, spot!.y);
  await expect(log.first()).toBeVisible();
});
