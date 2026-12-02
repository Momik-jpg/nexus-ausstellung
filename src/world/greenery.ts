// Pflanzkübel mit Blattpflanzen. Alle Kübel einer Gruppe teilen sich drei Zeichenaufrufe
// (Kübel, Erde, Blätter), egal wie viele es sind.
import * as THREE from 'three';
import { scanMaterial } from './scans';

export interface PlanterSpot {
  x: number; z: number;
  /** Drehung um die Hochachse */
  ry?: number;
  /** Länge des Kübels in Metern */
  length?: number;
  /** Wuchshöhe: 1 = normal */
  growth?: number;
}

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

let leafGeo: THREE.BufferGeometry | null = null;
/** Lanzettförmiges, leicht überhängendes Blatt; Fusspunkt im Ursprung */
function leaf(): THREE.BufferGeometry {
  if (leafGeo) return leafGeo;
  const g = new THREE.PlaneGeometry(0.11, 1, 2, 7);
  g.translate(0, 0.5, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const width = Math.sin(Math.min(1, y * 1.15 + 0.12) * Math.PI) ** 0.7; // schmal am Fuss, breit in der Mitte, spitz oben
    const x = pos.getX(i) * width;
    // Mittelrippe leicht gefaltet, Spitze hängt nach aussen
    pos.setXYZ(i, x, y, y * y * 0.32 + Math.abs(x) * 0.5);
  }
  g.computeVertexNormals();
  leafGeo = g;
  return g;
}

let leafMat: THREE.MeshStandardMaterial | null = null;
let potMat: THREE.MeshStandardMaterial | null = null;
let soilMat: THREE.MeshStandardMaterial | null = null;

const POT_H = 0.5, POT_D = 0.42;

/** Baut alle Kübel einer Gruppe. Koordinaten im System der Elterngruppe, Boden bei y = 0. */
export function buildPlanters(spots: PlanterSpot[], seed = 1): THREE.Group {
  const group = new THREE.Group();
  group.name = 'planters';
  if (!spots.length) return group;
  leafMat ??= new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  potMat ??= scanMaterial('oak', { color: 0xb9a48c, roughness: 0.9, normal: 0.6 });
  soilMat ??= new THREE.MeshStandardMaterial({ color: 0x2a211a, roughness: 1 });
  const r = rng(seed * 7919 + 13);
  const LEAVES = 34;
  const pots = new THREE.InstancedMesh(new THREE.BoxGeometry(1, POT_H, POT_D), potMat, spots.length);
  const soils = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.02, POT_D - 0.06), soilMat, spots.length);
  const leaves = new THREE.InstancedMesh(leaf(), leafMat, spots.length * LEAVES);
  pots.castShadow = pots.receiveShadow = true;
  leaves.castShadow = true;
  leaves.receiveShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const base = new THREE.Matrix4(), c = new THREE.Color();
  spots.forEach((spot, i) => {
    const len = spot.length ?? 0.9, growth = spot.growth ?? 1;
    base.makeRotationY(spot.ry ?? 0).setPosition(spot.x, 0, spot.z);
    pots.setMatrixAt(i, m.copy(base).multiply(new THREE.Matrix4().makeTranslation(0, POT_H / 2, 0)).scale(s.set(len, 1, 1)));
    soils.setMatrixAt(i, m.copy(base).multiply(new THREE.Matrix4().makeTranslation(0, POT_H - 0.005, 0)).scale(s.set(len - 0.06, 1, 1)));
    for (let k = 0; k < LEAVES; k++) {
      // Aussen flacher und kürzer, innen steil und lang: ergibt einen Horst
      const outer = r();
      e.set(0.12 + outer * 0.75, r() * Math.PI * 2, 0, 'YXZ');
      q.setFromEuler(e);
      const h = (0.55 + (1 - outer) * 0.75 + r() * 0.25) * growth;
      s.set(0.8 + r() * 0.9, h, 1);
      p.set((r() - 0.5) * (len - 0.3), POT_H - 0.01, (r() - 0.5) * (POT_D - 0.2));
      leaves.setMatrixAt(i * LEAVES + k, m.copy(base).multiply(new THREE.Matrix4().compose(p, q, s)));
      // Blattgrün mit natürlicher Streuung: jüngere Blätter heller und gelblicher
      c.setHSL(0.27 + r() * 0.08, 0.42 + r() * 0.22, 0.2 + r() * 0.16 + (1 - outer) * 0.04);
      leaves.setColorAt(i * LEAVES + k, c);
    }
  });
  group.add(pots, soils, leaves);
  return group;
}
