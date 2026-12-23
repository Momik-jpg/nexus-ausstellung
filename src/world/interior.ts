// Raumausstattung mit vorberechnetem Licht: Wände, Böden, Möbel und Pflanzen eines Raums aus public/raeume/<id>.pack,
// das Licht der Wände aus <id>.webp. Beides entsteht mit modelle/raeume/backen.mjs (Wegverfolgung, siehe modelle/README.md).
// Fehlt eine Datei, bleiben die einfachen Wände der Halle stehen.
import * as THREE from 'three';
import { fineDetail, type Materials } from './materials';
import { scanMaterial } from './scans';

type Stoff = 'holz' | 'putz' | 'stein' | 'ziegel' | 'fliese' | 'loch' | 'stoff' | 'teppich' | 'diele' | 'schiefer' | 'spielteppich' | 'matt' | 'glanz' | 'metall' | 'glimm' | 'glas' | 'blatt';
interface Belag { stoff: Stoff; ton: string; kachel?: number }
interface Teil { o: Stoff; n: number; i: number; lo: number[]; s: number; pos: number; nor: number; ton: number; licht: number; idx: number; uv?: number }
interface Kopf {
  max: number;
  atlas: { w: number; h: number; felder: Record<'boden' | 'decke' | 'hinten' | 'links' | 'rechts', [number, number, number, number]> };
  huelle: { wand: (Belag & { bis: number })[]; hinten?: (Belag & { bis: number })[]; decke: Belag; boden: Belag | null; ziffer: string; lage?: [number, number, number] };
  bank: { x: number; z: number } | null;
  bilder: { nr: number; an: number; e: number[]; l: number[] }[];
  belegt: string;
  teile: Teil[];
}
export interface InteriorData { head: Kopf; data: ArrayBuffer; light: THREE.Texture }

const HALF = 6, DEPTH = 11, HEIGHT = 7.6, FRONT = 0.62;
/** Kachelgrössen in Metern, gleich wie beim Bau (modelle/raeume/werkzeug.mjs) */
const TILE: Partial<Record<Stoff, number>> = { holz: 1.2, putz: 3.6, stein: 2.4, ziegel: 1.6, fliese: 1.2, loch: 0.4, stoff: 0.6, teppich: 0.5, diele: 2.4, schiefer: 2.6, spielteppich: 2.2 };

const cache = new Map<string, Promise<InteriorData | null>>();
const ready = new Map<string, InteriorData>();
/** Schon geladener Raum, sonst undefined */
export const interiorNow = (id: string): InteriorData | undefined => ready.get(id);
/** Lädt einen Raum; schlägt nie fehl (null = Datei fehlt) */
export function loadInterior(id: string): Promise<InteriorData | null> {
  let p = cache.get(id);
  if (!p) cache.set(id, p = load(id).then((d) => { ready.set(id, d); return d; }).catch((e) => { console.warn(`Raum ${id} nicht geladen, einfache Wände als Ersatz`, e); return null; }));
  return p;
}
/** Pflanztröge, Sitzinseln und Vitrine haben kein eigenes Lichtbild */
const NO_IMAGE = /^(trog|insel|vitrine)/;
async function load(id: string): Promise<InteriorData> {
  const base = `${import.meta.env.BASE_URL}raeume/${id}`;
  const [pack, image] = await Promise.all([`${base}.pack`, ...(NO_IMAGE.test(id) ? [] : [`${base}.webp`])].map(async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.blob(); }));
  let data = await pack.arrayBuffer();
  // gzip beginnt mit 1f 8b. Hat ein Server die Datei schon entpackt ausgeliefert, liegen hier bereits die Daten.
  if (new DataView(data).getUint16(0) === 0x1f8b) data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new Uint32Array(data, 0, 1)[0];
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, n))) as Kopf;
  const light = new THREE.Texture(image && await createImageBitmap(image, { colorSpaceConversion: 'none' }));
  light.flipY = false;
  light.generateMipmaps = false;
  light.minFilter = THREE.LinearFilter;
  light.needsUpdate = !!image;
  return { head, data: data.slice(4 + n), light };
}

