// Freigabeprüfung vor einem Produktionsdeployment. Bricht ab, wenn der Stand, der deployt würde, nicht genau der
// Stand ist, den die Pipeline auf GitHub vollständig geprüft hat. Aufruf: npm run deploy:prod
import { execFileSync } from 'node:child_process';

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf-8' }).trim();
const fail = (msg) => { console.error(`Freigabe verweigert: ${msg}`); process.exit(1); };

if (run('git', ['status', '--porcelain'])) fail('Es gibt uncommittete Änderungen. Deployt würde etwas, das nie geprüft wurde.');
const branch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
if (branch !== 'main') fail(`Produktion wird nur von main deployt, nicht von «${branch}».`);
const head = run('git', ['rev-parse', 'HEAD']);
run('git', ['fetch', '--quiet', 'origin', 'main']);
if (head !== run('git', ['rev-parse', 'origin/main'])) fail('Der lokale Stand ist nicht der Stand von origin/main.');

let runs;
try {
  runs = JSON.parse(run('gh', ['run', 'list', '--workflow', 'ci.yml', '--commit', head, '--json', 'databaseId,status,conclusion,event,url', '--limit', '20']));
} catch (e) {
  fail(`Der Stand der Pipeline liess sich nicht abfragen (${e.message.split('\n')[0]}).`);
}
const done = runs.filter((r) => r.event !== 'workflow_dispatch');
if (!done.length) fail(`Für Commit ${head.slice(0, 7)} gibt es keinen Lauf der Pipeline.`);
const latest = done[0];
if (latest.status !== 'completed') fail(`Die Pipeline für ${head.slice(0, 7)} läuft noch: ${latest.url}`);
if (latest.conclusion !== 'success') fail(`Die Pipeline für ${head.slice(0, 7)} ist nicht bestanden (${latest.conclusion}): ${latest.url}`);

// Der Job «release-gate» muss selbst bestanden sein, nicht nur der Lauf als Ganzes
const jobs = JSON.parse(run('gh', ['run', 'view', String(latest.databaseId), '--json', 'jobs'])).jobs;
const gate = jobs.find((j) => j.name === 'release-gate');
if (!gate || gate.conclusion !== 'success') fail(`Der Job «release-gate» ist nicht bestanden: ${latest.url}`);
const skipped = jobs.filter((j) => j.conclusion === 'skipped').map((j) => j.name);
if (skipped.length) fail(`Übersprungene Jobs: ${skipped.join(', ')}.`);
console.log(`Freigabeprüfung bestanden für ${head.slice(0, 7)}: ${latest.url}`);
