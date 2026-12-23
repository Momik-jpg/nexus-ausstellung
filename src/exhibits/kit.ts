import * as THREE from 'three';
import type { Materials } from '../world/materials';
import type { BayLight } from './types';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Quader mit leicht gerundeten Kanten: fängt Streiflicht wie echte, gefaste Bauteile */
export function box(w: number, h: number, d: number): THREE.BufferGeometry {
  const r = Math.min(0.018, Math.min(w, h, d) * 0.2);
  return r < 0.003 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 2, r);
}

/** Maserung in echter Grösse (1,2 m je Kachel) entlang der längsten Seite. Ohne das war sie auf Sockeln breitgequetscht. */
export function grain<T extends THREE.BufferGeometry>(geo: T): T {
  geo.computeBoundingBox();
  const s = geo.boundingBox!.getSize(new THREE.Vector3()).toArray(), long = s.indexOf(Math.max(...s));
  const { position: p, normal: n, uv } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)], a = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), face = a.indexOf(Math.max(...a));
    // v läuft mit der Faser; auf der Stirnseite nimmt es die höhere der beiden übrigen Achsen
    const v = face === long ? (long + 1) % 3 : long, u = 3 - face - v;
    uv.setXY(i, q[u] / 1.2 + face * 0.37, q[v] / 1.2);
  }
  return geo;
}

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(mat.userData.holz ? grain(geo) : geo, mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

let contactMat: THREE.MeshBasicMaterial | null = null;
/** Weicher Kontaktschatten als Textur: erdet Objekte auch dort, wo keine Echtzeitschatten laufen */
export function contactShadow(w: number, d: number, strength = 0.55): THREE.Mesh {
  if (!contactMat) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    // Deckende Graustufen statt Transparenz: Die alphaMap liest den Grünkanal, und der blieb bei
    // halbtransparentem Weiss überall hell (harte Kante am Rand des Schattens)
    g.fillStyle = '#000';
    g.fillRect(0, 0, 128, 128);
    const grd = g.createRadialGradient(64, 64, 6, 64, 64, 64);
    grd.addColorStop(0, 'rgb(255,255,255)');
    grd.addColorStop(0.4, 'rgb(150,150,150)');
    grd.addColorStop(0.75, 'rgb(40,40,40)');
    grd.addColorStop(1, 'rgb(0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    // Versatz: liegt sicher über Estrich und Bodenbelägen, ohne in der Tiefe zu flimmern
    contactMat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), contactMat.clone());
  (m.material as THREE.MeshBasicMaterial).opacity = strength;
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.003;
  m.renderOrder = -1;
  return m;
}

/** Sockel aus Beton mit eingelassener Metallplatte */
export function plinth(mats: Materials, w: number, h: number, d: number): THREE.Group {
  const g = new THREE.Group();
  g.add(contactShadow(w * 1.7, d * 1.7, 0.6));
  const base = mesh(box(w, h, d), mats.concreteDark);
  base.position.y = h / 2;
  const top = mesh(box(w - 0.08, 0.03, d - 0.08), mats.metal);
  top.position.y = h + 0.012;
  const shadowGap = mesh(box(w - 0.12, 0.05, d - 0.12), mats.blackMetal, false);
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
  // CPU-Canvas: das Hochladen in eine WebGL-Textur vermeidet so die teure Kopie aus einem GPU-Canvas
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  // Bildschirme werden oft neu gezeichnet: ohne Mipmaps spart jedes Hochladen die ganze Mip-Kette
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return { canvas, ctx, tex };
}

export function emissive(color: THREE.ColorRepresentation, strength: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) });
}

let glowTex: THREE.CanvasTexture | null = null;
/**
 * Weicher Lichtschein als additive Fläche, hell an der Oberkante. Ersetzt ein echtes Flächenlicht dort, wo nur
 * der Schein an Wand oder Boden zählt: kostet einen Zeichenaufruf und ändert die Lichtzahl der Szene nicht.
 */
export function glowPlane(w: number, h: number, color: THREE.ColorRepresentation, strength: number): THREE.Mesh {
  if (!glowTex) {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 128;
    const g = c.getContext('2d')!;
    const img = g.createImageData(64, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
      const v = (1 - y / 127) ** 2.2, e = Math.sin((x / 63) * Math.PI) ** 1.6;
      const k = Math.round(255 * v * e), o = (y * 64 + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = k; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    glowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
    map: glowTex, color: new THREE.Color(color).multiplyScalar(strength), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  m.renderOrder = 4;
  return m;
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

/** Bedienbare Stelle am Objekt: Quader in Raumkoordinaten (Mitte und Masse) */
export interface Spot { at: [number, number, number]; size: [number, number, number]; act(at: THREE.Vector3): void }

/**
 * Bedienen direkt am Objekt. Ausgelöst wird erst beim Loslassen und nur ohne Ziehen: Wer auf dem Objekt ansetzt,
 * um sich umzusehen, startet nichts.
 */
export function touchSpots(root: THREE.Object3D, list: Spot[]) {
  const boxes = list.map((s) => new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...s.at), new THREE.Vector3(...s.size)));
  const inverse = new THREE.Matrix4(), local = new THREE.Ray(), hit = new THREE.Vector3(), at = new THREE.Vector3(), from = new THREE.Vector3();
  let armed = -1;
  const find = (ray: THREE.Raycaster): number => {
    local.copy(ray.ray).applyMatrix4(inverse.copy(root.matrixWorld).invert());
    let best = -1, near = Infinity;
    boxes.forEach((b, i) => {
      if (!local.intersectBox(b, hit)) return;
      const d = hit.distanceToSquared(local.origin);
      if (d < near) { near = d; best = i; at.copy(hit); }
    });
    return best;
  };
  return {
    hover: (ray: THREE.Raycaster) => find(ray) >= 0,
    pointer(ray: THREE.Raycaster, type: 'down' | 'move' | 'up'): boolean {
      if (type === 'down') { armed = find(ray); from.copy(ray.ray.direction); }
      if (type === 'up') {
        const i = armed;
        armed = -1;
        if (i >= 0 && from.angleTo(ray.ray.direction) < 0.008 && find(ray) === i) list[i].act(at);
      }
      return false;
    }
  };
}
