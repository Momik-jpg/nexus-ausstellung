// Ausfälle: Netz, fehlende Dateien, verlorener Grafikkontext, fremde Schnittstelle.
import { expect, test } from '@playwright/test';
import { enter, expectClean, hasWebGL2, panelButton, prefer3D, ROOMS, watch } from './helpers';

test('3D-Dateien nicht ladbar: Die Projektansicht bleibt nutzbar, ein Hinweis bietet das Neuladen an', async ({ page }) => {
  const engineChunk = /assets\/engine-.*\.js/;
  const open3D = page.locator('.lite-3d');
  await page.route(engineChunk, (r) => r.abort('internetdisconnected'));
  await page.goto('/');
  await open3D.click();
  await expect(page.locator('.notice')).toContainText('3D-Dateien konnten nicht geladen werden');
  await expect(page.locator('.notice button', { hasText: 'Seite neu laden' })).toBeVisible();
  await expect(page.locator('article.lite-project')).toHaveCount(ROOMS.length);
  await expect(page.locator('#lite-3d-note')).toContainText('Die Projektansicht funktioniert weiter');
  await page.getByRole('button', { name: 'Weiter in 2D' }).click();
  await expect(page.locator('.notice')).toBeHidden();
  await expect(page.locator('#lite-3d-note')).toBeFocused();

  await page.unroute(engineChunk);
  await Promise.all([
    page.waitForResponse((response) => engineChunk.test(response.url()) && response.ok()),
    open3D.click()
  ]);
});

test('Browser-Zurück schliesst den 3D-Ladehinweis und stellt den Fokus wieder her', async ({ page }) => {
  await page.route(/assets\/engine-.*\.js/, (route) => route.abort('internetdisconnected'));
  await page.goto('/');
  const open3D = page.locator('.lite-3d');
  await open3D.click();
  const notice = page.locator('.notice');
  await expect(notice).toContainText('3D-Dateien konnten nicht geladen werden');
  await expect(notice).toBeVisible();

  await page.goBack();
  await expect(notice).toBeHidden();
  await expect(open3D).toBeFocused();
});

test('Netz fällt nach dem Laden aus: Räume, die schon geladen sind, bleiben bedienbar', async ({ page, context }) => {
  await prefer3D(page);
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'ohne WebGL 2 nicht prüfbar');
  await enter(page, 'ferrum');
  await context.setOffline(true);
  await panelButton(page, 'Nächster').click();
  await expect(page.locator('.panel-title')).toHaveText('AgentDock');
  await panelButton(page, 'Zur Halle').click();
  await expect(page.locator('#ui')).not.toHaveClass(/in-room/);
  await context.setOffline(false);
});

test('GitHub antwortet nicht: Der Repository-Link bleibt, der Ausfall wird genannt', async ({ page }) => {
  await prefer3D(page);
  await page.route('https://api.github.com/**', (r) => r.abort('connectionrefused'));
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'ohne WebGL 2 nicht prüfbar');
  await enter(page, 'umr');
  await expect(page.locator('.panel')).toContainText('Keine Verbindung zu GitHub');
  await expect(page.locator('.panel a[href^="https://github.com/"]').first()).toBeVisible();
});

test('GitHub liefert Unbrauchbares: nichts davon erscheint als Link oder Markup', async ({ page }) => {
  await prefer3D(page);
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r.request().url().includes('/commits')
    ? [{ html_url: 'javascript:alert(1)', commit: { message: '<img src=x onerror=alert(1)>', author: { date: 'kein Datum' } } }]
    : { html_url: 'https://evil.example/x', description: '<script>alert(1)</script>', stargazers_count: 'viele', language: { a: 1 } }) }));
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'ohne WebGL 2 nicht prüfbar');
  let dialog = false;
  page.on('dialog', (d) => { dialog = true; void d.dismiss(); });
  await enter(page, 'umr');
  await page.waitForTimeout(1500);
  expect(dialog).toBe(false);
  expect(await page.locator('.panel img[src="x"], .panel script').count()).toBe(0);
  const hrefs = await page.locator('.panel a').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  for (const h of hrefs) expect(h).toMatch(/^https:\/\/github\.com\//);
});

test('verlorener Grafikkontext: Hinweis mit Neuladen und Wechsel zur Projektansicht', async ({ page }) => {
  await prefer3D(page);
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'ohne WebGL 2 nicht prüfbar');
  await enter(page, 'ml');
  const lost = await page.evaluate(() => {
    const gl = (document.querySelector('#gl') as HTMLCanvasElement).getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_lose_context');
    if (!ext) return false;
    ext.loseContext();
    return true;
  });
  test.skip(!lost, 'dieser Browser bietet WEBGL_lose_context nicht an');
  await expect(page.locator('.notice')).toContainText('Die Grafikkarte hat die 3D-Szene verworfen');
  await page.locator('.notice button', { hasText: 'Zur 2D-Ansicht' }).click();
  await expect(page.locator('#lite')).toBeVisible();
  await expect(page.locator('#ml')).toBeInViewport();
});

test('Modell des UMR-Raums fehlt: Der Würfel-Nachbau steht da, der Raum bleibt bedienbar', async ({ page }) => {
  await prefer3D(page);
  await page.route(/models\/umr\/.*\.json/, (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'ohne WebGL 2 nicht prüfbar');
  await enter(page, 'umr');
  await expect(page.locator('.panel')).toContainText('Würfel-Nachbau');
  await expect(page.locator('.panel [role=radiogroup]').first()).toBeVisible();
});

test('Modelle der Exponate fehlen: Alle elf Räume stehen mit einfachen Formen da und bleiben bedienbar', async ({ page }) => {
  test.setTimeout(180_000);
  const problems = watch(page);
  await prefer3D(page);
  await page.route(/models\/ausstellung\.pack/, (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'ohne WebGL 2 nicht prüfbar');
  await enter(page, ROOMS[0][0]);
  for (const [i, [, name]] of ROOMS.entries()) {
    if (i) await panelButton(page, 'Nächster').click();
    await expect(page.locator('.panel-title')).toHaveText(name);
    expect(await page.locator('.panel .ctl-group, .panel .insp, .panel .ctl-row').count()).toBeGreaterThan(0);
  }
  // Nur das absichtlich fehlende Modell darf in der Konsole stehen
  expectClean(problems, [/status of 404/]);
});
