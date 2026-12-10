// Low-Poly-Modelle aus Grundkörpern, mit Vertexfarben zu je einer Geometrie zusammengeführt.
// Alles prozedural: keine Fremdmodelle, keine Texturen.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { NodeKind } from '../logic/terrain.ts';
import type { PlaceKind } from '../logic/items.ts';
import { SPECIES, type SpeciesId } from '../logic/creatures.ts';
import { GRID, WALL_H, FOUND_H } from '../logic/building.ts';

export const flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });

/** Färbt eine Geometrie einheitlich ein und verschiebt/dreht sie an ihren Platz */
function part(g: THREE.BufferGeometry, color: number, pos: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute('uv');
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
  geo.applyMatrix4(m);
  const c = new THREE.Color(color);
  const n = geo.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  // Leichte Farbstreuung pro Dreieck, damit Flächen lebendiger wirken
  for (let i = 0; i < n; i += 3) {
    const j = 0.92 + ((i * 7919) % 17) / 100;
    for (let k = 0; k < 3 && i + k < n; k++) {
      arr[(i + k) * 3] = c.r * j;
      arr[(i + k) * 3 + 1] = c.g * j;
      arr[(i + k) * 3 + 2] = c.b * j;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

const merge = (parts: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(parts)!;
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
};

export function nodeGeometry(kind: NodeKind): THREE.BufferGeometry {
  switch (kind) {
    case 'baum':
      return merge([
        part(new THREE.CylinderGeometry(0.22, 0.38, 3.4, 6), 0x5b4129, [0, 1.7, 0]),
        part(new THREE.IcosahedronGeometry(1.9, 0), 0x2f5d34, [0, 4.0, 0], [0.3, 0.2, 0], [1, 0.85, 1]),
        part(new THREE.IcosahedronGeometry(1.4, 0), 0x3b7040, [0.5, 5.1, 0.2], [0.1, 0.8, 0]),
        part(new THREE.IcosahedronGeometry(1.1, 0), 0x356838, [-0.7, 4.6, -0.4])
      ]);
    case 'busch':
      return merge([
        part(new THREE.IcosahedronGeometry(0.85, 0), 0x3f6b35, [0, 0.55, 0], [0, 0, 0], [1.2, 0.8, 1.1]),
        ...[[0.6, 0.8, 0.3], [-0.5, 0.7, 0.4], [0.1, 0.9, -0.6], [-0.3, 1.0, -0.1]].map((p) => part(new THREE.IcosahedronGeometry(0.13, 0), 0x5a2d82, p as [number, number, number]))
      ]);
    case 'faser':
      return merge(
        [0, 1, 2, 3, 4].map((i) => part(new THREE.ConeGeometry(0.12, 1.1, 3), 0x8fae4f, [Math.cos(i * 1.3) * 0.3, 0.5, Math.sin(i * 1.3) * 0.3], [Math.cos(i) * 0.25, 0, Math.sin(i) * 0.25]))
      );
    case 'stein':
      return merge([
        part(new THREE.DodecahedronGeometry(0.95, 0), 0x8a8780, [0, 0.35, 0], [0.4, 0.3, 0], [1.2, 0.75, 1]),
        part(new THREE.DodecahedronGeometry(0.5, 0), 0x77746e, [0.8, 0.2, 0.3], [0.2, 1, 0])
      ]);
    case 'erz':
      return merge([
        part(new THREE.DodecahedronGeometry(1.1, 0), 0x5e5a55, [0, 0.45, 0], [0.4, 0.3, 0], [1.1, 0.85, 1]),
        ...[[0.5, 0.9, 0.4], [-0.6, 0.7, 0.2], [0.1, 1.0, -0.6], [0.7, 0.4, -0.5]].map((p, i) => part(new THREE.OctahedronGeometry(0.28, 0), 0xc87533, p as [number, number, number], [i, i * 2, 0]))
      ]);
  }
}

export interface CreatureModel {
  root: THREE.Group;
  body: THREE.Mesh;
  legs: THREE.Object3D[];
  head?: THREE.Object3D;
  /** Leuchtende Augen, nachts sichtbar */
  eyes?: THREE.Mesh;
  /** Glühende Mähne (Glutmähne), flackert */
  mane?: THREE.Mesh;
  /** Sattel, nur sichtbar, wenn angelegt */
  saddle?: THREE.Mesh;
  /** Höhe des Sattels über dem Boden (in Modellmassen, vor der Skalierung) */
  seat: number;
  /** Maulposition für den Feueratem (Modellmasse) */
  mouth: THREE.Vector3;
  /** Block-Modelle: Animationen der Teile */
  anim?: import('./voxel.ts').AnimLike;
  /** Block-Modelle: Sitzpunkt am Rumpf, bewegt sich mit dem Tier */
  seatObj?: THREE.Object3D;
}

/** Glühmaterial: leuchtet auch nachts, ohne echte Lichtquelle */
export const emberMat = new THREE.MeshStandardMaterial({ color: 0xff7a2a, emissive: 0xff4a10, emissiveIntensity: 1.6, flatShading: true, roughness: 0.6 });

export function creatureModel(id: SpeciesId): CreatureModel {
  const sp = SPECIES[id];
  const root = new THREE.Group();
  const legs: THREE.Object3D[] = [];
  const leg = (x: number, z: number, len: number, w: number, color: number) => {
    const pivot = new THREE.Object3D();
    pivot.position.set(x, len, z);
    const m = new THREE.Mesh(part(new THREE.BoxGeometry(w, len, w), color, [0, -len / 2, 0]), flatMat);
    m.castShadow = true;
    pivot.add(m);
    root.add(pivot);
    legs.push(pivot);
  };
  let geo: THREE.BufferGeometry;
  let head: THREE.Object3D | undefined;
  let eyes: THREE.Mesh | undefined;
  let mane: THREE.Mesh | undefined;
  let seat = 1.6;
  let mouth = new THREE.Vector3(0, 1.4, 1.2);
  switch (id) {
    case 'moosbock':
      geo = merge([
        part(new THREE.BoxGeometry(1.0, 0.8, 1.8), sp.color, [0, 1.2, 0]),
        part(new THREE.IcosahedronGeometry(0.55, 0), 0x4f7a37, [0, 1.65, -0.2], [0, 0, 0], [1.3, 0.6, 2]),
        part(new THREE.BoxGeometry(0.5, 0.5, 0.7), 0x5d6a3d, [0, 1.6, 1.1]),
        part(new THREE.TorusGeometry(0.3, 0.07, 4, 8, Math.PI), 0xd9cfb0, [0.25, 1.95, 1.0], [0, Math.PI / 2, 0]),
        part(new THREE.TorusGeometry(0.3, 0.07, 4, 8, Math.PI), 0xd9cfb0, [-0.25, 1.95, 1.0], [0, Math.PI / 2, 0])
      ]);
      for (const [x, z] of [[0.35, 0.7], [-0.35, 0.7], [0.35, -0.7], [-0.35, -0.7]]) leg(x, z, 0.85, 0.22, 0x46502e);
      seat = 1.9;
      break;
    case 'stelzhuhn': {
      geo = merge([
        part(new THREE.IcosahedronGeometry(0.42, 0), sp.color, [0, 1.35, 0], [0, 0, 0], [1, 0.9, 1.3]),
        part(new THREE.CylinderGeometry(0.07, 0.1, 0.6, 5), sp.color, [0, 1.75, 0.35], [0.5, 0, 0]),
        part(new THREE.ConeGeometry(0.25, 0.5, 4), 0x8c5a3c, [0, 1.45, -0.55], [-1.2, 0, 0])
      ]);
      const h = new THREE.Group();
      h.position.set(0, 2.05, 0.5);
      h.add(new THREE.Mesh(merge([part(new THREE.IcosahedronGeometry(0.16, 0), sp.color), part(new THREE.ConeGeometry(0.06, 0.25, 4), 0xe0a030, [0, 0, 0.2], [Math.PI / 2, 0, 0])]), flatMat));
      root.add(h);
      head = h;
      leg(0.15, 0, 1.0, 0.06, 0xe0a030);
      leg(-0.15, 0, 1.0, 0.06, 0xe0a030);
      break;
    }
    case 'grathund':
      geo = merge([
        part(new THREE.BoxGeometry(0.6, 0.55, 1.5), sp.color, [0, 0.9, 0]),
        part(new THREE.BoxGeometry(0.45, 0.4, 0.6), 0x3a3e48, [0, 1.05, 0.95]),
        part(new THREE.BoxGeometry(0.3, 0.2, 0.4), 0x2e3139, [0, 0.95, 1.35]),
        part(new THREE.ConeGeometry(0.06, 0.6, 3), 0x3a3e48, [0, 0.95, -1.0], [-1.2, 0, 0]),
        ...[-0.5, -0.15, 0.2, 0.5].map((z) => part(new THREE.ConeGeometry(0.1, 0.4, 3), 0x7c8597, [0, 1.3, z]))
      ]);
      eyes = new THREE.Mesh(merge([part(new THREE.BoxGeometry(0.07, 0.05, 0.02), 0xffffff, [0.12, 1.12, 1.26]), part(new THREE.BoxGeometry(0.07, 0.05, 0.02), 0xffffff, [-0.12, 1.12, 1.26])]), new THREE.MeshBasicMaterial({ color: 0xffb347 }));
      root.add(eyes);
      for (const [x, z] of [[0.22, 0.55], [-0.22, 0.55], [0.22, -0.55], [-0.22, -0.55]]) leg(x, z, 0.65, 0.14, 0x2e3139);
      break;
    case 'panzerschnecke':
      geo = merge([
        part(new THREE.BoxGeometry(0.8, 0.35, 2.0), 0xb09a78, [0, 0.18, 0.1]),
        part(new THREE.IcosahedronGeometry(0.8, 1), sp.color, [0, 0.85, -0.2], [0.3, 0, 0], [0.8, 1, 1]),
        part(new THREE.TorusGeometry(0.4, 0.12, 4, 10), 0x7a5038, [0.36, 0.9, -0.2], [0, Math.PI / 2, 0]),
        part(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 4), 0xb09a78, [0.12, 0.55, 1.0], [-0.4, 0, 0]),
        part(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 4), 0xb09a78, [-0.12, 0.55, 1.0], [-0.4, 0, 0])
      ]);
      break;
    case 'glutmaehne': {
      // Grosse Katze mit dunklem, rissigem Fell und einer Mähne aus Glut. Eigene Gestalt, keine Vorlage.
      geo = merge([
        part(new THREE.BoxGeometry(0.85, 0.75, 2.1), sp.color, [0, 1.15, -0.1]),
        part(new THREE.BoxGeometry(0.8, 0.6, 0.7), 0x5a2818, [0, 1.25, -1.0]),
        part(new THREE.BoxGeometry(0.62, 0.55, 0.7), 0x7a3b22, [0, 1.55, 1.15]),
        part(new THREE.BoxGeometry(0.42, 0.3, 0.38), 0x4a2016, [0, 1.42, 1.62]),
        part(new THREE.ConeGeometry(0.1, 0.28, 3), 0x3a1a10, [0.22, 1.92, 1.0], [-0.3, 0, 0.2]),
        part(new THREE.ConeGeometry(0.1, 0.28, 3), 0x3a1a10, [-0.22, 1.92, 1.0], [-0.3, 0, -0.2]),
        part(new THREE.CylinderGeometry(0.06, 0.1, 1.3, 5), sp.color, [0, 1.35, -1.75], [-0.9, 0, 0]),
        // Glutrisse an den Flanken
        part(new THREE.BoxGeometry(0.02, 0.08, 1.2), 0xd0501a, [0.43, 1.2, -0.1]),
        part(new THREE.BoxGeometry(0.02, 0.08, 1.2), 0xd0501a, [-0.43, 1.2, -0.1])
      ]);
      const flames: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        flames.push(part(new THREE.ConeGeometry(0.13, 0.65, 4), 0xffffff, [Math.cos(a) * 0.38, 1.6 + Math.sin(a) * 0.38, 0.7 - Math.abs(Math.sin(a)) * 0.08], [Math.sin(a) * 1.2 - 0.4, 0, -Math.cos(a) * 1.2]));
      }
      flames.push(part(new THREE.ConeGeometry(0.14, 0.5, 4), 0xffffff, [0, 1.95, -2.35], [-0.4, 0, 0]));
      mane = new THREE.Mesh(merge(flames), emberMat);
      root.add(mane);
      eyes = new THREE.Mesh(merge([part(new THREE.BoxGeometry(0.08, 0.05, 0.02), 0xffffff, [0.16, 1.66, 1.51]), part(new THREE.BoxGeometry(0.08, 0.05, 0.02), 0xffffff, [-0.16, 1.66, 1.51])]), new THREE.MeshBasicMaterial({ color: 0xffd15a }));
      root.add(eyes);
      for (const [x, z] of [[0.3, 0.7], [-0.3, 0.7], [0.3, -0.8], [-0.3, -0.8]]) leg(x, z, 0.8, 0.22, 0x4a2016);
      seat = 1.7;
      mouth = new THREE.Vector3(0, 1.42, 1.85);
      break;
    }
    default:
      // Ersatz, falls ein Blender-Modell nicht geladen werden konnte
      geo = merge([part(new THREE.BoxGeometry(0.6, 0.6, 1.4), sp.color, [0, 0.9, 0]), part(new THREE.BoxGeometry(0.35, 0.35, 0.5), sp.color, [0, 1.2, 0.85]), part(new THREE.ConeGeometry(0.15, 0.9, 5), sp.color, [0, 0.95, -1.05], [-Math.PI / 2, 0, 0])]);
      for (const [x, z] of [[0.2, 0.15], [-0.2, 0.15]]) leg(x, z, 0.65, 0.16, sp.color);
      seat = 1.25;
  }
  const body = new THREE.Mesh(geo, flatMat.clone());
  body.castShadow = true;
  root.add(body);
  let saddle: THREE.Mesh | undefined;
  if (sp.saddle) {
    const sx = id === 'glutmaehne' ? 0.9 : 1.05;
    saddle = new THREE.Mesh(merge([
      part(new THREE.BoxGeometry(sx, 0.14, 0.8), id === 'glutmaehne' ? 0x4a2a1a : 0x7a5838, [0, seat - 0.05, 0]),
      part(new THREE.BoxGeometry(0.5, 0.22, 0.12), 0x5b4129, [0, seat + 0.08, -0.38]),
      part(new THREE.BoxGeometry(0.05, 0.6, 0.1), 0x3a2a1a, [sx / 2, seat - 0.4, 0]),
      part(new THREE.BoxGeometry(0.05, 0.6, 0.1), 0x3a2a1a, [-sx / 2, seat - 0.4, 0])
    ]), flatMat);
    saddle.visible = false;
    root.add(saddle);
  }
  root.scale.setScalar(sp.size);
  return { root, body, legs, head, eyes, mane, saddle, seat, mouth };
}

