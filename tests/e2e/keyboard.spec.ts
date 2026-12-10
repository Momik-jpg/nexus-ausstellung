// Tastaturbedienung und reduzierte Bewegung in der 3D-Ansicht. Braucht WebGL 2.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { enter, hasWebGL2, prefer3D } from './helpers';

test.beforeEach(async ({ page }) => {
  await prefer3D(page);
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'ohne WebGL 2 nicht prüfbar');
});

test('Radiogruppe: eine Tab-Station, Pfeiltasten wählen, der Raum wechselt dabei nicht', async ({ page }) => {
  await enter(page, 'ferrum');
  const radios = page.locator('.panel [role=radiogroup]').first().locator('[role=radio]');
  await expect(radios).toHaveCount(3);
  expect(await radios.evaluateAll((els) => els.filter((e) => (e as HTMLElement).tabIndex === 0).length)).toBe(1);
  const checked = page.locator('.panel [role=radiogroup]').first().locator('[role=radio][aria-checked=true]');
  const before = await checked.textContent();
  await checked.focus();
  await page.keyboard.press('ArrowRight');
  await expect(checked).not.toHaveText(before ?? '');
  await expect(checked).toBeFocused();
  await page.keyboard.press('Home');
  await expect(radios.first()).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(radios.last()).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.panel-title')).toHaveText('Project Ferrum');
});

test('Knochenbaum: Pfeiltasten bewegen, Eingabe wählt, die Kette folgt der Auswahl', async ({ page }) => {
  await enter(page, 'umr');
  const tree = page.locator('[role=tree]');
  await expect(tree).toBeVisible({ timeout: 30_000 });
  await tree.locator('[role=treeitem]').first().focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const selected = tree.locator('[role=treeitem][aria-selected=true]');
  await expect(selected).toHaveCount(1);
  const name = (await selected.locator('.tree-name').textContent()) ?? '';
  await expect(page.locator('.chain-name[aria-current]')).toHaveText(name);
  await expect(page.locator('.panel-title')).toHaveText('Useless Mobs Reworked');
});

test('Halle per Tastatur: Pfeiltaste geht bis vor einen Raum, Eingabe betritt ihn, Escape verlässt ihn', async ({ page }) => {
  await enter(page);
  // Fokus von den Knöpfen nehmen: Die Eingabetaste soll der Szene gelten, nicht einem Knopf
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const near = page.locator('.passing.is-on');
  await page.keyboard.down('ArrowUp');
  await expect(near).toBeVisible({ timeout: 30_000 });
  await page.keyboard.up('ArrowUp');
  const name = (await near.locator('.passing-name').textContent()) ?? '';
  expect(name.length).toBeGreaterThan(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('.panel-title')).toHaveText(name, { timeout: 20_000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('#ui')).not.toHaveClass(/in-room/);
});

test('«Bewegung reduzieren» wird gespeichert und gilt nach dem Neuladen', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('m')) { sessionStorage.setItem('m', '1'); localStorage.setItem('nexus.motion', 'normal'); } });
  // Das Skript gilt erst für neu geladene Seiten
  await page.reload();
  await enter(page);
  const toggle = page.locator('.tool-motion');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveClass(/reduce-motion/);
  expect(await page.evaluate(() => localStorage.getItem('nexus.motion'))).toBe('reduced');
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/reduce-motion/);
});

test('Systemeinstellung «weniger Bewegung» gilt ohne gespeicherte Wahl', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/reduce-motion/);
  await ctx.close();
});

test('Barrierefreiheit der 3D-Oberfläche im Raum (axe, WCAG 2.2 A und AA): keine Verstösse', async ({ page }) => {
  await enter(page, 'befund');
  const result = await new AxeBuilder({ page }).include('#ui').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}× ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
});

test('Taste Z: frei laufen und zurück, im Raum gedrückt endet man wieder im Raum', async ({ page }) => {
  await enter(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const ui = page.locator('#ui');
  await page.keyboard.press('z');
  await expect(ui).toHaveClass(/is-walking/);
  await expect(page.locator('.hint')).toContainText('W A S D');
  await page.keyboard.down('w');
  await page.waitForTimeout(1500);
  await page.keyboard.up('w');
  await page.keyboard.press('Escape');
  await expect(ui).not.toHaveClass(/is-walking/);
  await expect(page.locator('.hint')).toContainText('Z frei laufen');
  // Aus einem Raum heraus: Z beginnt das Gehen am selben Ort, Z beendet es und öffnet den Raum wieder
  await enter(page, 'ferrum');
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('z');
  await expect(ui).toHaveClass(/is-walking/);
  await expect(ui).not.toHaveClass(/in-room/);
  await page.keyboard.press('z');
  await expect(page.locator('.panel-title')).toHaveText('Project Ferrum', { timeout: 20_000 });
  await expect(ui).not.toHaveClass(/is-walking/);
});
