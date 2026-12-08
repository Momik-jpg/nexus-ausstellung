// Versionstresor im echten Browser: IndexedDB-Transaktionen, zwei Tabs, Migration, fehlerhafte Dateien, Speicherfehler.
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { enter, hasWebGL2, panelButton, prefer3D, toast } from './helpers';

const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex');
const exportFile = (versions: unknown[], name = 'x.json') => ({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'nexus-befund', schemaVersion: 1, exportedAt: new Date().toISOString(), hashAlgorithm: 'SHA-256', versions })) });
const v = (content: string, ageMs = 5000) => ({ at: Date.now() - ageMs, hash: sha(content), content });

/** Liest den Datensatz an der App vorbei aus der Datenbank */
const record = (page: Page) => page.evaluate(() => new Promise<{ revision: number; versions: { content: string; hash: string }[]; undo: { versions: { content: string }[] } | null } | null>((res, rej) => {
  const q = indexedDB.open('nexus-befund', 1);
  q.onupgradeneeded = () => q.result.createObjectStore('state');
  q.onsuccess = () => { const g = q.result.transaction('state', 'readonly').objectStore('state').get('main'); g.onsuccess = () => { q.result.close(); res(g.result ?? null); }; g.onerror = () => rej(g.error); };
  q.onerror = () => rej(q.error);
}));
const contents = async (page: Page) => (await record(page))?.versions.map((x) => x.content) ?? [];
const save = async (page: Page, text: string) => { await page.locator('.panel textarea').fill(text); await panelButton(page, 'Version sichern').click(); };
const listed = (page: Page) => page.locator('.ctl-items li');
/** Dialoge der Reihe nach beantworten und ihren Text festhalten */
const answer = (page: Page, accept: boolean) => { const seen: string[] = []; page.on('dialog', (d) => { seen.push(d.message()); void (accept ? d.accept() : d.dismiss()); }); return seen; };

test.beforeEach(async ({ page }) => {
  await prefer3D(page);
  await page.goto('/');
  test.skip(!(await hasWebGL2(page)), 'Die Bedienung des Versionstresors liegt im 3D-Raum: ohne WebGL 2 hier nicht prüfbar');
});

test('gesicherte Version steht in der Datenbank und übersteht ein Neuladen', async ({ page }) => {
  await enter(page, 'befund');
  await save(page, 'erste Fassung');
  await expect(toast(page)).toContainText('Version gesichert');
  const rec = await record(page);
  expect(rec?.revision).toBe(1);
  expect(rec?.versions[0]).toMatchObject({ content: 'erste Fassung', hash: sha('erste Fassung') });
  await page.reload();
  await enter(page, 'befund');
  await expect(listed(page)).toHaveCount(1);
  await expect(page.locator('.panel textarea')).toHaveValue('erste Fassung');
});

