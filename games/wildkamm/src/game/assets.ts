// Lädt die Blender-Modelle (public/models/*.glb) und bereitet sie fürs Spiel vor.
// Materialien: Grundfarbe kommt aus den Vertexfarben; leuchtende Teile (Augen, Mähne) werden unbeleuchtet gezeichnet,
// damit sie ihre eigene Farbe zeigen. Fehlt eine Datei, bleibt das alte, einfache Modell im Spiel.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export const CREATURE_MODELS = ['spieler', 'moosbock', 'stelzhuhn', 'grathund', 'panzerschnecke', 'glutmaehne', 'raptor', 'trex', 'parasaurolophus', 'triceratops', 'stegosaurus', 'brachiosaurus', 'federschlange', 'kondor', 'jaguargeist', 'ahuizotl', 'amaru'] as const;
export const PROP_MODELS = ['baum', 'baum2', 'tanne', 'stein', 'erz', 'busch', 'faser', 'gras', 'pyramide', 'ruine', 'farn', 'blattpflanze', 'blumen', 'mais'] as const;

export interface ModelAsset {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
  /** Höhe über Boden (Begrenzungsbox) */
  height: number;
}

const cache = new Map<string, ModelAsset>();
const matCache = new Map<string, THREE.Material>();

function fixMaterial(m: THREE.Material): THREE.Material {
  const key = m.name;
  const hit = matCache.get(key);
  if (hit) return hit;
  const std = m as THREE.MeshStandardMaterial;
  let out: THREE.Material;
  if (std.emissive && (std.emissive.r > 0 || std.emissive.g > 0)) {
    out = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff, fog: true });
    out.toneMapped = false;
    (out as THREE.MeshBasicMaterial).color.setScalar(1.6);
  } else {
    out = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: std.roughness ?? 0.85, metalness: 0, side: THREE.FrontSide });
  }
  out.name = key;
  matCache.set(key, out);
  return out;
}

export function prepare(root: THREE.Object3D, shadows = true) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(fixMaterial) : fixMaterial(mesh.material);
    mesh.castShadow = shadows && !(mesh.material as THREE.Material).name.match(/_(eyes|mane)$/);
    mesh.receiveShadow = shadows;
    // Skinned Meshes bewegen sich über ihre Box hinaus; Box der Ruhepose reicht nicht
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) mesh.frustumCulled = false;
  });
}

export async function loadModels(names: readonly string[], base = './models/'): Promise<Map<string, ModelAsset>> {
  const loader = new GLTFLoader();
  await Promise.all(
    names.map(async (n) => {
      if (cache.has(n)) return;
      try {
        const g = await loader.loadAsync(`${base}${n}.glb`);
        prepare(g.scene);
        const box = new THREE.Box3().setFromObject(g.scene);
        cache.set(n, { scene: g.scene, clips: g.animations, height: box.max.y });
      } catch (err) {
        console.warn('Modell fehlt', n, err);
      }
    })
  );
  return cache;
}

export function getModel(name: string): ModelAsset | undefined {
  return cache.get(name);
}

/** Eigene Kopie mit eigenem Skelett (für Tiere und Spielfigur) */
export function cloneSkinned(name: string): { root: THREE.Object3D; clips: THREE.AnimationClip[] } | undefined {
  const a = cache.get(name);
  if (!a) return undefined;
  return { root: SkeletonUtils.clone(a.scene), clips: a.clips };
}

/** Erste Geometrie eines statischen Modells (für InstancedMesh) */
export function propGeometry(name: string): { geometry: THREE.BufferGeometry; material: THREE.Material } | undefined {
  const a = cache.get(name);
  if (!a) return undefined;
  let found: THREE.Mesh | undefined;
  a.scene.traverse((o) => {
    if (!found && (o as THREE.Mesh).isMesh) found = o as THREE.Mesh;
  });
  if (!found) return undefined;
  const g = found.geometry.clone();
  found.updateWorldMatrix(true, false);
  g.applyMatrix4(found.matrixWorld);
  return { geometry: g, material: found.material as THREE.Material };
}

/** Spielt Animationen mit weichen Übergängen */
export class Animator {
  readonly mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  current = '';
  private oneShot = '';

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const c of clips) this.actions.set(c.name, this.mixer.clipAction(c));
    this.mixer.addEventListener('finished', () => {
      this.oneShot = '';
    });
  }

  has(name: string) {
    return this.actions.has(name);
  }

  /** Dauerschleife wechseln (stehen, gehen, rennen …); timeScale passt die Schrittgeschwindigkeit an */
  loop(name: string, timeScale = 1, fade = 0.25) {
    const a = this.actions.get(name) ?? this.actions.get('stehen');
    if (!a) return;
    a.timeScale = timeScale;
    if (this.current === name || this.oneShot) {
      if (this.current !== name && !this.oneShot) this.current = name;
      return;
    }
    const prev = this.actions.get(this.current);
    a.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(fade).play();
    if (prev && prev !== a) prev.fadeOut(fade);
    this.current = name;
  }

  /** Einmal abspielen (Angriff, Schlag, Sprung), danach zurück zur Schleife */
  once(name: string, timeScale = 1) {
    const a = this.actions.get(name);
    if (!a) return;
    const loopA = this.actions.get(this.current);
    a.reset().setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = false;
    a.timeScale = timeScale;
    a.fadeIn(0.08).play();
    if (loopA) loopA.fadeOut(0.08);
    this.oneShot = name;
    const back = () => {
      this.mixer.removeEventListener('finished', back);
      a.fadeOut(0.2);
      if (loopA) loopA.reset().fadeIn(0.2).play();
    };
    this.mixer.addEventListener('finished', back);
  }

  update(dt: number) {
    this.mixer.update(dt);
  }
}
