// Jeder Raum spiegelt sich selbst: ein Rundumbild aus der Mitte des Raums ersetzt für seine Exponate und sein Metall die
// allgemeine Umgebung. Bewegte Figuren bekommen so das Licht ihres Standorts, Messing und Glas zeigen den echten Raum.
import * as THREE from 'three';
import type { Bay } from './hall';
import type { Materials } from './materials';
import { themeFor } from './themes';

/** Kantenlänge der Umgebungsbilder. Überall gleich, sonst übersetzt Three.js jedes Material doppelt */
export const ENV_SIZE = 128;

/** Nimmt das Rundumbild auf und gibt es den Materialien des Raums. Ein Mal je Raum, sobald die Einrichtung steht */
export function reflectRoom(renderer: THREE.WebGLRenderer, scene: THREE.Scene, bay: Bay, mats: Materials): void {
  const root = bay.exhibit!.root, interior = bay.group.getObjectByName('interior')!;
  const [seen, veil] = [root.visible, bay.veil.visible];
  // Das Exponat selbst steht in der Bildmitte und bleibt draussen
  root.visible = bay.veil.visible = false;
  // Nachbarräume entstehen, während sie ausgeblendet sind. Ohne Wände wäre ihr Rundumbild schwarz und bliebe es
  const walls = [bay.group, ...bay.shell], shown = walls.map((o) => o.visible);
  for (const o of walls) o.visible = true;
  // Die Deckenlampen sind im Bild zu klein, um als Licht zu zählen: zwei weiche Leuchtflächen in ihrer Farbe stehen für sie
  const lamps = new THREE.Group(), theme = themeFor(bay.project.id);
  for (const [w, h, y, z, tilt] of [[5, 3.4, 4.3, -5.6, Math.PI / 2], [6, 1.6, 3.7, -0.6, 0.55]]) {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.uplight).multiplyScalar(theme.lamps), side: THREE.DoubleSide, toneMapped: false }));
    lamp.position.set(0, y, z);
    lamp.rotation.x = tilt;
    lamps.add(lamp);
  }
  bay.group.add(lamps);
  lamps.updateWorldMatrix(true, true);
  const pmrem = new THREE.PMREMGenerator(renderer), fresh = renderer.shadowMap.needsUpdate;
  renderer.shadowMap.needsUpdate = false;
  const env = pmrem.fromScene(scene, 0, 0.1, 16, { size: ENV_SIZE, position: bay.group.localToWorld(new THREE.Vector3(0, 1.9, -5.4)) }).texture;
  pmrem.dispose();
  lamps.removeFromParent();
  for (const lamp of lamps.children as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[]) { lamp.geometry.dispose(); lamp.material.dispose(); }
  renderer.shadowMap.needsUpdate = fresh;
  [root.visible, bay.veil.visible] = [seen, veil];
  walls.forEach((o, i) => { o.visible = shown[i]; });

  // Werkstoffe, die auch andere Räume benutzen, bekommen für diesen Raum eine Kopie (gleiche Texturen, gleicher Shader)
  for (const m of Object.values(mats)) if (m instanceof THREE.Material) m.userData.shared = true;
  const copies = new Map<THREE.Material, THREE.Material>();
  const own = (m: THREE.Material): THREE.Material => {
    if (!(m instanceof THREE.MeshStandardMaterial) || m.envMap) return m;
    let c = m;
    if (m.userData.shared) {
      const known = copies.get(m);
      if (known) return known;
      copies.set(m, c = m.clone());
      c.onBeforeCompile = m.onBeforeCompile;
      c.customProgramCacheKey = m.customProgramCacheKey;
    }
    c.envMap = env;
    c.needsUpdate = true;
    return c;
  };
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(own) : own(m.material); });
  interior.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!m?.userData.eigen) return;
    m.envMap = env;
    m.userData.eigen.value = 1;
    m.needsUpdate = true;
  });
}