const WOOD = 0x8a6440;
const WOOD_DARK = 0x6b4b2f;

export function structureGeometry(kind: PlaceKind): THREE.BufferGeometry {
  const planks = (w: number, h: number, d: number, alongX: boolean, n: number) =>
    Array.from({ length: n }, (_, i) => {
      const t = (i + 0.5) / n - 0.5;
      return part(new THREE.BoxGeometry(alongX ? w / n - 0.04 : w, h, alongX ? d : d / n - 0.04), i % 2 ? WOOD : WOOD_DARK, alongX ? [t * w, 0, 0] : [0, 0, t * d]);
    });
  switch (kind) {
    case 'fundament':
      return merge([part(new THREE.BoxGeometry(GRID, FOUND_H, GRID), 0x6e6a62, [0, -0.05, 0]), ...planks(GRID - 0.1, 0.08, GRID - 0.1, true, 6).map((g) => g.translate(0, FOUND_H / 2, 0))]);
    case 'wand':
      return merge([...planks(GRID, WALL_H, 0.2, true, 8), part(new THREE.BoxGeometry(GRID, 0.18, 0.28), WOOD_DARK, [0, WALL_H / 2 - 0.4, 0]), part(new THREE.BoxGeometry(GRID, 0.18, 0.28), WOOD_DARK, [0, -WALL_H / 2 + 0.4, 0])]);
    case 'tuerrahmen':
      return merge([
        part(new THREE.BoxGeometry(1.3, WALL_H, 0.2), WOOD, [-GRID / 2 + 0.65, 0, 0]),
        part(new THREE.BoxGeometry(1.3, WALL_H, 0.2), WOOD, [GRID / 2 - 0.65, 0, 0]),
        part(new THREE.BoxGeometry(1.4, 0.9, 0.2), WOOD_DARK, [0, WALL_H / 2 - 0.45, 0])
      ]);
    case 'decke':
      return merge(planks(GRID, 0.2, GRID, false, 6));
    case 'zaun':
      return merge(Array.from({ length: 7 }, (_, i) => [
        part(new THREE.CylinderGeometry(0.15, 0.17, 2.1, 5), i % 2 ? WOOD : WOOD_DARK, [-GRID / 2 + 0.3 + i * 0.57, -0.15, 0]),
        part(new THREE.ConeGeometry(0.15, 0.4, 5), WOOD_DARK, [-GRID / 2 + 0.3 + i * 0.57, 1.1, 0])
      ]).flat());
    case 'lagerfeuer':
      return merge([
        ...Array.from({ length: 8 }, (_, i) => part(new THREE.DodecahedronGeometry(0.2, 0), 0x77746e, [Math.cos(i * 0.785) * 0.65, 0.1, Math.sin(i * 0.785) * 0.65])),
        part(new THREE.CylinderGeometry(0.08, 0.08, 1.0, 5), WOOD_DARK, [0, 0.3, 0], [0.9, 0, 0.5]),
        part(new THREE.CylinderGeometry(0.08, 0.08, 1.0, 5), WOOD_DARK, [0, 0.3, 0], [0.9, 2.1, 0.5]),
        part(new THREE.CylinderGeometry(0.08, 0.08, 1.0, 5), WOOD_DARK, [0, 0.3, 0], [0.9, 4.2, 0.5])
      ]);
    case 'werkbank':
      return merge([
        part(new THREE.BoxGeometry(1.8, 0.12, 0.9), WOOD, [0, 0.9, 0]),
        ...[[0.8, 0.4], [-0.8, 0.4], [0.8, -0.4], [-0.8, -0.4]].map(([x, z]) => part(new THREE.BoxGeometry(0.1, 0.9, 0.1), WOOD_DARK, [x, 0.45, z])),
        part(new THREE.BoxGeometry(0.4, 0.2, 0.2), 0x8a8780, [0.5, 1.06, 0]),
        part(new THREE.BoxGeometry(0.05, 0.05, 0.5), 0x5b4129, [-0.3, 0.99, 0.1], [0, 0.4, 0])
      ]);
    case 'schmelzofen':
      return merge([
        part(new THREE.BoxGeometry(1.4, 1.3, 1.4), 0x7d776d, [0, 0.65, 0]),
        part(new THREE.CylinderGeometry(0.3, 0.45, 1.0, 6), 0x6a655d, [0, 1.8, 0]),
        part(new THREE.BoxGeometry(0.6, 0.5, 0.05), 0xff7a2a, [0, 0.5, 0.71])
      ]);
    case 'truhe':
      return merge([part(new THREE.BoxGeometry(1.1, 0.6, 0.7), WOOD, [0, 0.3, 0]), part(new THREE.BoxGeometry(1.14, 0.18, 0.74), WOOD_DARK, [0, 0.66, 0]), part(new THREE.BoxGeometry(0.16, 0.16, 0.05), 0xc87533, [0, 0.55, 0.37])]);
    case 'schlafmatte':
      return merge([part(new THREE.BoxGeometry(1.0, 0.12, 2.1), 0x7a8f5a, [0, 0.06, 0]), part(new THREE.BoxGeometry(0.8, 0.16, 0.4), 0xc9b48a, [0, 0.16, -0.75])]);
     default:
      // Neuere Bauteile gibt es nur im Blockstil (blockStructure)
      return part(new THREE.BoxGeometry(GRID, 0.2, GRID), WOOD, [0, 0, 0]);
  }
}

