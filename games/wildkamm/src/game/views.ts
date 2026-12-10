// Darstellung von Tieren und Spielfigur mit den Blender-Modellen: Skelett-Animationen, Sattel am Knochen,
// leuchtende Teile. Die Spiellogik kennt nur CreatureModel; hier entsteht es aus dem glTF.
import * as THREE from 'three';
import { SPECIES, type SpeciesId } from '../logic/creatures.ts';
import { Animator, cloneSkinned } from './assets.ts';
import { flatMat, type CreatureModel } from './models.ts';

interface ModelInfo {
  /** Massstab des Modells; ohne Angabe die Grösse der Art (eigene Tiere sind auf Grösse 1 modelliert) */
  scale?: number;
  /** Sitz in Modellkoordinaten (Höhe, vorne) und der Knochen, der ihn trägt */
  seat?: [number, number];
  seatBone?: string;
  /** Breite des Sattels */
  saddleW?: number;
  /** Maul für den Feueratem (Modellmass, wird mit der Grösse multipliziert) */
  mouth?: [number, number, number];
}

const INFO: Record<SpeciesId, ModelInfo> = {
  moosbock: { seat: [1.72, -0.05], seatBone: 'hips', saddleW: 0.95 },
  stelzhuhn: {},
  grathund: {},
  panzerschnecke: {},
  glutmaehne: { seat: [1.68, -0.15], seatBone: 'hips', saddleW: 0.85, mouth: [0, 1.42, 1.85] },
  raptor: { scale: 1, seat: [1.2, 0.1], seatBone: 'hips', saddleW: 0.5 },
  trex: { scale: 1, seat: [3.58, 0.7], seatBone: 'chest', saddleW: 1.5 },
  parasaurolophus: { scale: 1, seat: [2.5, 0.3], seatBone: 'hips', saddleW: 1.0 },
  triceratops: { scale: 1, seat: [2.78, -0.1], seatBone: 'hips', saddleW: 1.45 },
  stegosaurus: { scale: 1, seat: [3.0, 0.35], seatBone: 'hips', saddleW: 1.1 },
  brachiosaurus: { scale: 1, seat: [6.35, 0.3], seatBone: 'chest', saddleW: 2.4 },
  federschlange: { scale: 1, seat: [0.82, 0.45], seatBone: 'chest', saddleW: 0.6 },
  kondor: { scale: 1, seat: [1.56, -0.1], seatBone: 'hips', saddleW: 0.75 },
  jaguargeist: { scale: 1, seat: [1.17, -0.15], seatBone: 'hips', saddleW: 0.6 },
  ahuizotl: { scale: 1 },
  amaru: { scale: 1 }
};

export function modelScale(id: SpeciesId): number {
  return INFO[id].scale ?? SPECIES[id].size;
}

function saddleMesh(w: number, leather: number): THREE.Mesh {
  const g = new THREE.BoxGeometry(w, 0.12 * Math.max(1, w), 0.75 * Math.max(1, w * 0.8));
  const cantle = new THREE.BoxGeometry(w * 0.55, 0.22 * Math.max(1, w), 0.1).translate(0, 0.12, -0.32 * Math.max(1, w * 0.8));
  const strap = new THREE.BoxGeometry(w + 0.06, 0.05, 0.1).translate(0, -0.08, 0);
  const geo = new THREE.BufferGeometry();
  const parts = [g, cantle, strap].map((x) => x.toNonIndexed());
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color(leather);
  const d = new THREE.Color(leather).multiplyScalar(0.6);
  parts.forEach((p, i) => {
    const a = p.getAttribute('position');
    for (let k = 0; k < a.count; k++) {
      pos.push(a.getX(k), a.getY(k), a.getZ(k));
      const cc = i === 2 ? d : c;
      col.push(cc.r, cc.g, cc.b);
    }
  });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, flatMat);
  m.castShadow = true;
  return m;
}

/** Baut ein Tier aus dem Blender-Modell; undefined, wenn es nicht geladen ist */
export function gltfCreature(id: SpeciesId): CreatureModel | undefined {
  const sk = cloneSkinned(id);
  if (!sk) return undefined;
  const info = INFO[id];
  const model = sk.root;
  const root = new THREE.Group();
  root.add(model);
  model.updateMatrixWorld(true);
  let body: THREE.Mesh | undefined;
  let eyes: THREE.Mesh | undefined;
  let mane: THREE.Mesh | undefined;
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const name = (mesh.material as THREE.Material).name;
    if (name.endsWith('_eyes')) eyes = mesh;
    else if (name.endsWith('_mane')) mane = mesh;
    else if (!body) {
      // Eigenes Material pro Tier, damit Zähm- und Brandschimmer nur dieses Tier färben
      mesh.material = (mesh.material as THREE.Material).clone();
      body = mesh;
    }
  });
  if (!body) return undefined;
  const anim = new Animator(model, sk.clips);
  anim.loop('stehen', 1, 0);
  // Zufälliger Startpunkt, damit Herden nicht im Gleichschritt atmen
  anim.mixer.update(Math.random() * 2);

  let saddle: THREE.Mesh | undefined;
  let seatObj: THREE.Object3D | undefined;
  const sp = SPECIES[id];
  if (info.seat && info.seatBone) {
    const bone = model.getObjectByName(info.seatBone);
    if (bone) {
      seatObj = new THREE.Object3D();
      const local = bone.worldToLocal(new THREE.Vector3(0, info.seat[0], info.seat[1]));
      seatObj.position.copy(local);
      // Sattel waagrecht ausrichten: Drehung des Knochens in der Ruhepose aufheben
      const q = new THREE.Quaternion();
      bone.getWorldQuaternion(q);
      seatObj.quaternion.copy(q.invert());
      bone.add(seatObj);
      if (sp.saddle) {
        saddle = saddleMesh(info.saddleW ?? 1, id === 'glutmaehne' ? 0x4a2a1a : 0x7a5838);
        saddle.position.y = -0.04;
        saddle.visible = false;
        seatObj.add(saddle);
      }
    }
  }
  root.scale.setScalar(modelScale(id));
  const mouth = new THREE.Vector3(...(info.mouth ?? [0, 1.4, 1.2]));
  return { root, body, legs: [], eyes, mane, saddle, seat: info.seat?.[0] ?? 1.6, mouth, anim, seatObj };
}

/** Sichtbare Spielfigur für die Ansicht von hinten */
export class Avatar {
  readonly root = new THREE.Group();
  readonly anim: Animator | null = null;
  readonly hand: THREE.Object3D | null = null;
  constructor() {
    const sk = cloneSkinned('spieler');
    if (!sk) return;
    this.root.add(sk.root);
    this.anim = new Animator(sk.root, sk.clips);
    this.anim.loop('stehen', 1, 0);
    this.hand = sk.root.getObjectByName('handR') ?? null;
  }
}
