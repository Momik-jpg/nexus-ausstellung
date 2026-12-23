// Modelle der Exponate: gebaut mit Sculta und Bob (Quellen und Bauanleitung unter modelle/), gepackt in eine Datei.
// Sie laden vor dem Bau der Halle; fehlt die Datei, liefern alle Funktionen null und die Räume zeigen ihre einfachen Formen.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Materials } from './materials';
import { scanMaterial } from './scans';

/** Materialnamen in den Modellquellen (modelle/_material.sculta) */
type Slot = 'metal' | 'blackMetal' | 'brass' | 'oak' | 'darkOak' | 'plastic' | 'shell' | 'copper' | 'pcb' | 'accent' | 'glow' | 'paper' | 'glass';
export type SlotMaterials = Partial<Record<Slot, THREE.Material>>;

/** Name der Gruppe, z. B. «server/rack» → je Material ein Netz */
let parts: Map<string, { slot: Slot; geometry: THREE.BufferGeometry }[]> | null = null;
let loading: Promise<void> | null = null;

/** Kacheln der Oberflächen in Metern */
const TILE = 1.2;

/**
 * Rechnet die auf 16 Bit gerundeten Punkte in Meter um und legt Textur-Koordinaten an. Die Projektion wählt je Punkt
 * die Hauptrichtung der Normalen. Holz und gebürstetes Metall sind längs gemasert: Die Maserung folgt der längsten Seite.
 */
function unpack(m: THREE.Mesh): THREE.BufferGeometry {
  const src = m.geometry, sp = src.attributes.position, sn = src.attributes.normal, n = sp.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(sp, i).applyMatrix4(m.matrixWorld).toArray(pos, i * 3);
    v.fromBufferAttribute(sn, i).normalize().toArray(nor, i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(src.index);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  const size = g.boundingBox!.getSize(v).toArray();
  for (let i = 0; i < n; i++) {
    const a = [Math.abs(nor[i * 3]), Math.abs(nor[i * 3 + 1]), Math.abs(nor[i * 3 + 2])];
    const drop = a[1] >= a[0] && a[1] >= a[2] ? 1 : a[0] >= a[2] ? 0 : 2;
    const [p, q] = [0, 1, 2].filter((k) => k !== drop);
    const [along, across] = size[p] >= size[q] ? [p, q] : [q, p];
    uv[i * 2] = pos[i * 3 + across] / TILE;
    uv[i * 2 + 1] = pos[i * 3 + along] / TILE;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

async function load(): Promise<void> {
  const res = await fetch(`${import.meta.env.BASE_URL}models/ausstellung.pack`);
  if (!res.ok) throw new Error(`ausstellung.pack: ${res.status}`);
  let data = await res.arrayBuffer();
  // gzip beginnt mit 1f 8b. Hat ein Server die Datei schon entpackt ausgeliefert, liegt hier bereits das GLB.
  if (new DataView(data).getUint16(0) === 0x1f8b) data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const gltf = await new GLTFLoader().parseAsync(data, '');
  gltf.scene.updateMatrixWorld(true);
  const found: NonNullable<typeof parts> = new Map();
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    // Der Lader ersetzt Zeichen in Knotennamen; der ursprüngliche Name steht in userData
    const name = String(m.userData.name ?? m.name), at = name.lastIndexOf('|');
    const key = name.slice(0, at);
    if (!found.has(key)) found.set(key, []);
    found.get(key)!.push({ slot: name.slice(at + 1) as Slot, geometry: unpack(m) });
  });
  parts = found;
}

/** Lädt die Modelle vorab; schlägt nie fehl */
export function preloadModels(): Promise<void> {
  loading ??= load().catch((e) => console.warn('Modelle nicht geladen, einfache Formen als Ersatz', e));
  return loading;
}

let shared: SlotMaterials | null = null;
function materialsFor(mats: Materials, own: SlotMaterials): SlotMaterials {
  if (!shared) {
    shared = {
      metal: mats.metal, blackMetal: mats.blackMetal, brass: mats.brass, darkOak: mats.concreteDark, glass: mats.glass,
      oak: scanMaterial('oak', { roughness: 0.8, normal: 0.6 }),
      plastic: new THREE.MeshStandardMaterial({ color: 0x1d1f23, roughness: 0.5, metalness: 0.05 }),
      shell: new THREE.MeshStandardMaterial({ color: 0xc2bfb7, roughness: 0.42, metalness: 0 }),
      copper: new THREE.MeshStandardMaterial({ color: 0xc87a4e, roughness: 0.28, metalness: 1 }),
      pcb: new THREE.MeshStandardMaterial({ color: 0x0d2a20, roughness: 0.42, metalness: 0.15 }),
      accent: new THREE.MeshStandardMaterial({ color: 0xc9a36a, roughness: 0.4, metalness: 0 }),
      glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.92, 0.78).multiplyScalar(2) }),
      paper: new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.8, metalness: 0 })
    };
    // Für reflectRoom(): Diese Werkstoffe stehen in mehreren Räumen
    for (const m of Object.values(shared)) m.userData.shared = true;
  }
  return { ...shared, ...own };
}

/**
 * Ein Modell als Gruppe, je Material ein Zeichenaufruf. Mit `at` steht es an mehreren Stellen (Instanzen).
 * @param own Eigene Materialien des Raums, meist `accent` und `glow`
 * @returns null, wenn die Modelle nicht geladen sind
 */
export function model(name: string, mats: Materials, own: SlotMaterials = {}, at?: THREE.Matrix4[]): THREE.Group | null {
  const list = parts?.get(name);
  if (!list) return null;
  const use = materialsFor(mats, own);
  const g = new THREE.Group();
  g.name = name;
  for (const p of list) {
    const mat = use[p.slot]!;
    const m = at ? new THREE.InstancedMesh(p.geometry, mat, at.length) : new THREE.Mesh(p.geometry, mat);
    if (at) at.forEach((t, i) => (m as THREE.InstancedMesh).setMatrixAt(i, t));
    // Leuchtendes und Glas wirft keinen Schatten
    m.castShadow = p.slot !== 'glow' && p.slot !== 'glass';
    m.receiveShadow = m.castShadow;
    m.name = p.slot;
    g.add(m);
  }
  return g;
}

/** Kurzform: Modell bauen, hinstellen und einhängen. @returns die Gruppe oder null */
export function place(root: THREE.Object3D, name: string, mats: Materials, own: SlotMaterials, x: number, y: number, z: number, ry = 0, scale = 1): THREE.Group | null {
  const g = model(name, mats, own);
  if (!g) return null;
  g.position.set(x, y, z);
  g.rotation.y = ry;
  g.scale.setScalar(scale);
  root.add(g);
  return g;
}
