// Technologiegraph: nur exakte, im Katalog eingetragene Gemeinsamkeiten; Projekt- und Demotechnik bleiben getrennt.
import assert from 'node:assert/strict';
import { PROJECTS } from '../src/data/projects.ts';
import { techEdges, techLinks } from '../src/data/graph.ts';

let n = 0;
const check = (name: string, fn: () => void) => { fn(); n++; console.log(`  ok  ${name}`); };
const P = (id: string, stack: string[], demoTech: string[]) => ({ id, stack, demoTech });

check('nur Technologien, die mindestens zwei Projekte nennen, ergeben eine Verbindung', () => {
  const links = techLinks([P('a', ['Java', 'Rust'], []), P('b', ['Java'], []), P('c', ['Go'], [])]);
  assert.deepEqual(links, [{ tech: 'Java', origin: 'project', projects: ['a', 'b'] }]);
});
check('ähnliche Namen werden nicht zusammengelegt', () => {
  assert.deepEqual(techLinks([P('a', ['Minecraft Forge'], []), P('b', ['Minecraft'], []), P('c', ['minecraft'], [])]), []);
});
check('Projekttechnik und Demotechnik werden nie gemischt', () => {
  const links = techLinks([P('a', ['Three.js'], []), P('b', [], ['Three.js']), P('c', [], ['Three.js'])]);
  assert.deepEqual(links, [{ tech: 'Three.js', origin: 'demo', projects: ['b', 'c'] }]);
});
check('doppelt eingetragene Technik zählt je Projekt einmal', () => {
  assert.deepEqual(techLinks([P('a', ['X', 'X'], []), P('b', ['X'], [])])[0].projects, ['a', 'b']);
});
check('Kanten: je Paar und Art eine Kante mit allen gemeinsamen Technologien', () => {
  const edges = techEdges(techLinks([P('a', ['X', 'Y'], ['Z']), P('b', ['X', 'Y'], ['Z']), P('c', ['X'], [])]));
  assert.deepEqual(edges.find((e) => e.a === 'a' && e.b === 'b' && e.origin === 'project')?.techs.sort(), ['X', 'Y']);
  assert.deepEqual(edges.find((e) => e.a === 'a' && e.b === 'b' && e.origin === 'demo')?.techs, ['Z']);
  assert.equal(edges.filter((e) => e.origin === 'project').length, 3);
});
check('echter Katalog: Jede Verbindung lässt sich im Katalog nachschlagen', () => {
  const links = techLinks(PROJECTS);
  assert.ok(links.length > 0);
  for (const l of links) {
    assert.ok(l.projects.length >= 2);
    for (const id of l.projects) {
      const p = PROJECTS.find((x) => x.id === id)!;
      assert.ok((l.origin === 'project' ? p.stack : p.demoTech).includes(l.tech), `${id} nennt ${l.tech} nicht`);
    }
  }
  console.log('      ' + links.map((l) => `${l.origin === 'project' ? 'Projekt' : 'Demo'} ${l.tech}: ${l.projects.join(', ')}`).join('\n      '));
});

console.log(`graph: ${n} Prüfungen bestanden`);
