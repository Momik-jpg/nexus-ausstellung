// Fasst das Ergebnis der Browser-Tests zusammen und nennt jeden übersprungenen Test mit Grund.
// Übersprungene Tests sind nicht bestanden: Sie stehen hier sichtbar, damit eine grüne Pipeline nichts verschweigt.
import { existsSync, readFileSync } from 'node:fs';

const file = 'test-results/results.json';
if (!existsSync(file)) { console.log('Keine Ergebnisdatei der Browser-Tests gefunden.'); process.exit(0); }
const report = JSON.parse(readFileSync(file, 'utf-8'));
const rows = [];
const walk = (suite, path) => {
  for (const spec of suite.specs ?? []) for (const t of spec.tests ?? []) {
    const last = t.results?.[t.results.length - 1];
    const reason = (t.annotations ?? []).filter((a) => a.type === 'skip').map((a) => a.description).join('; ');
    const measured = (last?.annotations ?? t.annotations ?? []).filter((a) => a.type === 'gemessen').map((a) => a.description).join('; ');
    rows.push({ project: t.projectName, title: [...path, spec.title].join(' › '), status: t.status === 'skipped' ? 'übersprungen' : t.status === 'expected' ? 'bestanden' : t.status === 'flaky' ? 'erst im zweiten Anlauf' : 'gescheitert', reason, measured });
  }
  for (const s of suite.suites ?? []) walk(s, s.file === s.title ? path : [...path, s.title]);
};
for (const s of report.suites ?? []) walk(s, []);
const count = (st) => rows.filter((r) => r.status === st).length;
console.log(`### Browser-Tests: ${count('bestanden')} bestanden, ${count('gescheitert')} gescheitert, ${count('erst im zweiten Anlauf')} erst im zweiten Anlauf, ${count('übersprungen')} übersprungen\n`);
const list = (st, head) => {
  const r = rows.filter((x) => x.status === st);
  if (!r.length) return;
  console.log(`**${head}**\n`);
  for (const x of r) console.log(`- [${x.project}] ${x.title}${x.reason ? ` — ${x.reason}` : ''}`);
  console.log('');
};
list('gescheitert', 'Gescheitert');
list('erst im zweiten Anlauf', 'Erst im zweiten Anlauf bestanden (instabil)');
list('übersprungen', 'Übersprungen, also nicht geprüft');
const m = rows.filter((x) => x.measured);
if (m.length) { console.log('**Gemessen**\n'); for (const x of m) console.log(`- [${x.project}] ${x.measured}`); }
