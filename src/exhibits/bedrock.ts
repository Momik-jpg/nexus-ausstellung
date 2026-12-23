// Lädt Bedrock-/GeckoLib-Geometrie (format_version 1.12) samt Animationen direkt in Three.js.
// Konventionen wie beim Bedrock-Import von Blockbench: X-Achse gespiegelt, Rotationen X und Y negiert,
// Euler-Reihenfolge ZYX. 16 Pixel entsprechen einer Einheit.
//
// Unterstützt: Knochenhierarchie mit Pivots, Würfel mit eigener Drehung und inflate, UV je Fläche,
// Animationen mit Rotations-, Positions- und Skalierungsschlüsseln als Zahlen, lineare Interpolation.
// Nicht unterstützt (wird beim Laden gemeldet und übersprungen, niemals ausgeführt): Molang-Ausdrücke,
// andere Easing-Kurven, Effekte.
import * as THREE from 'three';

const S = 1 / 16;
const RAD = Math.PI / 180;

type Vec3 = [number, number, number];
interface FaceUV { uv: [number, number]; uv_size: [number, number] }
interface GeoCube { origin: Vec3; size: Vec3; pivot?: Vec3; rotation?: Vec3; uv?: Record<string, FaceUV>; inflate?: number }
interface GeoBone { name: string; parent?: string; pivot?: Vec3; rotation?: Vec3; cubes?: GeoCube[] }
interface Key { t: number; v: Vec3 }
interface Track { rotation?: Key[]; position?: Key[]; scale?: Key[] }
interface Clip { length: number; loop: boolean; tracks: Map<string, Track> }

export interface RigBone {
  name: string; group: THREE.Group; parent: RigBone | null; restPos: THREE.Vector3; restRot: THREE.Euler;
  /** Stelle in der Knochenliste */
  index: number;
  /** Kindknochen als Stellen in der Knochenliste */
  children: number[];
  /** Hierarchiestufe: 0 = Wurzel */
  depth: number;
  /** Drehpunkt und Ruhedrehung, wie sie in der Geometriedatei stehen (Pixel, Grad) */
  pivot: Vec3;
  rotation: Vec3;
  /** Würfel, die direkt an diesem Knochen hängen (ohne die seiner Kindknochen) */
  meshes: THREE.Mesh[];
  /** Richtung der Explosionsansicht im Raum des Elternknochens */
  explode: THREE.Vector3;
}

export interface ClipInfo {
  length: number; loop: boolean;
  /** Kleinster Abstand zwischen zwei Schlüsselbildern: ein Einzelbildschritt */
  step: number;
  /** Knochen mit mindestens einer Spur */
  animated: string[];
  rotationKeys: number; positionKeys: number;
}

export interface BedrockRig {
  root: THREE.Group;
  material: THREE.MeshStandardMaterial;
  bones: RigBone[];
  clips: string[];
  cubeCount: number;
  /** Grösse der Textur laut Geometriedatei in Pixeln */
  textureSize: [number, number];
  /** Anzahl Würfel je Knochen (ohne Kinder) */
  cubesOf(bone: string): number;
  /** Inhalte der Dateien, die der Loader nicht darstellt (leer = alles unterstützt) */
  unsupported: string[];
  /** Laufender Clip */
  readonly current: string | null;
  /** Zeit im laufenden Clip in Sekunden */
  readonly time: number;
  paused: boolean;
  /** Explosionsansicht: 0 = zusammengebaut, 1 = Teile weit auseinander */
  explode: number;
  info(name: string): ClipInfo | null;
  /** Zeiten der Schlüsselbilder eines Knochens in einem Clip */
  keyTimes(clip: string, bone: string): { rotation: number[]; position: number[] };
  /** Startet einen Clip; null stellt die Bindepose ohne Animation her */
  play(name: string | null): void;
  /** Springt im laufenden Clip an eine Stelle (Zeitleiste) */
  seek(t: number): void;
  /** Hält an und geht um ganze Einzelbilder vor oder zurück */
  step(frames: number): void;
  /**
   * Was die Animation im Moment zur Ruhelage eines Knochens hinzufügt, in den Einheiten der Datei
   * (Grad, Pixel). Gilt für den Stand nach dem letzten update().
   */
  pose(index: number): { rotation: Vec3; position: Vec3 };
  update(dt: number): void;
}

