// Vollständiger Browser-Testlauf auf einem Rechner mit Grafikkarte, als Teil der Freigabe. Aufruf: npm run e2e:release
//
// Warum es das braucht: Die Rechner von GitHub haben keine Grafikkarte. Mit Software-Darstellung schaffte Chromium die
// 3D-Tests nicht in 45 Minuten, Firefox bot dort gar kein WebGL 2 an (41 von 52 Tests übersprungen, Lauf trotzdem
// «bestanden»). Die Pipeline prüft deshalb alles, was keine Grafikkarte braucht; die 3D-Tests laufen hier.
//
// Der Lauf gilt nur für genau einen Commit: Der Arbeitsordner muss sauber sein, gebaut wird frisch, WebGL 2 ist
// Pflicht (fehlt es, scheitern die Tests, statt übersprungen zu werden), und jeder übersprungene Test muss auf der
// kurzen Liste bekannter Browser-Grenzen stehen. Das Ergebnis landet in .release/e2e-<Commit>.json;
// scripts/release-gate.mjs verlangt diese Datei für den Commit, der deployt werden soll.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const git = (...a) => execFileSync('git', a, { encoding: 'utf-8' }).trim();
const fail = (m) => { console.error(`Freigabelauf ungültig: ${m}`); process.exit(1); };
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

if (git('status', '--porcelain')) fail('Es gibt uncommittete Änderungen. Geprüft würde etwas anderes als der Commit.');
const sha = git('rev-parse', 'HEAD');

/** Übersprungene Tests, die an einer bekannten Grenze des Testbrowsers liegen und nicht an NEXUS */
const KNOWN_SKIPS = [
  { project: /^(firefox|webkit)$/, title: /Tippen blockiert die Seite nicht/, why: 'Unterbrechungen des Hauptthreads (longtask) meldet nur Chromium' },
  { project: /^webkit$/, title: /Sprunglink ist das erste Ziel/, why: 'Safari nimmt Links erst nach einer Systemeinstellung in die Tab-Reihenfolge' }
];

console.log(`Freigabelauf für ${sha.slice(0, 7)}: Build …`);
if (spawnSync(npm, ['run', 'build'], { stdio: 'inherit', shell: process.platform === 'win32' }).status !== 0) fail('Der Build ist gescheitert.');

const out = 'test-results/release.json';
rmSync(out, { force: true });
const env = { ...process.env, REQUIRE_WEBGL: '1', NEXUS_E2E_2D_ONLY: '', PLAYWRIGHT_JSON_OUTPUT_NAME: out };
const started = new Date();
const run = spawnSync(npx, ['playwright', 'test', '--reporter=list,json'], { stdio: 'inherit', env, shell: process.platform === 'win32' });

let report;
try { report = JSON.parse(readFileSync(out, 'utf-8')); } catch { fail('Die Ergebnisdatei der Tests fehlt.'); }
const rows = [];
const walk = (s) => {
  for (const spec of s.specs ?? []) for (const t of spec.tests ?? []) rows.push({ project: t.projectName, title: spec.title, status: t.status, measured: (t.results?.at(-1)?.annotations ?? t.annotations ?? []).filter((a) => a.type === 'gemessen').map((a) => a.description) });
  for (const c of s.suites ?? []) walk(c);
};
for (const s of report.suites ?? []) walk(s);
const count = (st) => rows.filter((r) => r.status === st).length;
const skipped = rows.filter((r) => r.status === 'skipped');
const unknownSkips = skipped.filter((r) => !KNOWN_SKIPS.some((k) => k.project.test(r.project) && k.title.test(r.title)));
const summary = {
  commit: sha, startedAt: started.toISOString(), finishedAt: new Date().toISOString(), platform: `${process.platform} ${process.arch}`, node: process.version,
  passed: count('expected'), failed: count('unexpected'), flaky: count('flaky'), skipped: skipped.length,
  byProject: Object.fromEntries([...new Set(rows.map((r) => r.project))].map((p) => [p, { passed: rows.filter((r) => r.project === p && r.status === 'expected').length, failed: rows.filter((r) => r.project === p && r.status === 'unexpected').length, skipped: rows.filter((r) => r.project === p && r.status === 'skipped').length }])),
  skippedTests: skipped.map((r) => ({ project: r.project, title: r.title, why: KNOWN_SKIPS.find((k) => k.project.test(r.project) && k.title.test(r.title))?.why ?? 'UNBEKANNT' })),
  measured: rows.flatMap((r) => r.measured.map((m) => `[${r.project}] ${m}`))
};
console.log(JSON.stringify({ ...summary, measured: `${summary.measured.length} Messwerte` }, null, 2));
if (run.status !== 0 || summary.failed > 0) fail(`${summary.failed} Tests gescheitert.`);
if (summary.flaky > 0) fail(`${summary.flaky} Tests bestanden erst im zweiten Anlauf. Instabile Tests gelten nicht als bestanden.`);
if (unknownSkips.length) fail(`Übersprungen ohne bekannten Grund: ${unknownSkips.map((r) => `[${r.project}] ${r.title}`).join('; ')}`);
if (summary.passed === 0) fail('Kein einziger Test ist gelaufen.');
// Der Lauf darf den Stand nicht verändert haben
if (git('status', '--porcelain')) fail('Der Lauf hat Dateien im Arbeitsordner verändert.');
mkdirSync('.release', { recursive: true });
writeFileSync(`.release/e2e-${sha}.json`, JSON.stringify(summary, null, 2));
console.log(`Freigabelauf bestanden: ${summary.passed} Tests, ${summary.skipped} mit bekanntem Grund übersprungen. Ergebnis in .release/e2e-${sha}.json`);
