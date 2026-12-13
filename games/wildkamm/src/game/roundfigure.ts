// Runde Spielfigur: dieselben Gelenke wie die Blockfigur (Beine, Schienbeine, Körper, Kopf, Arme, Unterarme), also
// dieselben Animationen, aber aus weichen Formen (Kapseln, Kugeln, Ringe) statt Würfeln. Eigener Entwurf:
// Wanderer mit Tunika, Stirnband mit Feder, Gurt und Schlafrolle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { attachBody, surfaceX, surfaceZ } from './skinbody.ts';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

type V3 = [number, number, number];

const SKIN = 0xd29c72, SKIN2 = 0xb98260, HAIR = 0x2e1c12;
const LEATHER = 0x4a301c, GOLD = 0xd8b040, TEAL = 0x2c7a7a, RED = 0xb83a2a, ROLL = 0x8a6a4a;

function paint(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const n = geo.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** Kapsel von a nach b (Radius r, optional seitlich gestaucht) */
function capsule(a: V3, b: V3, r: number, color: number, sx = 1, sz = 1): THREE.BufferGeometry {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = Math.max(0.001, A.distanceTo(B) - 2 * r);
  const g = new THREE.CapsuleGeometry(r, len, 5, 14);
  g.scale(sx, 1, sz);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  g.applyQuaternion(q);
  const m = A.add(B).multiplyScalar(0.5);
  g.translate(m.x, m.y, m.z);
  return paint(g, color);
}

function sphere(c: V3, r: V3, color: number, segs = 16, phi?: [number, number], theta?: [number, number]): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, segs, Math.round(segs * 0.75), phi?.[0] ?? 0, phi?.[1] ?? Math.PI * 2, theta?.[0] ?? 0, theta?.[1] ?? Math.PI);
  g.scale(...r);
  g.translate(...c);
  return paint(g, color);
}

function ring(c: V3, rx: number, rz: number, tube: number, color: number, tilt = 0): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(1, tube, 6, 24);
  g.rotateX(Math.PI / 2);
  g.scale(rx, 1, rz);
  g.rotateX(tilt);
  g.translate(...c);
  return paint(g, color);
}

function cyl(c: V3, r: number, h: number, color: number, axis: 'x' | 'y' | 'z' = 'y'): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, h, 14);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  g.translate(...c);
  return paint(g, color);
}

function rbox(c: V3, s: V3, rad: number, color: number): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(s[0], s[1], s[2], 3, rad);
  g.translate(...c);
  return paint(g, color);
}

/** Feder: flache Fahne mit Kiel und farbiger Spitze */
function feather(a: V3, b: V3): THREE.BufferGeometry {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  const m = A.clone().add(B).multiplyScalar(0.5);
  const vane = new THREE.SphereGeometry(1, 10, 8);
  vane.scale(0.006, len * 0.5, 0.032);
  const tip = new THREE.SphereGeometry(1, 8, 6);
  tip.scale(0.007, len * 0.16, 0.026);
  tip.translate(0, len * 0.36, 0);
  const parts = [paint(vane, 0xe8e0c8), paint(tip, RED)];
  const g = mergeGeometries(parts)!;
  g.applyQuaternion(q);
  g.translate(m.x, m.y, m.z);
  return g;
}