test('zwei Tabs sichern im selben Augenblick: Keine Version geht verloren, der unterlegene Tab wird informiert', async ({ context, page }) => {
  // Zwei Seiten mit je einer 3D-Szene und fünf Runden: in langsamen Testbrowsern länger als die übliche Grenze
  test.setTimeout(300_000);
  await enter(page, 'befund');
  const other = await context.newPage();
  await enter(other, 'befund');
  for (let round = 0; round < 5; round++) {
    const before = (await contents(page)).length;
    await page.locator('.panel textarea').fill(`A${round}`);
    await other.locator('.panel textarea').fill(`B${round}`);
    // Beide Klicks gehen ab, bevor einer verarbeitet ist
    await Promise.all([panelButton(page, 'Version sichern').click({ noWaitAfter: true }), panelButton(other, 'Version sichern').click({ noWaitAfter: true })]);
    await expect.poll(async () => (await contents(page)).length).toBeGreaterThan(before);
    await page.waitForTimeout(400);
    const now = await contents(page);
    // Genau die Versionen sind neu, deren Tab «gesichert» gemeldet hat; die andere Seite zeigt den fremden Stand
    const added = now.slice(before);
    expect(added.length).toBeGreaterThanOrEqual(1);
    for (const c of added) expect([`A${round}`, `B${round}`]).toContain(c);
    if (added.length === 1) {
      const loser = added[0] === `A${round}` ? other : page;
      // Der Hinweis steht dauerhaft im Panel, nicht nur als kurze Einblendung
      await expect(loser.locator('.ctl-conflict')).toContainText('In einem anderen Tab');
      // Der Entwurf des unterlegenen Tabs ist noch da und lässt sich jetzt sichern
      await expect(loser.locator('.panel textarea')).toHaveValue(added[0] === `A${round}` ? `B${round}` : `A${round}`);
      await panelButton(loser, 'Version sichern').click();
      await expect.poll(async () => (await contents(page)).length).toBe(before + 2);
      // Nach dem erfolgreichen Sichern ist der Hinweis erledigt
      await expect(loser.locator('.ctl-conflict')).toBeHidden();
    }
    const final = await contents(page);
    expect(final).toContain(`A${round}`);
    expect(final).toContain(`B${round}`);
  }
  // Beide Tabs zeigen am Ende denselben Bestand
  await expect.poll(() => listed(page).count()).toBe(10);
  await expect.poll(() => listed(other).count()).toBe(10);
});

test('Migration: Versionen aus dem früheren Speicher werden übernommen, die Kopie bleibt, nichts geht verloren', async ({ page }) => {
  const legacy = JSON.stringify([{ id: 'a1', at: Date.now() - 9000, hash: sha('alt eins'), content: 'alt eins' }, { at: Date.now() - 8000, content: 'alt zwei, ohne Prüfsumme' }]);
  await page.evaluate((legacy) => localStorage.setItem('nexus.befund.versions', legacy), legacy);
  await enter(page, 'befund');
  await expect(listed(page)).toHaveCount(2);
  expect(await contents(page)).toEqual(['alt eins', 'alt zwei, ohne Prüfsumme']);
  const ls = await page.evaluate(() => ({ old: localStorage.getItem('nexus.befund.versions'), copy: localStorage.getItem('nexus.befund.versions.migrated') }));
  expect(ls.old).toBeNull();
  expect(ls.copy).toBe(legacy);
  await expect(page.locator('.ctl-integrity')).toBeHidden();
  await expect(page.locator('.ctl-notes')).toContainText('in die Datenbank übernommen');
  // Neuladen migriert nicht noch einmal
  await page.reload();
  await enter(page, 'befund');
  await expect(listed(page)).toHaveCount(2);
  expect((await record(page))?.revision).toBe(1);
});

test('Migration: ungültige alte Daten bleiben unberührt und lassen sich herunterladen', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('nexus.befund.versions', '{kaputt'));
  await enter(page, 'befund');
  await expect(page.locator('.ctl-notes')).toContainText('ungültige Versionen');
  expect(await page.evaluate(() => localStorage.getItem('nexus.befund.versions'))).toBe('{kaputt');
  const download = page.waitForEvent('download');
  await panelButton(page, 'Daten aus dem früheren Speicher herunterladen').click();
  expect((await download).suggestedFilename()).toContain('alter-speicher');
});

test('von aussen veränderter Inhalt und entfernte Prüfsumme werden angezeigt', async ({ page }) => {
  await enter(page, 'befund');
  await save(page, 'Betrag: 100');
  await expect(toast(page)).toContainText('Version gesichert');
  await save(page, 'zweite');
  await expect(listed(page)).toHaveCount(2);
  await page.evaluate(() => new Promise<void>((res) => {
    const q = indexedDB.open('nexus-befund', 1);
    q.onsuccess = () => { const tx = q.result.transaction('state', 'readwrite'); const os = tx.objectStore('state'); const g = os.get('main'); g.onsuccess = () => { const r = g.result; r.versions[0].content = 'Betrag: 900'; delete r.versions[1].hash; os.put(r, 'main'); }; tx.oncomplete = () => { q.result.close(); res(); }; };
  }));
  await page.reload();
  await enter(page, 'befund');
  await expect(page.locator('.ctl-integrity')).toContainText('Bei 2 von 2 Versionen');
  await expect(listed(page).nth(1)).toContainText('Prüfsumme passt nicht zum Inhalt');
  await expect(listed(page).nth(0)).toContainText('Prüfsumme fehlt');
});

