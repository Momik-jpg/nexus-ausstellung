import assert from 'node:assert/strict';
import { nextUnvisited, parseVisited, planY } from '../src/core/visited.ts';
import { COMFORT_DEFAULT, parseComfort } from '../src/core/comfort.ts';

const ids = ['a', 'b', 'c'];
// Gespeicherte Besuche: nur Bekanntes, nichts doppelt, Unsinn ergibt leer
assert.deepEqual([...parseVisited(['c', 'a', 'a', 'x', 3], ids)], ['a', 'c']);
for (const bad of [null, 'a', { a: 1 }, 7, undefined]) assert.equal(parseVisited(bad, ids).size, 0);
// Nächster neuer Raum: ab dem Standort, am Ende vorne weiter
assert.equal(nextUnvisited(ids, new Set(), -1), 0);
assert.equal(nextUnvisited(ids, new Set(['b']), 0), 2);
assert.equal(nextUnvisited(ids, new Set(['c']), 1), 0);
assert.equal(nextUnvisited(ids, new Set(['a', 'b']), 2), 2);
assert.equal(nextUnvisited(ids, new Set(ids), 0), null);
// Plan: Raum 1 liegt unten, der letzte oben, ausserhalb wird begrenzt
assert.ok(Math.abs(planY(0, 0, -70, 11) - 11 / 12) < 1e-9);
assert.ok(Math.abs(planY(-70, 0, -70, 11) - 1 / 12) < 1e-9);
assert.equal(planY(100, 0, -70, 11), 0.985);
assert.equal(planY(-200, 0, -70, 11), 0.015);
// Regler: jeder unbrauchbare Wert fällt einzeln auf die Vorgabe zurück
assert.deepEqual(parseComfort({ fov: 12, look: 99, sway: '1' }), { fov: 12, look: 1, sway: 1 });
assert.deepEqual(parseComfort({ fov: NaN, look: 0.4, sway: 0 }), { fov: 0, look: 0.4, sway: 0 });
for (const bad of [null, [], 'x', 3]) assert.deepEqual(parseComfort(bad), COMFORT_DEFAULT);
console.log('visited.test: ok');
