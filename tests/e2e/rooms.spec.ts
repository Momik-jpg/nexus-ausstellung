// Die zwölf Räume: Direktlink, Panel, Adresse, Rückweg, Raumwechsel. Braucht WebGL 2.
import { expect, test } from '@playwright/test';
import { enter, expectClean, hasWebGL2, panelButton, prefer3D, ROOMS, watch } from './helpers';

test.beforeEach(async ({ page }) => {
  await prefer3D(page);
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'Dieser Browser bietet in dieser Umgebung kein WebGL 2: Die 3D-Ansicht ist hier nicht prüfbar');
});

test('Wildkamm-Spielknopf übernimmt die gewählte Insel', async ({ page }) => {
  test.setTimeout(150_000);
  await enter(page, 'wildkamm');
  await expect(page.locator('.panel-title')).toHaveText('WILDKAMM');

  const testIsland = 'https://wildkamm.vercel.app/?insel=1337';
  const link = page.getByRole('link', { name: /^Insel \d+ in WILDKAMM spielen$/ });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', testIsland);

  await page.getByRole('button', { name: 'Neue Insel', exact: true }).click();
  const notice = page.locator('.toast');
  await expect(notice).toHaveText(/^Insel \d+ gebaut$/);
  const number = (await notice.innerText()).split(' ')[1];
  await expect(link).toHaveAccessibleName(`Insel ${number} in WILDKAMM spielen`);
  await expect(link).toHaveAttribute('href', `https://wildkamm.vercel.app/?insel=${number}`);

  await page.getByRole('button', { name: 'Insel 1337 (Testinsel des Spiels)' }).click();
  await expect(link).toHaveAttribute('href', testIsland);
});

for (const [id, name] of ROOMS) {
  test(`Raum ${id}: Direktlink öffnet den Raum mit dem richtigen Projekt und bedienbarer Demo`, async ({ page }) => {
    const problems = watch(page);
    await enter(page, id);
    await expect(page.locator('.panel-title')).toHaveText(name);
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(page.locator('.panel-title')).toBeFocused();
    // Jede Demo bringt eigene Bedienelemente mit, nicht nur das allgemeine Panel
    expect(await page.locator('.panel .ctl-group, .panel .insp, .panel .ctl-row').count()).toBeGreaterThan(0);
    // Die Szene zeichnet weiter (kein hängender Renderer). Die Bildrate selbst ist hier kein Kriterium: Sie hängt vom
    // Testbrowser und seiner Grafikanbindung ab und wird nur festgehalten.
    const frames = await page.evaluate(() => new Promise<number>((res) => { let n = 0; const t0 = performance.now(); const tick = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(tick); else res(n); }; requestAnimationFrame(tick); }));
    test.info().annotations.push({ type: 'gemessen', description: `Raum ${id}: ${(frames / 3).toFixed(1)} Bilder je Sekunde im Testbrowser` });
    expect(frames).toBeGreaterThanOrEqual(3);
    await page.keyboard.press('Escape');
    await expect(page.locator('#ui')).not.toHaveClass(/in-room/);
    expectClean(problems);
  });
}

test('Navigation: Halle, Raum über die Leiste, Nachbarraum, Browser-Zurück und -Vor', async ({ page }) => {
  const problems = watch(page);
  await enter(page);
  await expect(page.locator('#ui')).toHaveClass(/is-touring/);
  await page.locator('.rail button', { hasText: 'R03' }).click();
  await expect(page.locator('.panel-title')).toHaveText('AgentDock');
  await expect(page).toHaveURL(/#agentdock$/);
  await panelButton(page, 'Nächster').click();
  await expect(page.locator('.panel-title')).toHaveText('Orbit Defender');
  await expect(page).toHaveURL(/#orbit$/);
  await page.goBack();
  await expect(page.locator('.panel-title')).toHaveText('AgentDock');
  await page.goBack();
  await expect(page.locator('#ui')).not.toHaveClass(/in-room/);
  await page.goForward();
  await expect(page.locator('.panel-title')).toHaveText('AgentDock');
  await panelButton(page, 'Zur Halle').click();
  await expect(page.locator('#ui')).not.toHaveClass(/in-room/);
  expectClean(problems);
});

test('aus der Projektansicht in den Raum und mit Zurück an dieselbe Lesestelle', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nexus.view', 'lite'));
  await page.goto('/');
  const open = page.locator('#ml .lite-open').first();
  await open.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => window.scrollY);
  await open.click();
  await expect(page.locator('.panel-title')).toHaveText('LB259 Machine Learning', { timeout: 120_000 });
  await page.goBack();
  await expect(page.locator('#lite')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 5);
  await expect(open).toBeFocused();
});

test('Direktlink mit Stelle: «Kette» stellt den UMR-Inspektor auf die Transformationskette', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nexus.view', 'lite'));
  await page.goto('/');
  await page.locator('.lite-open[data-point="chain"]').click();
  await expect(page.locator('.chain li')).toHaveCount(5, { timeout: 120_000 });
  await expect(page.locator('.chain li').first()).toContainText('root');
  await expect(page.locator('.chain-name[aria-current]')).toHaveText('tibia_1_1');
});