// ---------- Materialien ----------
const loader = new THREE.TextureLoader();
const textures = new Map<string, THREE.Texture>();
function tex(name: string, srgb: boolean): THREE.Texture {
  let t = textures.get(name);
  if (!t) {
    t = loader.load(`${import.meta.env.BASE_URL}textures/raum_${name}.webp`, undefined, undefined, () => console.warn(`Textur ${name} nicht geladen`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    textures.set(name, t);
  }
  return t;
}
/** Aufhellung der Scans auf die Grundhelligkeit, mit der das Licht gerechnet wurde */
const GAIN: Partial<Record<Stoff, [number, number, number]>> = { holz: [1.5, 1.95, 2.7], diele: [1.28, 1.6, 1.8], schiefer: [2.6, 4, 7], putz: [2.27, 2.5, 3.1] };

/**
 * Feinzeichnung für Oberflächen ohne Textur-Koordinaten: Relief, Tonschwankung und Glanz aus einer kachelnden Textur,
 * aufgelegt entlang der Achse, zu der die Fläche schaut. Ein Zugriff je Pixel.
 * @param dichte Kacheln je Meter @param relief Stärke der Normalen @param ton Tonschwankung @param glanz Schwankung der Rauheit
 */
function fine(m: THREE.MeshStandardMaterial, dichte: number, relief: number, ton: number, glanz: number): THREE.MeshStandardMaterial {
  m.userData.fein = new THREE.Vector4(dichte, relief, ton, glanz);
  return m;
}

function base(stoff: Stoff, mats: Materials): THREE.MeshStandardMaterial {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ metalness: 0, ...o });
  let m: THREE.MeshStandardMaterial;
  switch (stoff) {
    case 'holz': m = scanMaterial('oak', { roughness: 0.8, normal: 0.6 }); break;
    case 'diele': m = scanMaterial('wood', { normal: 0.7 }); break;
    case 'schiefer': m = scanMaterial('slate', { normal: 1.1 }); break;
    case 'putz': m = std({ map: mats.concrete.map, roughnessMap: mats.concrete.roughnessMap, normalMap: mats.concrete.normalMap, normalScale: mats.concrete.normalScale.clone().multiplyScalar(0.8) }); break;
    case 'glanz': return fine(std({ roughness: 0.28 }), 1.1, 0.08, 0.06, 0.5);
    case 'metall': return fine(std({ roughness: 0.36, metalness: 0.9 }), 1.4, 0.16, 0.14, 0.5);
    case 'blatt': {
      const m = fine(std({ roughness: 0.52, side: THREE.DoubleSide }), 3.2, 0.2, 0.3, 0.4);
      m.userData.blatt = true;
      return m;
    }
    case 'matt': return fine(std({ roughness: 0.74 }), 1.6, 0.22, 0.16, 0.4);
    default: {
      // Teppich mit Planeten: Flor wie der einfache Teppich
      const relief = tex(`${stoff === 'spielteppich' ? 'teppich' : stoff}_relief`, false);
      m = std({ map: tex(`${stoff}_color`, true), normalMap: relief, roughnessMap: relief });
      m.userData.relief = true;
    }
  }
  if (GAIN[stoff]) m.color.setRGB(...GAIN[stoff]!);
  return m;
}

/**
 * Vorberechnetes Licht in ein Material einbauen. `wall`: Licht aus dem Bild des Raums, sonst je Punkt.
 * Das allgemeine Raumlicht (Himmel, Umgebung) zählt nur noch schwach und dort, wo die Stelle frei liegt.
 */
