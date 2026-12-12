// Browser-Test gegen den Produktionsbuild (npm run build, dann npm run e2e).
import { defineConfig, devices } from '@playwright/test';

// WILDKAMM_CHROMIUM erlaubt einen vorinstallierten Chromium statt des Playwright-Downloads.
// Chromium ohne Fenster braucht einen ausdrücklich erlaubten WebGL-Weg (wie in NEXUS)
const args = process.platform === 'win32'
  ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 300_000, // Software-Grafik in der Cloud: die 3072-m-Insel wird in diesem Test zweimal geladen
  use: { baseURL: 'http://localhost:5192', locale: 'de-CH', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 }, launchOptions: { args, executablePath: process.env.WILDKAMM_CHROMIUM } } }],
  webServer: { command: 'npm run preview', url: 'http://localhost:5192', reuseExistingServer: !process.env.CI, timeout: 60_000 }
});
