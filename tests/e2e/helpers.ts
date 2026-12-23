import { expect, type ConsoleMessage, type Page } from '@playwright/test';

export const ROOMS = [
  ['umr', 'Useless Mobs Reworked'], ['ferrum', 'Project Ferrum'], ['agentdock', 'AgentDock'], ['orbit', 'Orbit Defender'],
  ['server', 'ASA & AI Home Server'], ['countdown', 'Prüfungs-Countdown'], ['classroom', 'Classroom Internet'],
  ['ml', 'LB259 Machine Learning'], ['cvp', 'Create Vanilla Plus'], ['befund', 'Befund'], ['umbra', 'Umbra']
] as const;

/** Sammelt Fehler der Seite. Am Ende jedes Tests mit `expectClean` prüfen. */
export function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`Fehler: ${e.message}`));
  page.on('console', (m: ConsoleMessage) => { if (m.type() === 'error') problems.push(`Konsole: ${m.text()}`); });
  // Gescheiterte Anfragen stehen dabei, damit sich eine Konsolenmeldung ihrer Ursache zuordnen lässt
  page.on('requestfailed', (r) => problems.push(`Anfrage gescheitert: ${r.url()} (${r.failure()?.errorText ?? 'ohne Angabe'})`));
  return problems;
}
export function expectClean(problems: string[], allow: RegExp[] = []) {
  expect(problems.filter((p) => !allow.some((a) => a.test(p)))).toEqual([]);
}

/** Einstellungen vor dem ersten Skript setzen: 3D gewählt, leichteste Stufe, ohne Kamerafahrten */
export async function prefer3D(page: Page, extra: Record<string, string> = {}) {
  // Die Tests hängen nicht vom Netz ab: GitHub wird durch eine feste Antwort ersetzt (60 Anfragen je Stunde und
  // Adresse würden sonst zufällig scheitern). Tests zu Ausfällen legen ihre eigene Antwort darüber.
  await page.route('https://api.github.com/**', (r) => r.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify(r.request().url().includes('/commits')
      ? [{ sha: '0123456789abcdef', html_url: 'https://github.com/AleksZyro/UMR-Useless-mobs-reworked-Mod/commit/0123456', commit: { message: 'Testdaten: kein echter Commit', author: { date: '2026-12-01T10:00:00Z' } } }]
      : { full_name: 'AleksZyro/UMR-Useless-mobs-reworked-Mod', html_url: 'https://github.com/AleksZyro/UMR-Useless-mobs-reworked-Mod', description: 'Testdaten', stargazers_count: 0, forks_count: 0, open_issues_count: 0, language: 'Java', pushed_at: '2026-12-01T10:00:00Z', default_branch: 'main' })
  }));
  await page.addInitScript((extra) => {
    if (sessionStorage.getItem('e2e.seeded')) return;
    sessionStorage.setItem('e2e.seeded', '1');
    localStorage.setItem('nexus.view', '3d');
    localStorage.setItem('nexus.quality', 'low');
    localStorage.setItem('nexus.motion', 'reduced');
    for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
  }, extra);
}

/** Ob dieser Browser in dieser Umgebung WebGL 2 anbietet. Ohne WebGL 2 zeigt NEXUS die Projektansicht. */
export async function hasWebGL2(page: Page): Promise<boolean> {
  // Auf Rechnern ohne Grafikkarte (Pipeline) laufen die 3D-Tests nicht: Sie gehören zum Freigabelauf (npm run e2e:release)
  if (process.env.NEXUS_E2E_2D_ONLY) return false;
  const ok = await page.evaluate(() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } });
  // Wo WebGL 2 vorhanden sein muss (Pipeline, Chromium), ist sein Fehlen ein Fehler und kein Grund zum Überspringen
  if (!ok && process.env.REQUIRE_WEBGL) throw new Error('WebGL 2 fehlt, obwohl es in dieser Umgebung verlangt ist (REQUIRE_WEBGL).');
  return ok;
}

/**
 * Öffnet die Ausstellung und betritt sie. Mit `room` direkt in diesen Raum (Direktlink).
 * Steht die Seite schon auf derselben Adresse (nach einem Neuladen), betritt die App den Raum von selbst;
 * dann ist der Einstieg bereits weg und es gibt nichts mehr anzuklicken.
 */
export async function enter(page: Page, room: string | null = null) {
  // Nicht neu laden, wenn die Seite schon dort steht: Ein zweites Laden bräche die Downloads des ersten ab und
  // erzeugte Fehlermeldungen, die kein Besucher je sähe
  const target = room ? `/#${room}` : '/';
  const here = new URL(page.url());
  if (here.protocol === 'about:' || here.pathname + here.hash !== target) await page.goto(target);
  const start = page.locator('.intro .btn-primary');
  const inside = page.locator('#ui.is-touring');
  await expect(start.and(page.locator(':enabled')).or(inside).first()).toBeVisible({ timeout: 120_000 });
  // Betritt die App den Raum gerade von selbst, ist der Knopf nicht mehr bedienbar: Dann zählt nur, dass sie drin ist
  if (!(await inside.count())) await start.click({ timeout: 8000 }).catch(() => undefined);
  // Mit einer zweiten 3D-Seite im selben Browser dauert das Betreten in Software-Grafik über 20 Sekunden
  await expect(inside).toBeVisible({ timeout: 60_000 });
  if (room) await expect(page.locator('.panel-title')).toBeVisible({ timeout: 30_000 });
}

export const panelButton = (page: Page, text: string) => page.locator('.panel button', { hasText: text }).first();
export const toast = (page: Page) => page.locator('.toast.is-on');