/** Handgehaltenes Werkzeug für die Ich-Ansicht */
export function toolModel(kind: 'axt' | 'hacke' | 'waffe' | 'knueppel' | 'blasrohr', metal: boolean): THREE.Mesh {
  if (kind === 'blasrohr') return new THREE.Mesh(merge([part(new THREE.CylinderGeometry(0.025, 0.03, 1.1, 6), 0xa08a5a, [0, 0.2, 0]), part(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 6), WOOD_DARK, [0, -0.3, 0])]), flatMat);
  const head = metal ? 0xc87533 : 0x8a8780;
  const parts = [part(new THREE.CylinderGeometry(0.03, 0.035, 0.75, 5), WOOD_DARK, [0, 0, 0])];
  if (kind === 'axt') parts.push(part(new THREE.BoxGeometry(0.06, 0.2, 0.22), head, [0, 0.3, 0.1]));
  if (kind === 'hacke') parts.push(part(new THREE.ConeGeometry(0.05, 0.45, 4), head, [0, 0.32, 0], [0, 0, Math.PI / 2]));
  if (kind === 'knueppel') parts.push(part(new THREE.CylinderGeometry(0.09, 0.05, 0.35, 6), WOOD, [0, 0.42, 0]));
  if (kind === 'waffe') parts.push(part(new THREE.ConeGeometry(0.05, 0.25, 4), 0x2a2a2e, [0, 0.5, 0]));
  return new THREE.Mesh(merge(parts), flatMat);
}
