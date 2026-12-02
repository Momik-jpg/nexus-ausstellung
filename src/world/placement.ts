// Platzprüfung für Infotafel und Pflanzkübel. Eigene Datei ohne weitere Abhängigkeiten, damit sie testbar ist.
import * as THREE from 'three';

/** Prüffunktion: Ist um (x, z) ein Quadrat mit halber Kantenlänge r frei von Bauteilen des Exponats? */
export function freeSpots(ex: { root: THREE.Object3D }): (x: number, z: number, r: number) => boolean {
  ex.root.updateMatrixWorld(true);
  const inv = ex.root.matrixWorld.clone().invert();
  const boxes: THREE.Box3[] = [];
  ex.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const add = (local: THREE.Matrix4 | null) => {
      const bb = m.geometry.boundingBox!.clone();
      if (local) bb.applyMatrix4(local);
      bb.applyMatrix4(m.matrixWorld).applyMatrix4(inv);
      // Flache Bodenflächen und alles über Kopfhöhe stören nicht
      if (bb.max.y - bb.min.y < 0.06 || bb.min.y > 1.7) return;
      boxes.push(bb);
    };
    // Instanzierte Bauteile (z. B. die Pulte im Signal Field) stehen an vielen Stellen: jede Instanz einzeln prüfen
    const im = o as THREE.InstancedMesh;
    if (im.isInstancedMesh) { const mat = new THREE.Matrix4(); for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, mat); add(mat); } }
    else add(null);
  });
  const probe = new THREE.Box3();
  return (x, z, r) => {
    probe.min.set(x - r, 0.05, z - r);
    probe.max.set(x + r, 1.7, z + r);
    return !boxes.some((b) => b.intersectsBox(probe));
  };
}