function lit(m: THREE.MeshStandardMaterial, max: number, level: { value: number }, wall?: THREE.Texture): THREE.MeshStandardMaterial {
  const relief = !!m.userData.relief, blatt = !!m.userData.blatt, fein = m.userData.fein as THREE.Vector4 | undefined;
  // `centroid`: Bei Kantenglättung liegt die Pixelmitte am Rand schmaler Dreiecke ausserhalb. Dort wurden Farbton und Licht
  // über ihren Wertebereich hinaus hochgerechnet und dann quadriert: Blattränder blitzten bei jeder Bewegung weiss auf.
  // `clamp` unten: Fast auf der Kante gesehene Dreiecke haben riesige Steigungen, die Werte entgleisen trotzdem. Ein einziger
  // solcher Pixel genügt, und das Leuchten (Bloom) überstrahlt für ein Bild die halbe Ansicht.
  const own = `centroid varying vec3 vTon; ${wall ? 'varying vec2 vLicht; varying vec3 vAchseA, vAchseB;' : 'centroid varying vec4 vLicht;'}`;
  const eigen = m.userData.eigen = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uBake = level;
    s.uniforms.uEigen = eigen;
    s.uniforms.uMax = { value: max };
    if (wall) s.uniforms.uLight = { value: wall };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 ton; ${wall ? 'attribute vec2 lichtUv;' : 'attribute vec4 licht;'} ${own}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTon = ton; vLicht = ${wall ? `lichtUv;
        // Achsen der Fläche, zu denen die Neigung des Lichts im Bild steht (neigung() in modelle/raeume/licht.mjs)
        vAchseA = normalMatrix * (abs(normal.x) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0));
        vAchseB = normalMatrix * (abs(normal.y) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0))` : 'licht'};`);
    let f = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uBake, uMax, uEigen; ${wall ? 'uniform sampler2D uLight;' : ''} ${own}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 ton = clamp(vTon, 0.0, 1.0);\ndiffuseColor.rgb *= ton * ton;')
      .replace('#include <lights_fragment_maps>', `
        ${wall ? 'vec3 lage = texture2D(uLight, vLicht + vec2(0.0, 0.5)).rgb; vec4 bake = vec4(texture2D(uLight, vLicht).rgb, lage.g);' : 'vec4 bake = clamp(vLicht, 0.0, 1.0);'}
        vec3 baked = bake.rgb * bake.rgb * uMax * uBake;
        ${wall ? `// Fugen, Maserung und Putz: Was sich dem Licht zuneigt, wird heller, was sich abwendet, dunkler
        baked *= clamp(dot(normal, nonPerturbedNormal) + dot(normal, vAchseA) * (lage.r - 0.5) * 4.0 + dot(normal, vAchseB) * (lage.b - 0.5) * 4.0, 0.25, 2.0);` : ''}
        irradiance *= bake.a * 0.35;
        #include <lights_fragment_maps>
        irradiance += baked;
        ${blatt ? `// Streifend gesehen scheint das Licht durchs Blatt: wärmer und heller
        irradiance += baked * vec3(0.42, 0.46, 0.05) * (1.0 - abs(dot(normal, normalize(vViewPosition))));` : ''}
        // Mit dem Rundumbild des eigenen Raums steckt sein Streulicht schon im vorberechneten Licht
        iblIrradiance *= bake.a * 0.35 * (1.0 - uEigen);
        // Spiegelung der Umgebung nur so hell, wie die Stelle selbst liegt
        radiance *= bake.a * mix(min(0.1 + dot(baked, vec3(0.12)), 0.4), 1.0, uEigen);`);
    // Relief-Texturen: Normale in Rot und Grün, Rauheit in Blau
    if (relief) f = f
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * texture2D(roughnessMap, vRoughnessMapUv).b;')
      .replace('#include <normal_fragment_maps>', 'vec3 mapN = vec3(texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0, 0.0);\nmapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy)));\nmapN.xy *= normalScale;\nnormal = normalize(tbn * mapN);');
    if (fein && fineDetail.on) {
      const relief = tex('fein_relief', false);
      // Feines Muster, von der Seite gesehen ohnehin verschwommen: volle Anisotropie kostet hier nur
      relief.anisotropy = 2;
      s.uniforms.uFein = { value: relief };
      s.uniforms.uFeinWerte = { value: fein };
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\ncentroid varying vec3 vFeinP, vFeinN;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 feinP = vec4(position, 1.0); vec3 feinN = normal;
          #ifdef USE_INSTANCING
            feinP = instanceMatrix * feinP; feinN = mat3(instanceMatrix) * feinN;
          #endif
          vFeinP = (modelMatrix * feinP).xyz; vFeinN = mat3(modelMatrix) * feinN;`);
      // Achse je Pixel wählen; die Ableitungen stammen von der Lage im Raum, damit an der Kante keine Mipmap-Naht entsteht
      f = f
        .replace('#include <common>', '#include <common>\ncentroid varying vec3 vFeinP, vFeinN; uniform sampler2D uFein; uniform vec4 uFeinWerte;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 fa = abs(vFeinN), fp = vFeinP * uFeinWerte.x, fx = dFdx(fp), fy = dFdy(fp), fu = vec3(0.0), fv = vec3(0.0), fein;
          if (fa.y >= fa.x && fa.y >= fa.z) { fein = textureGrad(uFein, fp.xz, fx.xz, fy.xz).rgb; fu = vec3(1.0, 0.0, 0.0); fv = vec3(0.0, 0.0, 1.0); }
          else if (fa.x >= fa.z) { fein = textureGrad(uFein, fp.zy, fx.zy, fy.zy).rgb; fu = vec3(0.0, 0.0, 1.0); fv = vec3(0.0, 1.0, 0.0); }
          else { fein = textureGrad(uFein, fp.xy, fx.xy, fy.xy).rgb; fu = vec3(1.0, 0.0, 0.0); fv = vec3(0.0, 1.0, 0.0); }
          fein = fein * 2.0 - 1.0;`)
        .replace('diffuseColor.rgb *= ton * ton;', 'diffuseColor.rgb *= ton * ton * (1.0 + fein.b * uFeinWerte.z);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * (1.0 + fein.b * uFeinWerte.w), 0.04, 1.0);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix) * (fu * fein.x + fv * fein.y) * uFeinWerte.y);');
    }
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `raum-${wall ? 'wand' : 'teil'}-${relief}-${blatt}-${!!fein && fineDetail.on}`;
  if (fein) fineDetail.users.add(m);
  return m;
}

/**
 * Licht der Halle für Boden, Decke und Wände des Gangs. Die Stelle im Lichtbild folgt aus der Lage in der Welt.
 * Liefert eine Kopie des Materials; ohne geladenes Lichtbild sieht sie aus wie das Original.
 */
const hallLight = { uBake: { value: 0 }, uMax: { value: 1 }, uLight: { value: null as THREE.Texture | null }, uField: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) } };
export function litByHall<T extends THREE.MeshStandardMaterial>(src: T): T {
  const m = src.clone(), before = src.onBeforeCompile.bind(src), key = src.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    if (!s.vertexShader.includes('vMacroPos')) {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMacroPos;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 hallPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          hallPos = instanceMatrix * hallPos;
        #endif
        vMacroPos = (modelMatrix * hallPos).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMacroPos;');
    }
    Object.assign(s.uniforms, hallLight);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uBake, uMax; uniform sampler2D uLight; uniform vec4 uField[5];
vec2 hallUv(vec3 p) {
  float u = (14.0 - p.z) / 96.0, x = p.x / 10.0 + 0.5, y = p.y / 9.4;
  vec4 f; vec2 q = vec2(u, x);
  if (p.y < 0.03) f = uField[0];
  else if (p.y > 9.38) f = uField[1];
  else if (p.z < -81.95) { f = uField[4]; q = vec2(x, y); }
  else { f = p.x < 0.0 ? uField[2] : uField[3]; q = vec2(u, y); }
  return f.xy + f.zw * clamp(q, 0.0, 1.0);
}`)
      .replace('#include <lights_fragment_maps>', `
        vec2 hUv = hallUv(vMacroPos);
        // Draussen vor dem Portal gilt das gewöhnliche Tageslicht
        float on = uBake * step(vMacroPos.z, 14.0), open;
        vec3 lage = texture2D(uLight, hUv + vec2(0.0, 0.5)).rgb;
        open = lage.g;
        vec3 baked = texture2D(uLight, hUv).rgb;
        baked *= baked * uMax;
        // Neigung des Lichts gegen die Fläche, siehe lit(): Achsen x/z am Boden, x/y an der Stirnwand, z/y an den Längswänden
        vec3 hN = inverseTransformDirection(normal, viewMatrix), hG = inverseTransformDirection(nonPerturbedNormal, viewMatrix), hA = abs(hG);
        baked *= clamp(dot(hN, hG) + (hA.x > 0.7 ? hN.z : hN.x) * (lage.r - 0.5) * 4.0 + (hA.y > 0.7 ? hN.z : hN.y) * (lage.b - 0.5) * 4.0, 0.25, 2.0);
        float keep = mix(1.0, open * 0.35, on);
        irradiance *= keep;
        #include <lights_fragment_maps>
        irradiance += baked * on;
        iblIrradiance *= keep;
        radiance *= mix(1.0, open * min(0.25 + dot(baked, vec3(0.2)), 0.7), on);`);
  };
  m.customProgramCacheKey = () => `${key}-halle`;
  return m;
}

