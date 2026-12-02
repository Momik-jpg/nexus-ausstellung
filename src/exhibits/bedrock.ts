// Lädt Bedrock-/GeckoLib-Geometrie (format_version 1.12) samt Animationen direkt in Three.js.
// Konventionen wie beim Bedrock-Import von Blockbench: X-Achse gespiegelt, Rotationen X und Y negiert,
// Euler-Reihenfolge ZYX. 16 Pixel entsprechen einer Einheit.
//
// Unterstützt: Knochenhierarchie mit Pivots, Würfel mit eigener Drehung und inflate, UV je Fläche,
// Animationen mit Rotations- und Positionsschlüsseln als Zahlen, lineare Interpolation.
// Nicht unterstützt (wird beim Laden gemeldet und übersprungen, niemals ausgeführt): Molang-Ausdrücke,
// andere Easing-Kurven, Skalierungsspuren, Effekte.
import * as THREE from 'three';

const S = 1 / 16;
const RAD = Math.PI / 180;

type Vec3 = [number, number, number];
interface FaceUV { uv: [number, number]; uv_size: [number, number] }
interface GeoCube { origin: Vec3; size: Vec3; pivot?: Vec3; rotation?: Vec3; uv?: Record<string, FaceUV>; inflate?: number }
interface GeoBone { name: string; parent?: string; pivot?: Vec3; rotation?: Vec3; cubes?: GeoCube[] }
interface GeoFile { 'minecraft:geometry': { description: { texture_width: number; texture_height: number }; bones: GeoBone[] }[] }
interface Key { t: number; v: Vec3 }
interface Track { rotation?: Key[]; position?: Key[] }
interface Clip { length: number; loop: boolean; tracks: Map<string, Track> }

export interface RigBone { name: string; group: THREE.Group; parent: RigBone | null; restPos: THREE.Vector3; restRot: THREE.Euler }

export interface BedrockRig {
  root: THREE.Group;
  material: THREE.MeshStandardMaterial;
  bones: RigBone[];
  clips: string[];
  cubeCount: number;
  /** Anzahl Würfel je Knochen (ohne Kinder) */
  cubesOf(bone: string): number;
  /** Inhalte der Dateien, die der Loader nicht darstellt (leer = alles unterstützt) */
  unsupported: string[];
  /** Laufender Clip */
  readonly current: string | null;
  /** Zeit im laufenden Clip in Sekunden */
  readonly time: number;
  paused: boolean;
  info(name: string): { length: number; loop: boolean } | null;
  play(name: string): void;
  /** Springt im laufenden Clip an eine Stelle (Zeitleiste) */
  seek(t: number): void;
  update(dt: number): void;
}

// Reihenfolge der Flächengruppen in BoxGeometry: +x, -x, +y, -y, +z, -z
const FACE_ORDER = ['east', 'west', 'up', 'down', 'south', 'north'];

function cubeGeometry(size: Vec3, uv: Record<string, FaceUV> | undefined, tw: number, th: number, inflate: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry((size[0] + inflate * 2) * S, (size[1] + inflate * 2) * S, (size[2] + inflate * 2) * S);
  const attr = geo.attributes.uv as THREE.BufferAttribute;
  FACE_ORDER.forEach((face, f) => {
    const u = uv?.[face];
    const base = f * 4;
    if (!u) { for (let k = 0; k < 4; k++) attr.setXY(base + k, 0, 0); return; }
    const u0 = u.uv[0] / tw, v0 = 1 - u.uv[1] / th;
    const u1 = (u.uv[0] + u.uv_size[0]) / tw, v1 = 1 - (u.uv[1] + u.uv_size[1]) / th;
    // Eckpunkte je Fläche: oben links, oben rechts, unten links, unten rechts
    attr.setXY(base, u0, v0);
    attr.setXY(base + 1, u1, v0);
    attr.setXY(base + 2, u0, v1);
    attr.setXY(base + 3, u1, v1);
  });
  attr.needsUpdate = true;
  return geo;
}

