// Prüft das freie Gehen (Taste Z): Wände halten, Türöffnungen lassen durch, Blickwinkel sind umkehrbar. Ausführen: npm test
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { bayAt, lookDir, stateFromDir, walkable, walkLook, walkStep, WALK, type WalkInput } from '../src/core/walk.ts';
import { SPACE, toWorld, type BayPose } from '../src/core/space.ts';

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };

// Dieselbe Anordnung wie in world/hall.ts
const bays: BayPose[] = Array.from({ length: 11 }, (_, i) => ({ side: (i % 2 === 0 ? -1 : 1) as 1 | -1, z: -Math.floor(i / 2) * 14 - (i % 2 === 1 ? 7 : 0) }));
const still: WalkInput = { forward: 0, strafe: 0, turn: 0, run: false };
const go = (pos: THREE.Vector3, yaw: number, input: Partial<WalkInput>, seconds: number, obstacles = []) => {
  const s = { yaw, pitch: 0 };
  for (let i = 0; i < seconds * 60; i++) walkStep(pos, s, { ...still, ...input }, 1 / 60, bays, obstacles);
  return s;
};

t('Vorwärts heisst den Gang hinunter (−z)', () => {
  const p = new THREE.Vector3(0, WALK.eye, 0);
  go(p, 0, { forward: 1 }, 1);
  assert.ok(p.z < -3 && Math.abs(p.x) < 1e-6, `z=${p.z}`);
  assert.equal(p.y, WALK.eye);
});

t('Blickwinkel und Richtung sind umkehrbar', () => {
  for (const [yaw, pitch] of [[0, 0], [1.2, 0.3], [-2.5, -0.6], [Math.PI / 2, 0]]) {
    const s = stateFromDir(lookDir({ yaw, pitch }));
    assert.ok(lookDir(s).distanceTo(lookDir({ yaw, pitch })) < 1e-9);
  }
});

t('Die Korridorwand zwischen zwei Räumen hält, man gleitet an ihr entlang', () => {
  // Zwischen Raum 0 (z 0, links) und Raum 2 (z −14, links) liegt bei z −7 links eine geschlossene Wand
  const p = new THREE.Vector3(-3, WALK.eye, -7);
  go(p, Math.PI / 2, { forward: 1 }, 3); // Blick nach −x
  assert.ok(p.x >= -SPACE.corridorHalf + WALK.radius - 1e-9, `x=${p.x}`);
  const s = { yaw: Math.PI / 2 - 0.3, pitch: 0 };
  const z0 = p.z;
  for (let i = 0; i < 60; i++) walkStep(p, s, { ...still, forward: 1 }, 1 / 60, bays);
  assert.ok(Math.abs(p.z - z0) > 0.3, 'gleitet entlang statt stehen zu bleiben');
});

t('Durch die Türöffnung in einen Raum und bis zur Rückwand', () => {
  const b = bays[0];
  const p = toWorld(b, new THREE.Vector3(0, WALK.eye, 3));
  // Raum 0 liegt links (x < −5): Blick nach −x
  go(p, Math.PI / 2, { forward: 1 }, 6);
  assert.equal(bayAt(p, bays), 0);
  assert.ok(walkable(p, bays));
  assert.ok(p.x >= -(SPACE.corridorHalf + SPACE.bayDepth) + WALK.radius - 1e-9, 'Rückwand hält');
});

t('Nicht durch die Seitenwand eines Raums', () => {
  const p = toWorld(bays[1], new THREE.Vector3(0, WALK.eye, -5));
  assert.equal(bayAt(p, bays), 1);
  const s = go(p, 0, { forward: 1 }, 6);
  assert.equal(bayAt(p, bays), 1, 'bleibt im Raum');
  assert.ok(Math.abs(s.pitch) < 1e-9);
});

t('Sockel eines Exponats wird umgangen', () => {
  const p = new THREE.Vector3(0, WALK.eye, 0);
  go(p, 0, { forward: 1 }, 2, [{ x: 0, z: -3, r: 1 }] as never);
  assert.ok(p.z >= -3 + 1 + WALK.radius - 0.2, `z=${p.z}`);
});

t('Nicht weit vor den Eingang hinaus', () => {
  const p = new THREE.Vector3(0, WALK.eye, 10);
  go(p, Math.PI, { forward: 1, run: true }, 6);
  assert.ok(p.z <= WALK.frontLimit + 1e-9);
});

t('Durchs Portal nur in der Öffnung und draussen nur auf dem Steg', () => {
  assert.ok(!walkable(new THREE.Vector3(4, WALK.eye, SPACE.hallStartZ + 0.4), bays), 'Fassadenwand neben dem Portal');
  assert.ok(walkable(new THREE.Vector3(2, WALK.eye, SPACE.hallStartZ + 0.4), bays), 'im Portal');
  assert.ok(!walkable(new THREE.Vector3(3, WALK.eye, SPACE.hallStartZ + 6), bays), 'Wasserbecken');
  assert.ok(walkable(new THREE.Vector3(0, WALK.eye, SPACE.hallStartZ + 6), bays), 'Steg');
});

t('Steht man ausserhalb (nach einer Kamerafahrt), kommt man wieder hinein', () => {
  const p = new THREE.Vector3(0, 3.5, -200);
  go(p, Math.PI, { forward: 1, run: true }, 30);
  assert.ok(walkable(p, bays));
});

t('Ziehen dreht und begrenzt den Blick nach oben und unten', () => {
  const s = { yaw: 0, pitch: 0 };
  walkLook(s, 100, 0);
  assert.ok(s.yaw < 0, 'nach rechts ziehen dreht nach rechts');
  walkLook(s, 0, -100000);
  assert.equal(s.pitch, WALK.pitchMax);
});

console.log(`${n} Prüfungen bestanden`);
