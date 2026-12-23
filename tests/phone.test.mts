// Raum 06: Notenrechnung, Schultag und Beispielprüfungen der nachgebauten App
import assert from 'node:assert/strict';
import { gradeResult, sampleExams, schoolDay, until } from '../src/exhibits/phone.ts';

const { average, needed } = gradeResult([[5.25, 1], [4.5, 2], [5, 1]], 5);
assert.equal(average, 4.8125);
assert.equal(needed, 5.75);
// Aufrunden, damit der Zielschnitt wirklich erreicht wird
assert.equal(gradeResult([[4.1, 3]], 4.5).needed, 5.7);
assert.ok(gradeResult([[1, 3]], 5).needed > 6);

const friday = new Date(2026, 11, 18, 17, 0).getTime();
assert.equal(schoolDay(friday).getDate(), 21, 'nach Schulschluss am Freitag folgt der Montag');
assert.equal(schoolDay(new Date(2026, 11, 18, 9, 0).getTime()).getDate(), 18);
for (const e of sampleExams(friday)) assert.ok(e.at > friday && ![0, 6].includes(new Date(e.at).getDay()), e.name);
assert.equal(until(friday + 86340000, friday), 'in 23 Std 59 Min');
console.log('phone ok');
