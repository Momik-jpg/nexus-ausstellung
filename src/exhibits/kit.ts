import * as THREE from 'three';
import type { Materials } from '../world/materials';
import type { BayLight } from './types';

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** Sockel aus Beton mit eingelassener Metallplatte */
export function plinth(mats: Materials, w: number, h: number, d: number): THREE.Group {
  const g = new THREE.Group();
  const base = mesh(new THREE.BoxGeometry(w, h, d), mats.concreteDark);
  base.position.y = h / 2;
  const top = mesh(new THREE.BoxGeometry(w - 0.08, 0.03, d - 0.08), mats.metal);
  top.position.y = h + 0.012;
  const shadowGap = mesh(new THREE.BoxGeometry(w - 0.12, 0.05, d - 0.12), mats.blackMetal, false);
  shadowGap.position.y = 0.025;
  g.add(base, top, shadowGap);
  return g;
}

export function light(pos: [number, number, number], target: [number, number, number], color: THREE.ColorRepresentation, intensity: number, angle = 0.62): BayLight {
  return { pos: new THREE.Vector3(...pos), target: new THREE.Vector3(...target), color, intensity, angle };
}

/** Zeichenfläche als Textur (für Displays im Raum) */
export function canvasScreen(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { canvas, ctx, tex };
}

export function emissive(color: THREE.ColorRepresentation, strength: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) });
}

export const damp = (a: number, b: number, lambda: number, dt: number) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-lambda * dt));

/** Raycast gegen eine lokale Ebene y = h im Koordinatensystem von `space` */
export function hitPlaneY(ray: THREE.Raycaster, space: THREE.Object3D, h: number): THREE.Vector3 | null {
  const n = new THREE.Vector3(0, 1, 0).transformDirection(space.matrixWorld);
  const p = space.localToWorld(new THREE.Vector3(0, h, 0));
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, p);
  const out = new THREE.Vector3();
  if (!ray.ray.intersectPlane(plane, out)) return null;
  return space.worldToLocal(out);
}
