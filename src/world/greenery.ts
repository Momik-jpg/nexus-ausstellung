// Pflanzkübel mit Pflanzen. Die Pflanzen sind gescannte 3D-Modelle von Poly Haven (CC0):
// Calathea orbifolia und ein Farn, je in mehreren Wuchsformen. Sie laden im Hintergrund;
// fehlt ein Modell, wachsen ersatzweise einfache gezeichnete Blätter.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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

/** Eine Wuchsform eines Pflanzenmodells */
interface Variant { species: number; geometry: THREE.BufferGeometry; material: THREE.Material; height: number; radius: number }

const MODELS = ['calathea_orbifolia_01', 'fern_02'];
let plants: Promise<Variant[]> | null = null;
function loadPlants(): Promise<Variant[]> {
  plants ??= Promise.all(MODELS.map((name, species) =>
    new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/plants/${name}/${name}.gltf`).then((gltf) => {
      const out: Variant[] = [];
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        // Die Wuchsformen liegen im Modell nebeneinander; jede Geometrie ist um ihren eigenen Fusspunkt gebaut
        m.geometry.computeBoundingBox();
        const bb = m.geometry.boundingBox!;
        const mat = m.material as THREE.MeshStandardMaterial;
        mat.envMapIntensity = 0.7;
        out.push({ species, geometry: m.geometry, material: mat, height: bb.max.y, radius: Math.max(bb.max.x, -bb.min.x, bb.max.z, -bb.min.z) });
      });
      return out;
    })
  )).then((sets) => sets.flat());
  return plants;
}

/** Lädt die Pflanzenmodelle vorab; schlägt nie fehl (ohne Modelle wachsen die gezeichneten Ersatzblätter) */
export function preloadPlants(): Promise<void> {
  return loadPlants().then(() => undefined, () => undefined);
}

let leafGeo: THREE.BufferGeometry | null = null;
/** Ersatzblatt, falls die Modelle nicht laden: lanzettförmig, leicht überhängend */
function leaf(): THREE.BufferGeometry {
  if (leafGeo) return leafGeo;
  const g = new THREE.PlaneGeometry(0.11, 1, 2, 7);
  g.translate(0, 0.5, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const width = Math.sin(Math.min(1, y * 1.15 + 0.12) * Math.PI) ** 0.7;
    const x = pos.getX(i) * width;
    pos.setXYZ(i, x, y, y * y * 0.32 + Math.abs(x) * 0.5);
  }
  g.computeVertexNormals();
  leafGeo = g;
  return g;
}

let potMat: THREE.MeshStandardMaterial | null = null;
let soilMat: THREE.MeshStandardMaterial | null = null;

const POT_H = 0.5, POT_D = 0.42;

/** Baut alle Kübel einer Gruppe. Koordinaten im System der Elterngruppe, Boden bei y = 0. */
export function buildPlanters(spots: PlanterSpot[], seed = 1): THREE.Group {
  const group = new THREE.Group();
  group.name = 'planters';
  if (!spots.length) return group;
  potMat ??= scanMaterial('oak', { color: 0xb9a48c, roughness: 0.9, normal: 0.6 });
  soilMat ??= new THREE.MeshStandardMaterial({ color: 0x2a211a, roughness: 1 });
  const pots = new THREE.InstancedMesh(new THREE.BoxGeometry(1, POT_H, POT_D), potMat, spots.length);
  const soils = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.02, POT_D - 0.06), soilMat, spots.length);
  pots.castShadow = pots.receiveShadow = true;
  const m = new THREE.Matrix4(), s = new THREE.Vector3();
  const bases = spots.map((spot) => new THREE.Matrix4().makeRotationY(spot.ry ?? 0).setPosition(spot.x, 0, spot.z));
  spots.forEach((spot, i) => {
    const len = spot.length ?? 0.9;
    pots.setMatrixAt(i, m.copy(bases[i]).multiply(new THREE.Matrix4().makeTranslation(0, POT_H / 2, 0)).scale(s.set(len, 1, 1)));
    soils.setMatrixAt(i, m.copy(bases[i]).multiply(new THREE.Matrix4().makeTranslation(0, POT_H - 0.005, 0)).scale(s.set(len - 0.06, 1, 1)));
  });
  group.add(pots, soils);
  // Die Pflanzen liegen in einer eigenen Gruppe: So lassen sie sich unabhängig von den Kübeln ein- und ausblenden
  const plantGroup = new THREE.Group();
  plantGroup.name = 'plants';
  group.add(plantGroup);
  group.userData.plants = plantGroup;

  loadPlants().then((variants) => {
    const r = rng(seed * 7919 + 13);
    const placed: THREE.Matrix4[][] = variants.map(() => []);
    const q = new THREE.Quaternion(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    spots.forEach((spot, i) => {
      const len = spot.length ?? 0.9, growth = spot.growth ?? 1;
      // Je Kübel eine Hauptart, dazwischen einzelne Pflanzen der anderen Art
      const main = r() < 0.55 ? 0 : 1;
      // Wenige, dafür grössere Pflanzen: Die Modelle machten 85 % aller Dreiecke der Szene aus
      const n = Math.max(2, Math.round(len / 0.55));
      for (let k = 0; k < n; k++) {
        const species = r() < 0.8 ? main : 1 - main;
        const pool = variants.map((v, idx) => ({ v, idx })).filter((x) => x.v.species === species);
        if (!pool.length) continue;
        const pick = pool[Math.floor(r() * pool.length)];
        // Zielhöhe 45 bis 80 cm über der Erde; die Scans sind kleiner und werden entsprechend skaliert
        const target = (0.55 + r() * 0.35) * growth;
        const scale = THREE.MathUtils.clamp(target / pick.v.height, 1, 3.2);
        p.set((k + 0.5) / n * (len - 0.2) - (len - 0.2) / 2 + (r() - 0.5) * 0.08, POT_H - 0.02, (r() - 0.5) * 0.1);
        q.setFromAxisAngle(up, r() * Math.PI * 2);
        placed[pick.idx].push(new THREE.Matrix4().copy(bases[i]).multiply(new THREE.Matrix4().compose(p, q, s.setScalar(scale))));
      }
    });
    variants.forEach((v, idx) => {
      if (!placed[idx].length) return;
      const im = new THREE.InstancedMesh(v.geometry, v.material, placed[idx].length);
      placed[idx].forEach((mat, k) => im.setMatrixAt(k, mat));
      // Pflanzen werfen keinen Echtzeitschatten: Das spart einen ganzen Durchgang über alle Blätter
      im.receiveShadow = true;
      plantGroup.add(im);
    });
  }).catch((err) => {
    console.warn('Pflanzenmodelle nicht geladen, einfache Blätter als Ersatz', err);
    const r = rng(seed * 7919 + 13);
    const LEAVES = 34;
    const leaves = new THREE.InstancedMesh(leaf(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, side: THREE.DoubleSide }), spots.length * LEAVES);
    const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), c = new THREE.Color();
    spots.forEach((spot, i) => {
      const len = spot.length ?? 0.9, growth = spot.growth ?? 1;
      for (let k = 0; k < LEAVES; k++) {
        const outer = r();
        e.set(0.12 + outer * 0.75, r() * Math.PI * 2, 0, 'YXZ');
        q.setFromEuler(e);
        s.set(0.8 + r() * 0.9, (0.55 + (1 - outer) * 0.75 + r() * 0.25) * growth, 1);
        p.set((r() - 0.5) * (len - 0.3), POT_H - 0.01, (r() - 0.5) * (POT_D - 0.2));
        leaves.setMatrixAt(i * LEAVES + k, m.copy(bases[i]).multiply(new THREE.Matrix4().compose(p, q, s)));
        leaves.setColorAt(i * LEAVES + k, c.setHSL(0.27 + r() * 0.08, 0.42 + r() * 0.22, 0.2 + r() * 0.16));
      }
    });
    leaves.castShadow = false;
    plantGroup.add(leaves);
  });
  return group;
}

/**
 * Wuchs der Pflanzen einer Kübelgruppe: 0 = nicht gezeichnet, 1 = volle Höhe. Dazwischen wachsen sie aus der Erde.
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
  plants.position.y = (POT_H - 0.02) * (1 - g);
}