// ---------- Aufbau ----------
const linear = (hex: string) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b].map(Math.sqrt); };

/** Wandflächen: jede Fläche ein Stück Lichtbild, je Belag ein Netz */
function shell(d: InteriorData, mats: Materials, level: { value: number }): THREE.Mesh[] {
  const { huelle: h, atlas, max } = d.head;
  const sets = new Map<Stoff, { p: number[]; n: number[]; uv: number[]; l: number[]; t: number[]; i: number[] }>();
  const X = HALF - 0.02, Z0 = -FRONT, Z1 = -DEPTH + 0.02;
  /** Rechteck: `at` liefert zu (u, v) im Lichtfeld den Punkt, `uvAt` die Lage der Kachel in Metern */
  const quad = (b: Belag, field: keyof Kopf['atlas']['felder'], v0: number, v1: number, n: number[], at: (u: number, v: number) => number[], uvAt: (p: number[]) => number[]) => {
    let s = sets.get(b.stoff);
    if (!s) sets.set(b.stoff, s = { p: [], n: [], uv: [], l: [], t: [], i: [] });
    const o = s.p.length / 3, [fx, fy, fw, fh] = atlas.felder[field], ton = linear(b.ton), tile = b.kachel ?? TILE[b.stoff] ?? 1;
    for (const [u, v] of [[0, v0], [1, v0], [1, v1], [0, v1]]) {
      const p = at(u, v);
      s.p.push(...p); s.n.push(...n); s.t.push(...ton);
      s.uv.push(...uvAt(p).map((q) => q / tile));
      s.l.push((fx + 0.5 + u * (fw - 1)) / atlas.w, (fy + 0.5 + v * (fh - 1)) / atlas.h);
    }
    // Umlaufsinn nach der Normalen richten
    const a = new THREE.Vector3(...s.p.slice(o * 3, o * 3 + 3)), e = (k: number) => new THREE.Vector3(...s!.p.slice((o + k) * 3, (o + k) * 3 + 3)).sub(a);
    s.i.push(...(e(1).cross(e(2)).dot(new THREE.Vector3(...n)) > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((k) => k + o));
  };
  const bands = (list: Kopf['huelle']['wand'], field: 'hinten' | 'links' | 'rechts', n: number[], at: (u: number, y: number) => number[], uvAt: (p: number[]) => number[]) => {
    let y = 0;
    for (const b of list) { const y1 = Math.min(b.bis, HEIGHT); quad(b, field, y / HEIGHT, y1 / HEIGHT, n, (u, v) => at(u, v * HEIGHT), uvAt); y = y1; }
  };
  const flat = (p: number[]) => [p[0], p[2]], side = (p: number[]) => [p[2], p[1]], back = (p: number[]) => [p[0], p[1]];
  if (h.boden) quad(h.boden, 'boden', 0, 1, [0, 1, 0], (u, v) => [(u - 0.5) * 2 * X, 0.004, Z0 + v * (Z1 - Z0)], flat);
  // Decke in vier Stücken um das Oberlicht; der dunkle Raum hat keines
  const slit = h.decke;
  const O = { x: 4.3, a: 5.35, b: 4.25 }, lz = Z0 - Z1;
  const cei = (x0: number, x1: number, z0: number, z1: number) => {
    const f = atlas.felder.decke, o = sets.get(slit.stoff)?.l.length ?? 0;
    quad(slit, 'decke', (-z0 - FRONT) / lz, (-z1 - FRONT) / lz, [0, -1, 0], (u, v) => [x0 + u * (x1 - x0), HEIGHT - 0.012, Z0 - v * lz], flat);
    // Teilstück: Lage im Lichtfeld in x nachführen
    const l = sets.get(slit.stoff)!.l;
    for (let k = 0; k < 4; k++) { const x = k === 1 || k === 2 ? x1 : x0; l[o + k * 2] = (f[0] + 0.5 + (x / X / 2 + 0.5) * (f[2] - 1)) / atlas.w; }
  };
  cei(-X, X, -FRONT, -O.b); cei(-X, X, -O.a, Z1); cei(-X, -O.x, -O.b, -O.a); cei(O.x, X, -O.b, -O.a);
  bands(h.hinten ?? h.wand, 'hinten', [0, 0, 1], (u, y) => [(u - 0.5) * 2 * X, y, Z1], back);
  bands(h.wand, 'links', [1, 0, 0], (u, y) => [-X, y, Z0 + u * (Z1 - Z0)], side);
  bands(h.wand, 'rechts', [-1, 0, 0], (u, y) => [X, y, Z0 + u * (Z1 - Z0)], side);
  return [...sets].map(([stoff, s]) => {
    const g = new THREE.BufferGeometry();
    const put = (name: string, a: number[], k: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, k));
    put('position', s.p, 3); put('normal', s.n, 3); put('uv', s.uv, 2); put('lichtUv', s.l, 2); put('ton', s.t, 3);
    g.setIndex(s.i);
    const m = new THREE.Mesh(g, lit(base(stoff, mats), max, level, d.light));
    m.receiveShadow = true;
    return m;
  });
}