export interface GeoFile { 'minecraft:geometry': { description: { texture_width: number; texture_height: number }; bones: GeoBone[] }[] }
export interface AnimFile { animations: Record<string, { animation_length?: number; loop?: boolean | string; bones?: Record<string, Record<string, unknown>> }> }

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

export function parseKeys(src: unknown, kind: 'rotation' | 'position' | 'scale', issues: Set<string>): Key[] | undefined {
  if (!src) return undefined;
  // Zeichenketten in Schlüsseln wären Molang-Ausdrücke: Sie werden nie ausgewertet, nur gemeldet
  if (typeof src === 'string') { issues.add('Molang-Ausdruck'); return undefined; }
  const conv = (v: Vec3): Vec3 => (kind === 'scale' ? [...v] : kind === 'rotation' ? [-v[0], -v[1], v[2]] : [-v[0], v[1], v[2]]);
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

export type LoadedRig = BedrockRig & { files: { geo: GeoFile; anim: AnimFile } };
const getJSON = <T>(url: string) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json() as Promise<T>; });
async function pixels(url: string): Promise<THREE.Texture> {
  const texture = await new THREE.TextureLoader().loadAsync(url);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const skin = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, roughness: 0.72, metalness: 0.05, alphaTest: 0.5, side: THREE.DoubleSide, envMapIntensity: 0.6 });

export async function loadBedrock(geoUrl: string, textureUrl: string, animUrl: string): Promise<LoadedRig> {
  const [geo, anim, texture] = await Promise.all([getJSON<GeoFile>(geoUrl), getJSON<AnimFile>(animUrl), pixels(textureUrl)]);
  return Object.assign(buildRig(geo, anim, skin(texture)), { files: { geo, anim } });
}

/** Kreatur aus einer gemeinsamen Datei (modelle/mobs.mjs), mit Leuchtmaske, falls es eine gibt */
export async function loadMob(base: string, glow: boolean): Promise<LoadedRig> {
  const [files, texture, mask] = await Promise.all([getJSON<{ geo: GeoFile; anim: AnimFile }>(`${base}.json`), pixels(`${base}.png`), glow ? pixels(`${base}_glow.png`) : null]);
  const material = skin(texture);
  if (mask) { material.emissiveMap = mask; material.emissive.set(0xffffff); }
  return Object.assign(buildRig(files.geo, files.anim, material), { files });
}