const flipPos = (p: Vec3 | undefined): THREE.Vector3 => new THREE.Vector3(-(p?.[0] ?? 0), p?.[1] ?? 0, p?.[2] ?? 0);
const flipRot = (r: Vec3 | undefined): THREE.Euler => new THREE.Euler(-(r?.[0] ?? 0) * RAD, -(r?.[1] ?? 0) * RAD, (r?.[2] ?? 0) * RAD, 'ZYX');

export function parseKeys(src: unknown, kind: 'rotation' | 'position', issues: Set<string>): Key[] | undefined {
  if (!src) return undefined;
  // Zeichenketten in Schlüsseln wären Molang-Ausdrücke: Sie werden nie ausgewertet, nur gemeldet
  if (typeof src === 'string') { issues.add('Molang-Ausdruck'); return undefined; }
  const conv = (v: Vec3): Vec3 => (kind === 'rotation' ? [-v[0], -v[1], v[2]] : [-v[0], v[1], v[2]]);
  if (Array.isArray(src)) return [{ t: 0, v: conv(src as Vec3) }];
  const keys: Key[] = [];
  for (const [t, k] of Object.entries(src as Record<string, unknown>)) {
    const vec = Array.isArray(k) ? (k as Vec3) : ((k as { vector?: Vec3; post?: Vec3 }).vector ?? (k as { post?: Vec3 }).post);
    const easing = Array.isArray(k) ? undefined : (k as { easing?: string; lerp_mode?: string }).easing ?? (k as { lerp_mode?: string }).lerp_mode;
    if (easing && easing !== 'linear') issues.add(`Easing «${String(easing).slice(0, 24)}» (linear dargestellt)`);
    if (vec && vec.every((x) => typeof x === 'number')) keys.push({ t: Number(t), v: conv(vec) });
    else issues.add('Molang-Ausdruck');
  }
  return keys.sort((a, b) => a.t - b.t);
}

function sample(keys: Key[], t: number, out: Vec3): Vec3 {
  if (t <= keys[0].t) { out[0] = keys[0].v[0]; out[1] = keys[0].v[1]; out[2] = keys[0].v[2]; return out; }
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i];
    if (t <= b.t) {
      const a = keys[i - 1];
      const k = (t - a.t) / Math.max(1e-6, b.t - a.t);
      for (let j = 0; j < 3; j++) out[j] = a.v[j] + (b.v[j] - a.v[j]) * k;
      return out;
    }
  }
  const l = keys[keys.length - 1].v;
  out[0] = l[0]; out[1] = l[1]; out[2] = l[2];
  return out;
}