export interface Interior {
  group: THREE.Group;
  /** Vorberechnetes Licht: 1 = gewöhnliche Helligkeit des Raums */
  setLevel(v: number): void;
  /** Ist um (x, z) ein Quadrat mit halber Kantenlänge r frei von Möbeln? */
  free(x: number, z: number, r: number): boolean;
  /** Mitten der belegten Bodenfelder (25 cm), für das freie Gehen */
  occupied: [number, number][];
  bench: Kopf['bank'];
  /** Farbe der Raumnummer und ihre Verschiebung (x, y, Grösse) an der Rückwand */
  digit: string;
  digitAt: [number, number, number];
}

/** Netze eines Packs, je Oberfläche eines. `at` = Standorte: dann Instanzen */
function partsOf(d: InteriorData, mats: Materials, level: { value: number }, glow: THREE.MeshBasicMaterial[], at?: THREE.Matrix4[]): THREE.Mesh[] {
  const { head, data } = d;
  return head.teile.map((t) => {
    const g = new THREE.BufferGeometry();
    const u8 = (at: number, itemSize: number) => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint8Array(data, at, t.n * 4), 4), itemSize, 0, true);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint16Array(data, t.pos, t.n * 4), 4), 3, 0, true));
    const light = t.o !== 'glimm' && t.o !== 'glas';
    // Auch Leuchtendes braucht Normalen: Ohne sie hielt die Umgebungsverdeckung jede Lampe für ganz verdeckt und zeichnete sie grau
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(data, t.nor, t.n * 4), 4), 3, 0, true));
    if (light) {
      g.setAttribute('ton', u8(t.ton, 3));
      g.setAttribute('licht', u8(t.licht, 4));
    } else {
      const c = new Float32Array(t.n * 3), src = new Uint8Array(data, t.ton, t.n * 4);
      for (let i = 0; i < t.n * 3; i++) c[i] = (src[Math.floor(i / 3) * 4 + i % 3] / 255) ** 2;
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    if (t.uv !== undefined) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(data, t.uv, t.n * 2), 2));
    g.setIndex(new THREE.BufferAttribute(t.n > 65535 ? new Uint32Array(data, t.idx, t.i) : new Uint16Array(data, t.idx, t.i), 1));
    let mat: THREE.Material;
    if (t.o === 'glimm') { const b = new THREE.MeshBasicMaterial({ vertexColors: true }); glow.push(b); mat = b; }
    else if (t.o === 'glas') mat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.16, roughness: 0.08, depthWrite: false });
    else mat = lit(base(t.o, mats), head.max, level);
    // Die Lagen sind auf den Hüllwürfel gerundet: zurück auf Meter, bei Standorten je Instanz
    const local = new THREE.Matrix4().makeScale(t.s, t.s, t.s).setPosition(t.lo[0], t.lo[1], t.lo[2]);
    const m = at ? new THREE.InstancedMesh(g, mat, at.length) : new THREE.Mesh(g, mat);
    if (at) at.forEach((w, i) => (m as THREE.InstancedMesh).setMatrixAt(i, w.clone().multiply(local)));
    else local.decompose(m.position, m.quaternion, m.scale);
    m.receiveShadow = light;
    // Kein Echtzeitschatten: Die Schatten der Einrichtung stecken im vorberechneten Licht (spart bis 60'000 Dreiecke je Bild)
    m.name = t.o;
    return m;
  });
}

