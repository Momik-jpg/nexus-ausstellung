// Pflanztröge, Sitzinseln und Vitrine im Gang: Standorte und Wuchs. Die Stücke selbst sind vorab gebaut und
// beleuchtet, siehe modelle/raeume/halle.mjs und inseln.mjs; geladen werden sie in interior.ts.
import * as THREE from 'three';
import { SPACE } from '../core/space';
import type { Obstacle } from '../core/walk';

export interface PlanterSpot {
  x: number; z: number;
  /** Drehung um die Hochachse; der Trog steht mit dem Rücken an der Wand und schaut nach +z */
  ry: number;
  /** Welches Stück: Stelle in HALL_PACKS ohne die Halle selbst */
  kind: number;
}

/** Dateien der Halle: Ausbau, zwei Pflanztröge, Rundbank, Sitzgruppe, Vitrine (Reihenfolge wie STUECKE in modelle/raeume/halle.mjs) */
export const HALL_PACKS = ['halle', 'trog1', 'trog2', 'insel1', 'insel2', 'vitrine'];

/**
 * Sitzinseln in der Mitte zwischen zwei Bodenmarken, abwechselnd Rundbank mit Pflanzen und Sitzgruppe mit Teppich.
 * Sie stehen neben dem Läufer und neben den Kamerafahrten in die Räume; vor den ersten beiden Räumen bleibt der Blick frei.
 */
export const ISLANDS: readonly PlanterSpot[] = Array.from({ length: 9 }, (_, k) => k + 1)
  .map((i) => ({ x: (i % 4 < 2 ? 1 : -1) * 2.95, z: -7 * i - 3.5, ry: 0, kind: i % 2 ? 2 : 3 }));

/** Sperrflächen fürs freie Gehen: Inseln und Vitrine, je Stück ein bis drei Kreise */
export const HALL_OBSTACLES: readonly Obstacle[] = [
  ...ISLANDS.flatMap((s) => s.kind === 2 ? [{ x: s.x, z: s.z, r: 0.8 }] : [-0.6, 0, 0.6].map((d) => ({ x: s.x + 0.1, z: s.z + d, r: 0.45 }))),
  ...[-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4].map((x) => ({ x, z: SPACE.hallEndZ + 0.4, r: 0.3 }))
];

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
