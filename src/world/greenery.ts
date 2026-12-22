// Pflanztröge im Gang: Standorte und Wuchs. Die Tröge selbst (Eichenstäbe, Messing, Pflanzen, Wandleuchte) sind
// vorab gebaut und beleuchtet, siehe modelle/raeume/halle.mjs; geladen werden sie in interior.ts.
import * as THREE from 'three';

export interface PlanterSpot {
  x: number; z: number;
  /** Drehung um die Hochachse; der Trog steht mit dem Rücken an der Wand und schaut nach +z */
  ry: number;
  /** Welcher der beiden Tröge */
  kind: number;
}

export const spotMatrix = (s: PlanterSpot): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(s.ry).setPosition(s.x, 0, s.z);

/** Höhe der Erde im Trog */
const SOIL = 0.49;

/**
 * Wuchs der Pflanzen einer Troggruppe: 0 = nicht gezeichnet, 1 = volle Höhe. Dazwischen wachsen sie aus der Erde.
 * Ersetzt hartes Ein- und Ausblenden ferner Pflanzen: kein Sprung im Bild, keine Transparenz, kein weiterer Shader.
 */
export function setPlantGrowth(planters: THREE.Group, growth: number): void {
  const plants = planters.userData.plants as THREE.Group | undefined;
  if (!plants) return;
  const g = THREE.MathUtils.clamp(growth, 0, 1);
  plants.visible = g > 0.01;
  if (plants.scale.y === g) return;
  // Um die Erdoberfläche skalieren, nicht um den Boden
  plants.scale.y = g;
  plants.position.y = SOIL * (1 - g);
}