test('beschädigte, fremde und übergrosse Dateien verändern nichts', async ({ page }) => {
  await enter(page, 'befund');
  await save(page, 'bleibt');
  await expect(toast(page)).toContainText('Version gesichert');
  const input = page.locator('.panel input[type=file]');
  const cases: [string, { name: string; mimeType: string; buffer: Buffer }, RegExp][] = [
    ['kein JSON', { name: 'a.json', mimeType: 'application/json', buffer: Buffer.from('{"app": ') }, /kein gültiges JSON/],
    ['fremde Datei', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"anders","versions":[]}') }, /kein Befund-Export/],
    ['zu gross', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.alloc(1024 * 1024 + 1, 0x20) }, /Datei zu gross/],
    ['zu viele Versionen', exportFile(Array.from({ length: 17 }, (_, i) => v(`n${i}`))), /Zu viele Versionen/],
    ['Version zu gross', exportFile([v('x'.repeat(32 * 1024 + 1))]), /grösser als 32 KiB/],
    ['Zeitpunkt in der Zukunft', exportFile([{ at: Date.now() + 3 * 86_400_000, hash: sha('z'), content: 'z' }]), /keinen gültigen Zeitpunkt/],
    ['leere Datei', { name: 'd.json', mimeType: 'application/json', buffer: Buffer.alloc(0) }, /kein gültiges JSON/]
  ];
  for (const [label, file, message] of cases) {
    await input.setInputFiles(file);
    await expect(toast(page), label).toContainText(message);
    await expect(toast(page), label).toContainText('unverändert');
    expect(await contents(page), label).toEqual(['bleibt']);
  }
  expect((await record(page))?.revision).toBe(1);
});

test('veränderte Importdatei: abgelehnt bleibt alles beim Alten; angenommen wird ersetzt, der alte Bestand ist rückholbar', async ({ page }) => {
  await enter(page, 'befund');
  await save(page, 'mein Stand');
  await expect(toast(page)).toContainText('Version gesichert');
  const tampered = [{ ...v('Rechnung 100'), content: 'Rechnung 900' }, v('Notiz', 4000)];
  const stripped = [{ at: Date.now() - 5000, content: 'ohne Prüfsumme im aktuellen Format' }];
  const input = page.locator('.panel input[type=file]');

  let seen = answer(page, false);
  await input.setInputFiles(exportFile(tampered));
  await expect(toast(page)).toContainText('Nicht importiert');
  expect(seen[0]).toContain('Bei 1 von 2 Versionen');
  await input.setInputFiles(exportFile(stripped));
  await expect.poll(() => seen.length).toBe(2);
  expect(seen[1]).toContain('Bei 1 von 1 Versionen');
  expect(await contents(page)).toEqual(['mein Stand']);
  page.removeAllListeners('dialog');

  seen = answer(page, true);
  await input.setInputFiles(exportFile(tampered));
  await expect(toast(page)).toContainText('2 Versionen importiert');
  expect(seen.some((m) => m.includes('ersetzt deine 1 gesicherten Versionen'))).toBe(true);
  const rec = await record(page);
  expect(rec?.versions.map((x) => x.content)).toEqual(['Rechnung 900', 'Notiz']);
  expect(rec?.versions[0].hash).toBe(sha('Rechnung 900'));
  // Der Rückholbestand steht im selben Datensatz wie der neue Bestand
  expect(rec?.undo?.versions.map((x) => x.content)).toEqual(['mein Stand']);
  await panelButton(page, 'Vorigen Bestand zurückholen').click();
  await expect(toast(page)).toContainText('zurückgeholt');
  expect(await contents(page)).toEqual(['mein Stand']);
  expect((await record(page))?.undo?.versions.map((x) => x.content)).toEqual(['Rechnung 900', 'Notiz']);
});

