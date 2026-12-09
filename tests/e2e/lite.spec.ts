// Projektansicht (2D): funktioniert ohne WebGL und ohne JavaScript, in allen drei Browsern.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expectClean, ROOMS, watch } from './helpers';

test.describe('Projektansicht', () => {
  test('Erstbesuch: alle elf Projekte, eine Hauptüberschrift, kein 3D-Download vor der Auswahl', async ({ page }) => {
    const problems = watch(page);
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto('/');
    // Gezählt wird, was Hilfstechnik sieht: Die Überschrift der ausgeblendeten 3D-Oberfläche zählt nicht mit
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.locator('article.lite-project')).toHaveCount(ROOMS.length);
    for (const [id, name] of ROOMS) await expect(page.locator(`#${id} h3, #${id} h2`).first()).toContainText(name);
    await page.waitForLoadState('networkidle');
    expect(requests.filter((u) => /engine-.*\.js/.test(u))).toEqual([]);
    expectClean(problems);
  });

  test('Sicherheitsheader stehen auf der Startseite und auf den Skripten', async ({ request }) => {
    const res = await request.get('/');
    const h = res.headers();
    const csp = h['content-security-policy'] ?? '';
    // Die Vorschau der Tests läuft ohne HTTPS und lässt deshalb genau eine Direktive weg. Alles andere muss wörtlich
    // der Produktionskonfiguration entsprechen, und dort muss die Direktive stehen.
    const production = (JSON.parse(readFileSync('vercel.json', 'utf-8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] })
      .headers.find((x) => x.source === '/(.*)')!.headers.find((x) => x.key === 'Content-Security-Policy')!.value;
    expect(production).toContain('upgrade-insecure-requests');
    expect(csp).toBe(production.replace(/;\s*upgrade-insecure-requests/, ''));
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).not.toContain("'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(h['permissions-policy']).toContain('camera=()');
  });

  test('die Richtlinie blockiert eingeschleuste Skripte wirklich', async ({ page }) => {
    await page.goto('/');
    const violation = page.evaluate(() => new Promise<string>((res) => {
      document.addEventListener('securitypolicyviolation', (e) => res(e.violatedDirective), { once: true });
      const s = document.createElement('script');
      s.textContent = 'window.__injected = true';
      document.head.append(s);
      setTimeout(() => res('keine Meldung'), 3000);
    }));
    expect(await violation).toMatch(/script-src/);
    expect(await page.evaluate(() => (window as unknown as { __injected?: boolean }).__injected)).toBeUndefined();
  });

  test('Direktlink springt zum Projekt und setzt den Fokus dorthin', async ({ page }) => {
    await page.goto('/#ferrum');
    const target = page.locator('#ferrum');
    await expect(target).toBeInViewport();
    await expect(target).toBeFocused();
  });

  test('unbekannte Projektadresse zeigt einen Hinweis statt stiller Startseite', async ({ page }) => {
    await page.goto('/#gibt-es-nicht');
    await expect(page.locator('#lite-unknown')).toBeVisible();
    await expect(page.locator('#lite-unknown')).not.toBeEmpty();
  });

  test('unbekannter Direktlink bleibt trotz gespeicherter 3D-Ansicht in der Projektübersicht', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('nexus.view', '3d'));
    const engineRequests: string[] = [];
    await page.route(/\/assets\/engine-[^/]+\.js$/, async (route) => {
      engineRequests.push(route.request().url());
      await route.abort();
    });

    await page.goto('/#gibt-es-nicht');
    await expect(page.locator('#lite-unknown')).toContainText('«#gibt-es-nicht»');
    await expect(page.locator('html')).toHaveClass(/\bview-lite\b/);
    expect(await page.evaluate(() => history.state.view)).toBe('lite');
    expect(await page.evaluate(() => localStorage.getItem('nexus.view'))).toBe('3d');
    expect(engineRequests).toEqual([]);
  });

  test('Tastatur: Der Sprunglink ist das erste Ziel und führt zu den Projekten', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Safari nimmt Links erst nach einer Systemeinstellung in die Tab-Reihenfolge; hier nicht einstellbar');
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.locator('.skip-link');
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#projekte$/);
  });

  test('Fehlerhaft kodierter Direktlink zeigt einen Hinweis', async ({ page }) => {
    await page.goto('/#%E0%A4');
    const notice = page.locator('#lite-unknown');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('«#%E0%A4»');

    await page.getByRole('navigation', { name: 'Projekte' })
      .getByRole('link', { name: /Ferrum/ }).click();
    await expect(page).toHaveURL(/#ferrum$/);
    await expect(notice).toBeHidden();
  });

  test('keine waagrechte Bildlaufleiste, auch bei 320 Pixeln Breite', async ({ page }) => {
    await page.goto('/');
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await overflow()).toBeLessThanOrEqual(0);
  });

  test('Barrierefreiheit (axe, WCAG 2.2 A und AA): keine Verstösse', async ({ page }) => {
    await page.goto('/');
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}× ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
  });
});

test.describe('ohne JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('die Projektansicht ist vollständig lesbar', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('article.lite-project')).toHaveCount(ROOMS.length);
    await expect(page.locator('h1')).toBeVisible();
    // Bedienelemente, die JavaScript brauchen, dürfen nicht als tote Knöpfe erscheinen
    await expect(page.locator('[data-js-only]:visible')).toHaveCount(0);
  });
});
