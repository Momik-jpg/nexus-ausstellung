// Prüft die Platzprüfung der Raumausstattung. Ausführen: npm test
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { freeSpots, plantGrowthAt, veilOpacity } from '../src/world/placement.ts';

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };

t('jede Instanz eines InstancedMesh wird einzeln geprüft', () => {
  const root = new THREE.Group();
  const desks = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.7, 0.7), new THREE.MeshBasicMaterial(), 2);
  desks.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-3, 0.35, -4));
  desks.setMatrixAt(1, new THREE.Matrix4().makeTranslation(3, 0.35, -4));
  root.add(desks);
  const free = freeSpots({ root });
  // Früher galt nur ein Kasten im Ursprung: Die Mitte war fälschlich belegt, die Pulte fälschlich frei
  assert.equal(free(0, 0, 0.5), true, 'Ursprung ist frei');
  assert.equal(free(-3, -4, 0.5), false, 'linkes Pult belegt');
  assert.equal(free(3, -4, 0.5), false, 'rechtes Pult belegt');
  assert.equal(free(0, -4, 0.5), true, 'Gang zwischen den Pulten frei');
});
t('flache Bodenflächen und Bauteile über Kopfhöhe stören nicht', () => {
  const root = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.02, 10), new THREE.MeshBasicMaterial());
  const truss = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 0.2), new THREE.MeshBasicMaterial());
  truss.position.y = 3;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  plinth.position.set(2, 0.5, -5);
  root.add(floor, truss, plinth);
  const free = freeSpots({ root });
  assert.equal(free(0, 0, 0.5), true);
  assert.equal(free(2, -5, 0.5), false);
});
t('verschobene und gedrehte Elterngruppen werden mitgerechnet', () => {
  const root = new THREE.Group();
  const holder = new THREE.Group();
  holder.position.set(0, 0, -6);
  holder.rotation.y = Math.PI / 2;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 0.4), new THREE.MeshBasicMaterial());
  bar.position.y = 0.5;
  holder.add(bar);
  root.add(holder);
  const free = freeSpots({ root });
  // Nach der Drehung liegt der Balken längs der Z-Achse
  assert.equal(free(0, -4.5, 0.3), false);
  assert.equal(free(1.5, -6, 0.3), true);
});
t('Gangpflanzen: wachsen stetig mit der Nähe, ohne Sprung zwischen zwei Schritten', () => {
  assert.equal(plantGrowthAt(60), 0);
  assert.equal(plantGrowthAt(46), 0);
  assert.equal(plantGrowthAt(37), 1);
  assert.equal(plantGrowthAt(0), 1);
  let last = 0;
  // 5 cm je Schritt entspricht einem Bild bei zügigem Gehen
  for (let d = 46; d >= 37; d -= 0.05) {
    const g = plantGrowthAt(d);
    assert.ok(g >= last - 1e-12, 'wächst nie zurück');
    assert.ok(g - last < 0.012, `kein Sprung bei ${d.toFixed(2)} m`);
    last = g;
  }
});
t('Türschleier: deckt ganz, bevor der Rauminhalt abschaltet, und ist aus der Nähe weg', () => {
  for (const radius of [20, 23, 26, 32]) {
    assert.equal(veilOpacity(radius, radius), 1, 'am Abschaltabstand deckend');
    assert.equal(veilOpacity(radius - 1.2, radius), 1);
    assert.equal(veilOpacity(12.5, radius), 0, 'Raum direkt neben dem Gang ist frei');
    let last = 0;
    for (let d = 0; d <= radius + 5; d += 0.05) { const v = veilOpacity(d, radius); assert.ok(v >= last && v - last < 0.03, 'stetig'); last = v; }
  }
});
console.log(`${n} Prüfungen bestanden`);
