// Bundle-Budgets: bricht den Build ab, wenn eine ausgelieferte Datei ihr Budget überschreitet.
// Die Budgets liegen rund 10 % über dem Stand vom 5. Dezember 2026 (gzip: Einstieg 19,8 KB, CSS 7,6 KB,
// HTML 6,8 KB). Seit dem 23. Dezember 2026 liegen die Ausstellungsstücke in einer eigenen Datei (61 KB), die 3D-Engine
// schrumpfte dadurch auf 215 KB. Ausstellungsstücke am selben Tag von 68 auf 72 KB angehoben: Drehbühne mit Fahrzeugen (09)
// und die Wandbildschirme von AgentDock (03) und ARK-Server (05). Wer ein Budget anhebt, begründet es im Commit.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const dist = new URL('../dist/', import.meta.url);
const BUDGETS = [
  { name: 'Einstieg (JavaScript, ohne 3D)', dir: 'assets', match: /^index-.*\.js$/, gzipKB: 22 },
  { name: 'Stile', dir: 'assets', match: /^index-.*\.css$/, gzipKB: 8.5 },
  { name: '3D-Engine mit Three.js (nur für die 3D-Ansicht)', dir: 'assets', match: /^engine-.*\.js$/, gzipKB: 236 },
  { name: 'Ausstellungsstücke (nur für die 3D-Ansicht)', dir: 'assets', match: /^exhibits-.*\.js$/, gzipKB: 72 },
  { name: 'Benchmark-Worker', dir: 'assets', match: /^bench\.worker-.*\.js$/, gzipKB: 1.5 },
  { name: 'Startseite (HTML mit Projektansicht)', dir: '.', match: /^index\.html$/, gzipKB: 7.5 }
];
let failed = false;
const seen = new Set();
for (const b of BUDGETS) {
  const dir = new URL(b.dir + '/', dist);
  const files = readdirSync(dir).filter((f) => b.match.test(f));
  if (files.length !== 1) { console.error(`FEHLER ${b.name}: ${files.length} passende Dateien statt einer`); failed = true; continue; }
  seen.add(join(b.dir, files[0]));
  const kb = gzipSync(readFileSync(new URL(files[0], dir))).length / 1024;
  const ok = kb <= b.gzipKB;
  if (!ok) failed = true;
  console.log(`${ok ? 'ok    ' : 'FEHLER'} ${b.name}: ${kb.toFixed(1)} von ${b.gzipKB} KB gzip`);
}
// Jede neue Skript- oder Stildatei braucht ein eigenes Budget
for (const f of readdirSync(new URL('assets/', dist))) {
  if (/\.(js|css)$/.test(f) && !seen.has(join('assets', f))) { console.error(`FEHLER assets/${f}: Datei ohne Budget`); failed = true; }
}
if (failed) { console.error('Bundle-Budget überschritten'); process.exit(1); }
