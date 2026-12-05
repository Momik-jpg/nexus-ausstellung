// Tastaturverhalten der Radiogruppen (segmentierte Schalter): reine Logik, ohne DOM.
import assert from 'node:assert/strict';
import { nextRadioIndex } from '../src/ui/controls.ts';

let n = 0;
const check = (name: string, fn: () => void) => { fn(); n++; console.log(`  ok  ${name}`); };

check('Pfeil rechts und unten gehen zur nächsten Option', () => {
  assert.equal(nextRadioIndex('ArrowRight', 0, 3), 1);
  assert.equal(nextRadioIndex('ArrowDown', 1, 3), 2);
});
check('Pfeil links und oben gehen zur vorigen Option', () => {
  assert.equal(nextRadioIndex('ArrowLeft', 2, 3), 1);
  assert.equal(nextRadioIndex('ArrowUp', 1, 3), 0);
});
check('an den Enden läuft die Auswahl um', () => {
  assert.equal(nextRadioIndex('ArrowRight', 2, 3), 0);
  assert.equal(nextRadioIndex('ArrowLeft', 0, 3), 2);
});
check('Pos1 und Ende springen an die Ränder', () => {
  assert.equal(nextRadioIndex('Home', 2, 3), 0);
  assert.equal(nextRadioIndex('End', 0, 3), 2);
});
check('andere Tasten bleiben der Seite überlassen', () => {
  for (const k of ['Tab', 'Enter', ' ', 'Escape', 'a', ',', '.']) assert.equal(nextRadioIndex(k, 1, 3), null);
});
check('leere Gruppe ergibt kein Ziel', () => {
  assert.equal(nextRadioIndex('ArrowRight', 0, 0), null);
});

console.log(`controls: ${n} Prüfungen bestanden`);