test('«Alle löschen» lässt sich zurückholen; die 17. Version verdrängt die älteste nur nach Rückfrage und rückholbar', async ({ page }) => {
  await enter(page, 'befund');
  const seen = answer(page, true);
  await page.locator('.panel input[type=file]').setInputFiles(exportFile(Array.from({ length: 16 }, (_, i) => v(`Stand ${i + 1}`, 100_000 - i * 1000))));
  await expect(listed(page)).toHaveCount(16);
  await save(page, 'siebzehnte');
  await expect(toast(page)).toContainText('Version gesichert');
  expect(seen.some((m) => m.includes('Es sind schon 16 Versionen gesichert'))).toBe(true);
  let rec = await record(page);
  expect(rec?.versions.length).toBe(16);
  expect(rec?.versions[0].content).toBe('Stand 2');
  expect(rec?.undo?.versions[0].content).toBe('Stand 1');
  await panelButton(page, 'Alle löschen').click();
  await expect(toast(page)).toContainText('16 Versionen gelöscht');
  rec = await record(page);
  expect(rec?.versions).toEqual([]);
  expect(rec?.undo?.versions.length).toBe(16);
  await panelButton(page, 'Vorigen Bestand zurückholen').click();
  await expect(listed(page)).toHaveCount(16);
});

test('scheitert das Schreiben (Kontingent erschöpft), bleibt der Bestand unverändert und die Seite sagt es', async ({ page }) => {
  await enter(page, 'befund');
  await save(page, 'vorher');
  await expect(toast(page)).toContainText('Version gesichert');
  await page.evaluate(() => { IDBObjectStore.prototype.put = function () { throw new DOMException('Kontingent erschöpft', 'QuotaExceededError'); }; });
  await save(page, 'geht nicht');
  await expect(toast(page)).toContainText('Nicht gespeichert');
  await expect(toast(page)).toContainText('QuotaExceededError');
  await expect(listed(page)).toHaveCount(1);
  await expect(page.locator('.panel textarea')).toHaveValue('geht nicht');
  await page.reload();
  await enter(page, 'befund');
  expect(await contents(page)).toEqual(['vorher']);
});

test('ohne Datenbank: Versionen gelten nur für die Sitzung, und die Seite sagt das', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('gesperrt', 'SecurityError'); } }); });
  // Das Skript gilt erst für neu geladene Seiten
  await page.reload();
  await enter(page, 'befund');
  await expect(page.locator('.ctl-notes')).toContainText('nur für diese Sitzung');
  await save(page, 'flüchtig');
  await expect(toast(page)).toContainText('nur für diese Sitzung');
  await expect(listed(page)).toHaveCount(1);
});

test('langer Text: Tippen blockiert die Seite nicht', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Unterbrechungen des Hauptthreads (longtask) meldet nur Chromium');
  await enter(page, 'befund');
  const big = Array.from({ length: 1990 }, (_, i) => `Zeile ${i}`).join('\n');
  await save(page, big);
  await expect(toast(page)).toContainText('Version gesichert');
  // Längste Unterbrechung des Hauptthreads, während am Ende des Textes zwanzig Zeichen getippt werden
  await page.evaluate(() => { const w = window as unknown as { __max: number }; w.__max = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__max = Math.max(w.__max, e.duration); }).observe({ type: 'longtask' }); });
  await page.locator('.panel textarea').focus();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('zwanzig Zeichen mehr.', { delay: 30 });
  await expect(page.locator('.ctl-state')).toContainText('1 Zeilen neu');
  const longest = await page.evaluate(() => (window as unknown as { __max: number }).__max);
  test.info().annotations.push({ type: 'gemessen', description: `längste Unterbrechung beim Tippen: ${Math.round(longest)} ms` });
  expect(longest).toBeLessThan(200);
});