export async function loadBedrock(geoUrl: string, textureUrl: string, animUrl: string): Promise<BedrockRig> {
  const [geoFile, animFile, texture] = await Promise.all([
    fetch(geoUrl).then((r) => { if (!r.ok) throw new Error(geoUrl); return r.json() as Promise<GeoFile>; }),
    fetch(animUrl).then((r) => { if (!r.ok) throw new Error(animUrl); return r.json() as Promise<{ animations: Record<string, { animation_length?: number; loop?: boolean | string; bones?: Record<string, Record<string, unknown>> }> }>; }),
    new THREE.TextureLoader().loadAsync(textureUrl)
  ]);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;

  const geo = geoFile['minecraft:geometry'][0];
  const tw = geo.description.texture_width, th = geo.description.texture_height;
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.72, metalness: 0.05, alphaTest: 0.5, side: THREE.DoubleSide, envMapIntensity: 0.6 });

  const root = new THREE.Group();
  const byName = new Map<string, RigBone>();
  const pivots = new Map<string, THREE.Vector3>();
  let cubeCount = 0;
  for (const b of geo.bones) pivots.set(b.name, flipPos(b.pivot));
  for (const b of geo.bones) {
    const g = new THREE.Group();
    g.name = b.name;
    const P = pivots.get(b.name)!;
    const parentP = b.parent ? pivots.get(b.parent)! : new THREE.Vector3();
    g.position.copy(P).sub(parentP).multiplyScalar(S);
    g.rotation.copy(flipRot(b.rotation));
    for (const c of b.cubes ?? []) {
      const from = new THREE.Vector3(-(c.origin[0] + c.size[0]), c.origin[1], c.origin[2]);
      const center = from.clone().add(new THREE.Vector3(c.size[0] / 2, c.size[1] / 2, c.size[2] / 2));
      const m = new THREE.Mesh(cubeGeometry(c.size, c.uv, tw, th, c.inflate ?? 0), material);
      m.castShadow = true;
      m.receiveShadow = true;
      cubeCount++;
      if (c.rotation) {
        const cp = flipPos(c.pivot);
        const pg = new THREE.Group();
        pg.position.copy(cp).sub(P).multiplyScalar(S);
        pg.rotation.copy(flipRot(c.rotation));
        m.position.copy(center).sub(cp).multiplyScalar(S);
        pg.add(m);
        g.add(pg);
      } else {
        m.position.copy(center).sub(P).multiplyScalar(S);
        g.add(m);
      }
    }
    byName.set(b.name, { name: b.name, group: g, parent: null, restPos: g.position.clone(), restRot: g.rotation.clone() });
  }
  for (const b of geo.bones) {
    const node = byName.get(b.name)!;
    const parent = b.parent ? byName.get(b.parent) ?? null : null;
    node.parent = parent;
    (parent ? parent.group : root).add(node.group);
  }

  const clips = new Map<string, Clip>();
  const issues = new Set<string>();
  const cubesByBone = new Map(geo.bones.map((b) => [b.name, b.cubes?.length ?? 0]));
  for (const [full, a] of Object.entries(animFile.animations)) {
    const tracks = new Map<string, Track>();
    for (const [bone, ch] of Object.entries(a.bones ?? {})) {
      tracks.set(bone, { rotation: parseKeys(ch.rotation, 'rotation', issues), position: parseKeys(ch.position, 'position', issues) });
      if (ch.scale !== undefined) issues.add('Skalierungsspur');
    }
    clips.set(full.split('.').pop()!, { length: a.animation_length ?? 1, loop: a.loop === true, tracks });
  }

  const bones = [...byName.values()];
  let current: Clip | null = null;
  let currentName: string | null = null;
  let time = 0;
  let paused = false;
  const tmp: Vec3 = [0, 0, 0];
  const reset = () => bones.forEach((b) => { b.group.position.copy(b.restPos); b.group.rotation.copy(b.restRot); });

  return {
    root,
    material,
    bones,
    clips: [...clips.keys()],
    cubeCount,
    cubesOf: (bone) => cubesByBone.get(bone) ?? 0,
    unsupported: [...issues],
    get current() { return currentName; },
    get time() { return current ? Math.min(time % (current.loop ? current.length : current.length + 0.6), current.length) : 0; },
    get paused() { return paused; },
    set paused(v: boolean) { paused = v; },
    info(name) { const c = clips.get(name); return c ? { length: c.length, loop: c.loop } : null; },
    play(name) {
      current = clips.get(name) ?? null;
      currentName = current ? name : null;
      time = 0;
      reset();
    },
    seek(t) { if (current) time = THREE.MathUtils.clamp(t, 0, current.length); },
    update(dt) {
      if (!current) return;
      if (!paused) time += dt;
      // Nicht schleifende Clips (Angriff) nach einer kurzen Pause wiederholen, damit die Demo sichtbar bleibt
      const span = current.loop ? current.length : current.length + 0.6;
      const t = time % span;
      const ct = Math.min(t, current.length);
      for (const b of bones) {
        const tr = current.tracks.get(b.name);
        b.group.position.copy(b.restPos);
        b.group.rotation.copy(b.restRot);
        if (!tr) continue;
        if (tr.rotation?.length) {
          sample(tr.rotation, ct, tmp);
          b.group.rotation.set(b.restRot.x + tmp[0] * RAD, b.restRot.y + tmp[1] * RAD, b.restRot.z + tmp[2] * RAD, 'ZYX');
        }
        if (tr.position?.length) {
          sample(tr.position, ct, tmp);
          b.group.position.set(b.restPos.x + tmp[0] * S, b.restPos.y + tmp[1] * S, b.restPos.z + tmp[2] * S);
        }
      }
    }
  };
}
