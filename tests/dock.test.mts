import assert from 'node:assert/strict';
import { allowed, newGrant } from '../src/exhibits/dock.ts';

const g = newGrant(1000, 3, 1);
assert.equal(allowed(g, 1000), 3);
assert.equal(allowed(g, 1000, 2), 1, 'laufende Aufgaben zählen mit');
assert.equal(allowed({ ...g, used: 3 }, 1000), 0, 'aufgebraucht');
assert.equal(allowed(g, 61_000), 0, 'abgelaufen');
assert.equal(allowed({ ...g, revoked: true }, 1000), 0, 'widerrufen');
console.log('dock: ok');