/** Ausbau der Halle und Pflanztröge an ihren Standorten; schaltet zugleich das vorberechnete Licht des Gangs ein */
export function buildHallDecor(hall: InteriorData, troughs: InteriorData[], groups: { kind: number; at: THREE.Matrix4[] }[][], mats: Materials): { fixed: THREE.Group; troughs: THREE.Group[] } {
  const { w, h, felder } = hall.head.atlas, f = felder as unknown as Record<string, number[]>;
  ['boden', 'decke', 'links', 'rechts', 'ende'].forEach((k, i) => { const [x, y, a, b] = f[k]; hallLight.uField.value[i].set((x + 0.5) / w, (y + 0.5) / h, (a - 1) / w, (b - 1) / h); });
  hallLight.uLight.value = hall.light;
  hallLight.uMax.value = hall.head.max;
  hallLight.uBake.value = 1;
  const one = { value: 1 }, glow: THREE.MeshBasicMaterial[] = [], fixed = new THREE.Group();
  fixed.name = 'hall-decor';
  fixed.add(...partsOf(hall, mats, one, glow));
  const out = groups.map((kinds) => {
    const g = new THREE.Group(), plants = new THREE.Group();
    g.name = 'planters';
    g.userData.plants = plants;
    for (const { kind, at } of kinds) for (const m of partsOf(troughs[kind], mats, one, glow, at)) (m.name === 'blatt' ? plants : g).add(m);
    g.add(plants);
    return g;
  });
  for (const m of glow) m.color.setScalar(1.7);
  return { fixed, troughs: out };
}