/** Formen je Gelenk, in Figurkoordinaten (ungeskaliert, Füsse auf 0, Blick nach +z) */
function partShapes(name: string): THREE.BufferGeometry[] {
  const s = name.endsWith('L') || name.endsWith('L_shin') ? 1 : -1;
  if (name.startsWith('leg') && name.endsWith('_shin'))
    return [
      rbox([s * 0.125, 0.012, 0.045], [0.18, 0.025, 0.3], 0.01, 0x1e1610),
      ring([s * 0.125, 0.3, 0], 0.09, 0.09, 0.011, 0xc8b48a)
    ];
  if (name === 'body')
    return [
      // Saum, Gürtel mit Schnalle, Kragen
      ring([0, 0.82, 0.01], 0.205, 0.15, 0.022, TEAL),
      ring([0, 1.02, 0.012], 0.215, 0.155, 0.03, LEATHER),
      rbox([0, 1.02, 0.17], [0.08, 0.065, 0.03], 0.012, GOLD),
      ring([0, 1.52, 0.01], 0.13, 0.1, 0.03, TEAL),
      // Schultergurt diagonal und Schlafrolle auf dem Rücken
      capsule([0.2, 1.48, 0.1], [-0.17, 1.02, 0.13], 0.025, LEATHER),
      capsule([0.2, 1.48, -0.12], [-0.17, 1.02, -0.14], 0.025, LEATHER),
      capsule([-0.24, 1.35, -0.22], [0.24, 1.35, -0.22], 0.09, ROLL),
      ring([-0.13, 1.35, -0.22], 0.095, 0.095, 0.014, LEATHER, Math.PI / 2).rotateZ(0),
      ring([0.13, 1.35, -0.22], 0.095, 0.095, 0.014, LEATHER, Math.PI / 2)
    ];
  if (name === 'head')
    return [
      // Haar: Kappe über Scheitel und Hinterkopf, Strähnen in der Stirn
      sphere([0, 1.85, -0.005], [0.162, 0.175, 0.17], HAIR, 22, [0, Math.PI * 2], [0, Math.PI * 0.46]),
      sphere([0, 1.815, -0.012], [0.158, 0.175, 0.168], HAIR, 20, [Math.PI, Math.PI], [0, Math.PI * 0.72]),
      // Zopf im Nacken
      capsule([0, 1.8, -0.17], [0, 1.6, -0.2], 0.035, HAIR),
      ring([0, 1.78, -0.172], 0.038, 0.038, 0.012, RED),
      // Ohren, Augen, Brauen, Nase, Lippe, Bemalung: auf die Oberfläche gesetzt (nicht geschätzt), damit nichts schwebt
      sphere([surfaceX(1, 1.8, 0), 1.8, 0], [0.022, 0.04, 0.028], SKIN2, 10),
      sphere([surfaceX(-1, 1.8, 0), 1.8, 0], [0.022, 0.04, 0.028], SKIN2, 10),
      ...[1, -1].flatMap((e) => {
        const ez = surfaceZ(e * 0.055, 1.845);
        return [
          sphere([e * 0.055, 1.845, ez - 0.006], [0.022, 0.014, 0.01], 0xe6dccb, 12),
          sphere([e * 0.055, 1.845, ez + 0.0015], [0.011, 0.012, 0.006], 0x24160e, 10),
          capsule([e * 0.03, 1.876, surfaceZ(e * 0.03, 1.876) - 0.002], [e * 0.085, 1.872, surfaceZ(e * 0.085, 1.872) - 0.002], 0.006, HAIR),
          capsule([e * 0.075, 1.79, surfaceZ(e * 0.075, 1.79) - 0.003], [e * 0.105, 1.79, surfaceZ(e * 0.105, 1.79) - 0.003], 0.006, RED)
        ];
      }),
      sphere([0, 1.8, surfaceZ(0, 1.8) - 0.004], [0.018, 0.03, 0.02], SKIN, 10),
      // Kein gemalter Mund: nur die Lippe als leichte Wölbung, eine Stufe dunkler
      sphere([0, 1.738, surfaceZ(0, 1.738) - 0.006], [0.03, 0.01, 0.01], SKIN2, 10),
      // Stirnband mit Goldperle und Feder
      ring([0, 1.91, 0.0], 0.158, 0.166, 0.018, RED, -0.08),
      sphere([0, 1.915, surfaceZ(0, 1.915) + 0.012], [0.018, 0.018, 0.012], GOLD, 10),
      feather([-0.15, 1.9, -0.07], [-0.2, 2.17, -0.12])
    ];
  if (name.startsWith('arm'))
    return [
      ring([s * 0.333, 1.27, 0], 0.068, 0.068, 0.012, TEAL)
    ];
  if (name.startsWith('hand'))
    return [
      cyl([s * 0.347, 1.03, 0.006], 0.055, 0.09, LEATHER),
      ring([s * 0.347, 1.03, 0.006], 0.057, 0.057, 0.009, GOLD)
    ];
  return [];
}

let mat: THREE.MeshLambertMaterial | null = null;

/**
 * Ersetzt die Würfel der Blockfigur durch runde Formen: Die Gelenke (und damit Animation, Werkzeughand und Sitz
 * beim Reiten) bleiben, nur die sichtbaren Netze tauschen.
 */
export function roundify(parts: Map<string, THREE.Object3D>, pivots: Map<string, V3>): void {
  // Leichtes Eigenleuchten: im Schatten bleibt die Figur lesbar statt schwarz
  mat ??= new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x2a2018 });
  // Durchgehender Körper, der sich an den Gelenken mitbiegt; hier nur noch Zubehör als feste Teile
  const root = parts.get('body')?.parent;
  if (root) attachBody(root, parts, mat);
  for (const [name, obj] of parts) {
    for (const ch of [...obj.children]) if ((ch as THREE.Mesh).isMesh && ch.name !== 'koerper') ch.visible = false;
    const shapes = partShapes(name);
    if (!shapes.length) continue;
    const at = pivots.get(name) ?? [0, 0, 0];
    const g = mergeGeometries(shapes);
    if (!g) continue;
    g.translate(-at[0], -at[1], -at[2]);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    m.name = 'rund';
    obj.add(m);
  }
}
