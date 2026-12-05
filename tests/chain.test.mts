// Transformationskette: Weg durch die Hierarchie und Winkel gegenüber der Bindepose.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { chainOf, chainRotation, chainVerdict } from '../src/exhibits/chain.ts';

let n = 0;
const check = (name: string, fn: () => void) => { fn(); n++; console.log(`  ok  ${name}`); };
const rot = (axis: [number, number, number], deg: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis), deg * Math.PI / 180);
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-3, `${a} statt ${b}`);
const I = () => new THREE.Quaternion();

check('Weg führt von der Wurzel zum Knochen', () => {
  //            0
  //          1   2
  //          3
  assert.deepEqual(chainOf([-1, 0, 0, 1], 3), [0, 1, 3]);
  assert.deepEqual(chainOf([-1, 0, 0, 1], 2), [0, 2]);
  assert.deepEqual(chainOf([-1, 0, 0, 1], 0), [0]);
});
check('ungültiger Knochen und Ring in den Daten enden', () => {
  assert.deepEqual(chainOf([-1, 0], 5), []);
  assert.ok(chainOf([1, 0], 0).length <= 3);
});
check('ein Knochen: eigene Drehung ist die ganze Drehung, nichts geerbt', () => {
  const r = chainRotation([{ rest: I(), now: rot([1, 0, 0], 30) }]);
  near(r.own[0], 30); near(r.total, 30); near(r.inherited, 0);
});
check('gleiche Achse: Drehungen von Eltern und Kind addieren sich', () => {
  const r = chainRotation([{ rest: I(), now: rot([1, 0, 0], 30) }, { rest: I(), now: rot([1, 0, 0], 25) }]);
  near(r.own[0], 30); near(r.own[1], 25); near(r.total, 55); near(r.inherited, 30);
});
check('Gegendrehung des Kindes hebt die geerbte Drehung auf', () => {
  const r = chainRotation([{ rest: I(), now: rot([0, 1, 0], 40) }, { rest: I(), now: rot([0, 1, 0], -40) }]);
  near(r.total, 0); near(r.inherited, 40);
});
check('ruhender Knochen an bewegtem Elternknochen erbt dessen Drehung', () => {
  const rest = rot([0, 0, 1], 15);
  const r = chainRotation([{ rest: I(), now: rot([1, 0, 0], 20) }, { rest, now: rest.clone() }]);
  near(r.own[1], 0); near(r.total, 20); near(r.inherited, 20);
});
check('Ruhedrehungen zählen nicht als Bewegung', () => {
  const a = rot([1, 0, 0], 70), b = rot([0, 1, 0], -35);
  const r = chainRotation([{ rest: a, now: a.clone() }, { rest: b, now: b.clone() }]);
  near(r.total, 0); near(r.inherited, 0); near(r.own[0], 0);
});

check('Urteil nennt, was die eigene Drehung an der geerbten ändert', () => {
  assert.match(chainVerdict(20, 20, 0), /selbst nicht/);
  assert.match(chainVerdict(0, 16.5, 16.5), /ganz auf/);
  assert.match(chainVerdict(10, 30, 20), /gleicht einen Teil/);
  assert.match(chainVerdict(55, 30, 25), /kommt zur geerbten dazu/);
  assert.match(chainVerdict(30, 30, 12), /nur die Richtung/);
});

console.log(`chain: ${n} Prüfungen bestanden`);