export function buildInterior(d: InteriorData, mats: Materials): Interior {
  const { head } = d, group = new THREE.Group(), level = { value: 1 };
  group.name = 'interior';
  group.add(...shell(d, mats, level));
  const glow: THREE.MeshBasicMaterial[] = [];
  group.add(...partsOf(d, mats, level, glow));
  // Bilder und Bildschirme aus dem gemeinsamen Bilderbogen (4 x 4 Felder)
  for (const on of [0, 1]) {
    const list = head.bilder.filter((b) => b.an === on);
    if (!list.length) continue;
    const g = new THREE.BufferGeometry(), idx: number[] = [], uv: number[] = [];
    list.forEach((b, i) => {
      const x = b.nr % 4, y = Math.floor(b.nr / 4), q = i * 4, e = 0.004;
      uv.push(x + e, y + e, x + 1 - e, y + e, x + e, y + 1 - e, x + 1 - e, y + 1 - e);
      idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
    });
    g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((b) => b.e), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.map((v, i) => i % 2 ? 1 - v / 4 : v / 4), 2));
    g.setAttribute('ton', new THREE.Float32BufferAttribute(new Array(list.length * 12).fill(1), 3));
    g.setAttribute('licht', new THREE.Float32BufferAttribute(list.flatMap((b) => b.l.map((v, i) => i % 4 === 3 ? v : Math.sqrt(v / head.max))), 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    const map = tex('bilder', true);
    group.add(new THREE.Mesh(g, on ? new THREE.MeshBasicMaterial({ map, color: 0xb8b8b8 }) : lit(new THREE.MeshStandardMaterial({ map, roughness: 0.6 }), head.max, level)));
  }
  const occupied: [number, number][] = [];
  for (let i = 0; i < head.belegt.length; i++) if (head.belegt[i] === '1') occupied.push([-HALF + (i % 48 + 0.5) / 4, -(Math.floor(i / 48) + 0.5) / 4]);
  return {
    group, bench: head.bank, digit: head.huelle.ziffer, digitAt: head.huelle.lage ?? [0, 0, 1], occupied,
    setLevel(v) { level.value = v * 1.25; for (const m of glow) m.color.setScalar(1.6 * (0.4 + 0.6 * Math.min(v, 1.2))); },
    free: (x, z, r) => !occupied.some(([a, b]) => Math.abs(a - x) < r + 0.125 && Math.abs(b - z) < r + 0.125)
  };
}