/** Baut das Modell aus bereits gelesenen Dateien. Ohne Netz und ohne Textur nutzbar (Tests, Vergleichsmodell). */
export function buildRig(geoFile: GeoFile, animFile: AnimFile, material: THREE.MeshStandardMaterial): BedrockRig {
  const geo = geoFile['minecraft:geometry'][0];
  const tw = geo.description.texture_width, th = geo.description.texture_height;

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
    const meshes: THREE.Mesh[] = [];
    for (const c of b.cubes ?? []) {
      const from = new THREE.Vector3(-(c.origin[0] + c.size[0]), c.origin[1], c.origin[2]);
      const center = from.clone().add(new THREE.Vector3(c.size[0] / 2, c.size[1] / 2, c.size[2] / 2));
      const m = new THREE.Mesh(cubeGeometry(c.size, c.uv, tw, th, c.inflate ?? 0), material);
      m.castShadow = true;
      m.receiveShadow = true;
      meshes.push(m);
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
    byName.set(b.name, {
      name: b.name, group: g, parent: null, restPos: g.position.clone(), restRot: g.rotation.clone(),
      index: byName.size, children: [], depth: 0, pivot: [...(b.pivot ?? [0, 0, 0])] as Vec3, rotation: [...(b.rotation ?? [0, 0, 0])] as Vec3,
      meshes, explode: new THREE.Vector3()
    });
  }
  for (const b of geo.bones) {
    const node = byName.get(b.name)!;
    const parent = b.parent ? byName.get(b.parent) ?? null : null;
    node.parent = parent;
    parent?.children.push(node.index);
    (parent ? parent.group : root).add(node.group);
  }
  for (const node of byName.values()) { let d = 0; for (let p = node.parent; p; p = p.parent) d++; node.depth = d; }

  // Explosionsansicht: Jeder Knochen rückt vom Schwerpunkt des Modells weg (in der Höhe: vom untersten Teil),
  // und zwar so weit, wie der Mittelpunkt seiner eigenen Würfel davon entfernt ist. Knochen ohne Würfel folgen ihrem Elternknochen.
  root.updateMatrixWorld(true);
  {
    const v = new THREE.Vector3(), all = new THREE.Vector3();
    const centers = new Map<RigBone, THREE.Vector3>();
    let count = 0;
    for (const node of byName.values()) {
      if (!node.meshes.length) continue;
      const c = new THREE.Vector3();
      for (const m of node.meshes) { c.add(m.getWorldPosition(v)); all.add(v); count++; }
      centers.set(node, c.divideScalar(node.meshes.length));
    }
    if (count) all.divideScalar(count);
    // Bezugspunkt in der Höhe ist das unterste Teil: So rückt nichts nach unten in den Boden
    for (const c of centers.values()) all.y = Math.min(all.y, c.y);
    const offset = (n: RigBone | null): THREE.Vector3 => {
      for (let p = n; p; p = p.parent) { const c = centers.get(p); if (c) return c.clone().sub(all); }
      return new THREE.Vector3();
    };
    const q = new THREE.Quaternion();
    for (const node of byName.values()) {
      node.explode.copy(offset(node)).sub(offset(node.parent));
      if (node.parent) node.explode.applyQuaternion(node.parent.group.getWorldQuaternion(q).invert());
    }
  }

  const clips = new Map<string, Clip>();
  const issues = new Set<string>();
  const cubesByBone = new Map(geo.bones.map((b) => [b.name, b.cubes?.length ?? 0]));
  for (const [full, a] of Object.entries(animFile.animations)) {
    const tracks = new Map<string, Track>();
    for (const [bone, ch] of Object.entries(a.bones ?? {})) {
      tracks.set(bone, { rotation: parseKeys(ch.rotation, 'rotation', issues), position: parseKeys(ch.position, 'position', issues), scale: parseKeys(ch.scale, 'scale', issues) });
    }
    clips.set(full.split('.').pop()!, { length: a.animation_length ?? 1, loop: a.loop === true, tracks });
  }
  const clipInfo = (c: Clip): ClipInfo => {
    let step = Infinity, rotationKeys = 0, positionKeys = 0;
    const animated: string[] = [];
    for (const [bone, tr] of c.tracks) {
      if (tr.rotation?.length || tr.position?.length) animated.push(bone);
      rotationKeys += tr.rotation?.length ?? 0;
      positionKeys += tr.position?.length ?? 0;
      for (const keys of [tr.rotation, tr.position]) for (let i = 1; i < (keys?.length ?? 0); i++) {
        const d = keys![i].t - keys![i - 1].t;
        if (d > 1e-4 && d < step) step = d;
      }
    }
    // Ohne zwei Schlüsselbilder gibt es kein Raster: dann ein Spieltick (1/20 s)
    return { length: c.length, loop: c.loop, step: Number.isFinite(step) ? Math.round(step * 1e4) / 1e4 : 0.05, animated, rotationKeys, positionKeys };
  };
  const infos = new Map([...clips].map(([name, c]) => [name, clipInfo(c)]));

  const bones = [...byName.values()];
  let current: Clip | null = null;
  let currentName: string | null = null;
  let time = 0;
  let paused = false;
  let explode = 0;
  const tmp: Vec3 = [0, 0, 0];
  // Je Knochen sechs Werte: was die Animation zur Ruhelage hinzufügt (Drehung in Grad, Verschiebung in Pixeln)
  const delta = new Float32Array(bones.length * 6);
  const EXPLODE = 0.9;
  /** Zeit im Clip: nicht schleifende Clips halten 0,6 s am Ende, bevor sie neu beginnen */
  const clipTime = () => {
    if (!current) return 0;
    if (time === current.length) return time;
    return Math.min(time % (current.loop ? current.length : current.length + 0.6), current.length);
  };
  const apply = () => {
    const ct = clipTime();
    delta.fill(0);
    for (const b of bones) {
      const tr = current?.tracks.get(b.name);
      const o = b.index * 6;
      if (tr?.rotation?.length) { sample(tr.rotation, ct, tmp); delta[o] = tmp[0]; delta[o + 1] = tmp[1]; delta[o + 2] = tmp[2]; }
      if (tr?.position?.length) { sample(tr.position, ct, tmp); delta[o + 3] = tmp[0]; delta[o + 4] = tmp[1]; delta[o + 5] = tmp[2]; }
      // Null würde die Normalen unbrauchbar machen: verschwindende Teile werden winzig statt null
      if (tr?.scale?.length) { sample(tr.scale, ct, tmp); b.group.scale.set(Math.max(1e-3, tmp[0]), Math.max(1e-3, tmp[1]), Math.max(1e-3, tmp[2])); }
      else b.group.scale.setScalar(1);
      b.group.rotation.set(b.restRot.x + delta[o] * RAD, b.restRot.y + delta[o + 1] * RAD, b.restRot.z + delta[o + 2] * RAD, 'ZYX');
      const e = explode * EXPLODE;
      b.group.position.set(b.restPos.x + delta[o + 3] * S + b.explode.x * e, b.restPos.y + delta[o + 4] * S + b.explode.y * e, b.restPos.z + delta[o + 5] * S + b.explode.z * e);
    }
  };
  // -0 soll in der Anzeige nicht als «-0.0» erscheinen
  const z = (v: number) => (v === 0 ? 0 : v);

  return {
    root,
    material,
    bones,
    clips: [...clips.keys()],
    cubeCount,
    textureSize: [tw, th],
    cubesOf: (bone) => cubesByBone.get(bone) ?? 0,
    unsupported: [...issues],
    get current() { return currentName; },
    get time() { return clipTime(); },
    get paused() { return paused; },
    set paused(v: boolean) { paused = v; },
    get explode() { return explode; },
    set explode(v: number) { explode = THREE.MathUtils.clamp(v, 0, 1); },
    info(name) { return infos.get(name) ?? null; },
    keyTimes(clip, bone) {
      const tr = clips.get(clip)?.tracks.get(bone);
      return { rotation: tr?.rotation?.map((k) => k.t) ?? [], position: tr?.position?.map((k) => k.t) ?? [] };
    },
    play(name) {
      current = name === null ? null : clips.get(name) ?? null;
      currentName = current ? name : null;
      time = 0;
      apply();
    },
    seek(t) { if (current) { time = THREE.MathUtils.clamp(t, 0, current.length); apply(); } },
    step(frames) {
      if (!current || !currentName) return;
      paused = true;
      const { step, length, loop } = infos.get(currentName)!;
      const last = Math.round(length / step);
      let f = Math.round(clipTime() / step) + Math.trunc(frames);
      // Schleifen laufen über das Ende hinaus weiter; Bild 0 und das letzte Bild zeigen dort dieselbe Pose
      if (loop) f = ((f % last) + last) % last; else f = THREE.MathUtils.clamp(f, 0, last);
      time = Math.min(f * step, length);
      apply();
    },
    pose(index) {
      const o = index * 6;
      // Zurück in die Schreibweise der Datei: Der Loader spiegelt X (und bei Drehungen auch Y)
      return { rotation: [z(-delta[o]), z(-delta[o + 1]), z(delta[o + 2])], position: [z(-delta[o + 3]), z(delta[o + 4]), z(delta[o + 5])] };
    },
    update(dt) {
      if (current && !paused) time += dt;
      apply();
    }
  };
}
