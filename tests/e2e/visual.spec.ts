// Bildvergleich der 2D-Projektansicht. Die Vergleichsbilder gelten je Betriebssystem (Schriftdarstellung).
// Die 3D-Szene ist bewusst nicht dabei: Ihr Bild hängt von Grafikkarte und Treiber ab.
import { expect, test } from '@playwright/test';

const sizes = [['desktop', 1440, 900], ['handy', 390, 844], ['schmal', 320, 640], ['ultrabreit', 3440, 1440]] as const;

for (const [name, width, height] of sizes) {
  test(`Projektansicht ${name} (${width} × ${height}): Kopf und erstes Projekt`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    // Bilder der Projekte laden erst beim Scrollen; für den Vergleich müssen die sichtbaren fertig sein
    await page.waitForFunction(() => [...document.images].filter((i) => i.getBoundingClientRect().top < innerHeight).every((i) => i.complete));
    await expect(page).toHaveScreenshot(`lite-${name}-kopf.png`);
    await page.locator('#umr').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('#umr img')].every((i) => i.complete && i.naturalWidth > 0));
    await expect(page.locator('#umr')).toHaveScreenshot(`lite-${name}-umr.png`);
  });
}
