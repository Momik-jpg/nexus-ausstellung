// Browser-Tests gegen den Produktionsbuild (vite preview mit denselben Sicherheitsheadern wie auf Vercel).
// Die Testumgebung ist ein automatisierter Desktop-Browser. «mobil» und «ultrabreit» sind emulierte Fenstergrössen,
// keine echten Geräte.
import { defineConfig, devices } from '@playwright/test';

const CI = !!process.env.CI;
// Chromium ohne Fenster braucht einen ausdrücklich erlaubten WebGL-Weg: auf Windows die Grafikkarte über ANGLE,
// auf den Linux-Runnern von GitHub die Software-Darstellung (SwiftShader).
const chromiumArgs = process.platform === 'win32'
  ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];
const chromium = { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions: { args: chromiumArgs } };

export default defineConfig({
  testDir: 'tests/e2e',
  // Die 3D-Tests teilen sich eine Grafikkarte: nacheinander, damit Zeitgrenzen etwas aussagen
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000, toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' } },
  reporter: CI ? [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/results.json' }]] : [['list']],
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}-{platform}/{arg}{ext}',
  use: {
    baseURL: 'http://localhost:5182',
    locale: 'de-CH',
    timezoneId: 'Europe/Zurich',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  webServer: {
    // Der Build läuft vorher (npm run build); hier wird nur ausgeliefert, was auch deployt würde
    command: 'npm run preview',
    // Ohne HTTPS: siehe vite.config.ts zu `upgrade-insecure-requests`
    env: { NEXUS_PREVIEW_HTTP: '1' },
    url: 'http://localhost:5182',
    reuseExistingServer: !CI,
    timeout: 60_000
  },
  projects: [
    { name: 'chromium', use: chromium, testIgnore: /visual\.spec/ },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } }, testIgnore: /visual\.spec|guide-full\.spec/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } }, testIgnore: /visual\.spec|guide-full\.spec/ },
    // Emulierte Fenstergrössen (Chromium): Handy im Hochformat mit Touch, ultrabreiter Bildschirm
    { name: 'mobil', use: { ...devices['Pixel 7'], launchOptions: { args: chromiumArgs } }, testMatch: /layout\.spec|lite\.spec/ },
    { name: 'ultrabreit', use: { ...chromium, viewport: { width: 3440, height: 1440 } }, testMatch: /layout\.spec/ },
    // Bildvergleich nur für die 2D-Projektansicht: Die 3D-Szene hängt von Grafikkarte und Treiber ab
    { name: 'bild', use: chromium, testMatch: /visual\.spec/ }
  ]
});
