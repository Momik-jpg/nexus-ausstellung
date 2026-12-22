// Prüft, dass Kamerafahrten und die freie Kamera keine Wand durchdringen. Ausführen: npm test
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { confineToBay, flightCurve, flightWaypoints, insideBayLocal, insideWorld, SPACE, toLocal, toWorld, type BayPose, fovForAspect } from '../src/core/space.ts';

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };

// Dieselbe Anordnung wie in world/hall.ts
const bays: BayPose[] = Array.from({ length: 12 }, (_, i) => ({ side: (i % 2 === 0 ? -1 : 1) as 1 | -1, z: -Math.floor(i / 2) * 14 - (i % 2 === 1 ? 7 : 0) }));
// Einstiegspositionen der Räume (lokal), aus den Exponaten
const views: [number, number, number][] = [[1.4, 2.3, 1.2], [-2.2, 3.1, 0.8], [3.4, 3.6, 1.6], [-1.2, 2.2, 1.6], [1.6, 1.8, -2.0], [1.4, 2.6, 2.2], [0, 6.2, -2.2], [0, 3.6, -2.0], [0.8, 2.6, 1.0], [2.6, 2.4, 1.8], [0, 1.9, -1.6], [0, 4.0, -1.4]];
const V = (a: [number, number, number]) => new THREE.Vector3(...a);

t('Umrechnung Welt und Raum ist umkehrbar', () => {
  for (const b of bays) {
    const l = new THREE.Vector3(1.5, 2, -4);
    assert.ok(toLocal(b, toWorld(b, l)).distanceTo(l) < 1e-9);
    assert.ok(Math.abs(toWorld(b, l).x) > SPACE.corridorHalf, 'Raum liegt ausserhalb des Korridors');
  }
});
t('Sturz über der Türöffnung gilt als Wand', () => {
  assert.equal(insideBayLocal(new THREE.Vector3(0, 6.2, -0.4)), false);
  assert.equal(insideBayLocal(new THREE.Vector3(0, 2.2, -0.4)), true);
  assert.equal(insideBayLocal(new THREE.Vector3(0, 6.2, -3)), true);
});
t('alle Einstiegspositionen liegen im begehbaren Raum', () => {
  bays.forEach((b, i) => assert.ok(insideWorld(toWorld(b, V(views[i])), bays), `Raum ${i + 1}`));
});
const sampleFlight = (from: THREE.Vector3, to: THREE.Vector3, a: BayPose | null, b: BayPose | null, label: string) => {
  const curve = flightCurve(flightWaypoints(from, to, a, b));
  for (let k = 0; k <= 400; k++) {
    const p = curve.getPoint(k / 400);
    assert.ok(insideWorld(p, bays, 0.2), `${label}: Punkt ${k} (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}) liegt in einer Wand`);
  }
};
t('Fahrten zwischen allen Raumpaaren bleiben im begehbaren Raum', () => {
  bays.forEach((a, i) => bays.forEach((b, j) => {
    if (i !== j) sampleFlight(toWorld(a, V(views[i])), toWorld(b, V(views[j])), a, b, `R${i + 1} → R${j + 1}`);
  }));
});
t('Fahrten aus gedrehten Kamerapositionen tief im Raum bleiben im begehbaren Raum', () => {
  const deep: [number, number, number][] = [[-5.2, 6.8, -9.8], [5.2, 6.8, -9.8], [5.2, 0.8, -3], [-5.2, 3, -1.4], [0, 7, -6]];
  bays.forEach((a, i) => {
    const b = bays[(i + 3) % bays.length], j = (i + 3) % bays.length;
    for (const d of deep) sampleFlight(toWorld(a, V(d)), toWorld(b, V(views[j])), a, b, `tief R${i + 1} → R${j + 1}`);
  });
});
t('Fahrten zwischen Gang und Raum bleiben im begehbaren Raum', () => {
  bays.forEach((b, i) => {
    for (const z of [11, b.z + 3, b.z - 20, -80]) {
      const tour = new THREE.Vector3(0.3, 1.72, Math.max(-80, Math.min(11, z)));
      sampleFlight(tour, toWorld(b, V(views[i])), null, b, `Gang → R${i + 1}`);
      sampleFlight(toWorld(b, V(views[i])), tour, b, null, `R${i + 1} → Gang`);
      sampleFlight(toWorld(b, V([-5, 6.5, -9.5])), tour, b, null, `tief R${i + 1} → Gang`);
    }
  });
});
t('freie Kamera wird vor Wänden, Decke und Boden angehalten', () => {
  const b = bays[3];
  const target = toWorld(b, new THREE.Vector3(0, 1.6, -6.5));
  for (const l of [[9, 2, -6], [-9, 2, -6], [0, 12, -6], [0, -3, -6], [0, 2, -15], [0, 6.5, 3], [4, 7.3, -0.3]] as [number, number, number][]) {
    const pos = toWorld(b, V(l));
    const before = pos.clone();
    assert.equal(confineToBay(b, target, pos), true, l.join(','));
    assert.ok(insideWorld(pos, [b]), `nach Korrektur im Raum: ${l.join(',')}`);
    // Gleiche Blickrichtung: Punkt liegt auf der Strecke Ziel → alte Position
    const dir = before.clone().sub(target).normalize();
    assert.ok(pos.clone().sub(target).normalize().distanceTo(dir) < 1e-6);
  }
  const fine = toWorld(b, new THREE.Vector3(2, 2.4, -3));
  assert.equal(confineToBay(b, target, fine), false);
});
t('Bildwinkel: breite Fenster unverändert, schmale behalten den waagrechten Winkel bis höchstens 80°', () => {
  assert.equal(fovForAspect(50, 16 / 9), 50);
  assert.equal(fovForAspect(50, 3440 / 1440), 50);
  assert.equal(fovForAspect(50, 1.3), 50);
  const horizontal = (fov: number, aspect: number) => 2 * Math.atan(Math.tan((fov * Math.PI) / 360) * aspect);
  const square = fovForAspect(50, 1);
  assert.ok(square > 50 && square < 80);
  assert.ok(Math.abs(horizontal(square, 1) - horizontal(50, 1.3)) < 1e-9, 'waagrechter Winkel bleibt');
  assert.equal(fovForAspect(50, 9 / 16), 80);
  let last = 50;
  for (let a = 1.3; a >= 0.4; a -= 0.01) { const f = fovForAspect(50, a); assert.ok(f >= last - 1e-9 && f - last < 1.5, 'stetig'); last = f; }
  assert.equal(fovForAspect(50, 0), 50);
});
console.log(`${n} Prüfungen bestanden`);
