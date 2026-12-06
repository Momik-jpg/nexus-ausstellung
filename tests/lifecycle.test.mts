// Lebenszyklus der Exponate: erlaubte Übergänge und Fehlerisolation.
import assert from 'node:assert/strict';
import { guard, type Failure, type Hooks } from '../src/core/lifecycle.ts';

let n = 0;
const check = (name: string, fn: () => void) => { fn(); n++; console.log(`  ok  ${name}`); };
const make = (over: Partial<Hooks> = {}) => {
  const log: string[] = [];
  const fails: Failure[] = [];
  const shown: Failure[] = [];
  const target: Hooks & { root: string } = {
    root: 'gruppe',
    update: () => { log.push('update'); }, buildControls: () => { log.push('controls'); },
    onEnter: () => { log.push('enter'); }, onLeave: () => { log.push('leave'); },
    pointer: () => { log.push('pointer'); return true; }, key: () => { log.push('key'); return true; },
    dispose: () => { log.push('dispose'); }, ...over
  };
  const g = guard(target, (f) => fails.push(f), (_host, f) => shown.push(f));
  return { g, log, fails, shown, target };
};

check('Datenfelder des Exponats bleiben erreichbar', () => {
  const { g } = make();
  assert.equal(g.root, 'gruppe');
  assert.equal(g.phase, 'ready');
  assert.equal(g.failure, null);
});
check('Betreten und Verlassen wechseln den Zustand und werden nie doppelt ausgeführt', () => {
  const { g, log } = make();
  g.onLeave!();
  assert.deepEqual(log, []);
  g.onEnter!(); g.onEnter!();
  assert.equal(g.phase, 'active');
  g.onLeave!(); g.onLeave!();
  assert.equal(g.phase, 'inactive');
  g.onEnter!();
  assert.deepEqual(log, ['enter', 'leave', 'enter']);
});
check('Zeiger und Tasten erreichen nur ein aktives Exponat', () => {
  const { g, log } = make();
  assert.equal(g.pointer!(null, 'down'), false);
  assert.equal(g.key!(null, true), false);
  g.onEnter!();
  assert.equal(g.pointer!(null, 'down'), true);
  assert.equal(g.key!(null, true), true);
  g.onLeave!();
  assert.equal(g.pointer!(null, 'move'), false);
  assert.deepEqual(log, ['enter', 'pointer', 'key', 'leave']);
});
check('ein Fehler in update legt nur dieses Exponat still und wird genau einmal gemeldet', () => {
  let calls = 0;
  const { g, fails } = make({ update: () => { calls++; throw new TypeError('kaputt'); } });
  for (let i = 0; i < 100; i++) g.update!(0.016, i, false);
  assert.equal(calls, 1);
  assert.equal(g.phase, 'failed');
  assert.deepEqual(fails, [{ where: 'update', message: 'TypeError: kaputt' }]);
});
check('nach einem Ausfall wird nichts mehr aufgerufen; das Panel zeigt den Ausfall', () => {
  const { g, log, shown } = make({ onEnter: () => { throw new Error('beim Betreten'); } });
  g.onEnter!();
  assert.equal(g.phase, 'failed');
  g.update!(0, 0, true); g.pointer!(null, 'down'); g.key!(null, true); g.onLeave!(); g.setTier?.(null); g.showPoint?.('x');
  assert.deepEqual(log, []);
  g.buildControls!('panel');
  assert.deepEqual(shown, [{ where: 'onEnter', message: 'Error: beim Betreten' }]);
});
check('scheitert der Aufbau des Panels, steht der Ausfall trotzdem im Panel', () => {
  const { g, shown, fails } = make({ buildControls: () => { throw new Error('Panel'); } });
  g.buildControls!('panel');
  assert.equal(fails.length, 1);
  assert.deepEqual(shown.map((f) => f.where), ['buildControls']);
});
check('ein Fehler beim Melden vergrössert den Ausfall nicht', () => {
  const target: Hooks = { update: () => { throw new Error('a'); } };
  const g = guard(target, () => { throw new Error('Melder kaputt'); }, () => undefined);
  assert.doesNotThrow(() => g.update!(0, 0, false));
  assert.equal(g.phase, 'failed');
});
check('Freigeben: aktives Exponat wird erst verlassen, danach ruht es endgültig', () => {
  const { g, log } = make();
  g.onEnter!();
  g.dispose!(); g.dispose!();
  assert.deepEqual(log, ['enter', 'leave', 'dispose']);
  assert.equal(g.phase, 'disposed');
  g.update!(0, 0, false); g.onEnter!(); g.buildControls!('x');
  assert.deepEqual(log, ['enter', 'leave', 'dispose']);
});
check('Fehler beim Freigeben werden abgefangen', () => {
  const { g } = make({ dispose: () => { throw new Error('x'); } });
  assert.doesNotThrow(() => g.dispose!());
  assert.equal(g.phase, 'disposed');
});

console.log(`lifecycle: ${n} Prüfungen bestanden`);
