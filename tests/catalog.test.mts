// Prüft Projektkatalog und URL-Grenzen. Ausführen: npm test
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { PROJECTS } from '../src/data/projects.ts';
import { isSafeHttpsUrl, isSafeRelativePath, validateCatalog } from '../src/data/validate.ts';

const errors = validateCatalog(PROJECTS, (rel) => existsSync(new URL(`../public/${rel}`, import.meta.url)));
assert.deepEqual(errors, [], errors.join('\n'));
console.log('ok Katalog gültig,', PROJECTS.length, 'Projekte');

for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'http://github.com/x', 'https://user:pw@github.com/', 'nicht eine url', '//github.com/x']) {
  assert.equal(isSafeHttpsUrl(bad), false, bad);
}
assert.equal(isSafeHttpsUrl('https://github.com/AleksZyro/UMR-Useless-mobs-reworked-Mod'), true);
console.log('ok nur HTTPS-Belege');

for (const bad of ['../secret.png', '/abs.png', 'https://x/y.png', 'a//b.png', 'bild.svg', 'images/x.html']) {
  assert.equal(isSafeRelativePath(bad), false, bad);
}
assert.equal(isSafeRelativePath('images/umr_silverfish.webp'), true);
console.log('ok nur sichere Medienpfade');

const broken = structuredClone(PROJECTS);
broken[0].media[0].alt = '';
broken[1].id = broken[0].id;
broken[2].caseStudy.evidence.push({ label: 'x', url: 'javascript:alert(1)' });
const e2 = validateCatalog(broken);
assert.ok(e2.some((e) => e.includes('Alternativtext')) && e2.some((e) => e.includes('doppelt')) && e2.some((e) => e.includes('HTTPS')));
console.log('ok fehlerhafte Einträge werden erkannt');

const publicOriginals = {
  orbit: 'Momik-jpg/orbit-defender-monogame',
  countdown: 'Momik-jpg/TestColdown',
  ml: 'Momik-jpg/LB259'
};
for (const [id, repo] of Object.entries(publicOriginals)) {
  assert.equal(PROJECTS.find((entry) => entry.id === id)?.repo, repo, id);
}
console.log('ok drei NEXUS-Nachbauten verlinken ihre öffentlichen Originalprojekte');
