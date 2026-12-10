// Führung: welche Tasten sie weiterlaufen lassen, und ihre Mindestdauer.
import assert from 'node:assert/strict';
import { guideDwellSeconds, guideKeepsKey } from '../src/core/guide.ts';

let n = 0;
const check = (name: string, fn: () => void) => { fn(); n++; console.log(`  ok  ${name}`); };

check('Tab und Umschalttasten lassen die Führung laufen', () => {
  for (const k of ['Tab', 'Shift', 'Control', 'Alt', 'Meta']) assert.equal(guideKeepsKey(k), true);
});
check('jede andere Taste übergibt die Steuerung', () => {
  for (const k of ['Escape', 'Enter', ' ', 'ArrowDown', 'ArrowRight', 'a', ',', 'k']) assert.equal(guideKeepsKey(k), false);
});
check('Verweildauer: zwölf Räume zu zwölf Sekunden sind 144 Sekunden ohne Fahrten', () => {
  assert.equal(guideDwellSeconds(12, 12000), 144);
  assert.equal(guideDwellSeconds(0, 12000), 0);
});

console.log(`guide: ${n} Prüfungen bestanden`);
