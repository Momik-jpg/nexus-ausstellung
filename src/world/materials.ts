import * as THREE from 'three';
import { brushedRoughness, concreteSet, floorSet } from './textures';
import type { TierSettings } from '../core/quality';

export interface Materials {
  concrete: THREE.MeshStandardMaterial;
  concreteDark: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial;
  metal: THREE.MeshPhysicalMaterial;
  blackMetal: THREE.MeshPhysicalMaterial;
  brass: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshPhysicalMaterial;
  frostedGlass: THREE.MeshPhysicalMaterial;
  /** Mattglas aus der Ferne: einfach durchscheinend, ohne eigenen Durchgang */
  frostedFar: THREE.MeshPhysicalMaterial;
  lightStrip: THREE.MeshBasicMaterial;
  /** Woher die Oberflächen stammen (für die Info-Anzeige) */
  source: 'scan' | 'procedural';
  applyTier(s: TierSettings): void;
}

// ---------- Fotogescannte Texturen (Poly Haven, CC0) ----------

async function loadBitmap(url: string): Promise<ImageBitmap> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return createImageBitmap(await res.blob());
}

/**
 * Nimmt einem Scan die grossen Helligkeitswolken: mischt jede Stelle mit der Durchschnittsfarbe.
 * Der Putz wirkt dadurch ruhig und gleichmässig statt fleckig; die feine Körnung bleibt über die Normalen sichtbar.
 */
function calm(img: ImageBitmap, amount: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d')!;
  // Durchschnittsfarbe über eine 1-Pixel-Verkleinerung bestimmen
  g.drawImage(img, 0, 0, 1, 1);
  const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
  g.drawImage(img, 0, 0);
  g.fillStyle = `rgba(${r},${gr},${b},${amount})`;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

function toTexture(c: HTMLCanvasElement | ImageBitmap, srgb: boolean, anisotropy: number): THREE.Texture {
  const t = c instanceof HTMLCanvasElement ? new THREE.CanvasTexture(c) : new THREE.Texture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = anisotropy;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

/**
 * Grossräumige Variation in Weltkoordinaten: Kachelwiederholung bricht auf, Wände dunkeln
 * zum Boden hin nach (Schmutz, Feuchte) wie echter Beton.
 */
function addMacroVariation(m: THREE.MeshStandardMaterial, strength: number, grime: boolean) {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMacroPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMacroPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vMacroPos;
float mHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mHash(i), mHash(i + vec2(1, 0)), u.x), mix(mHash(i + vec2(0, 1)), mHash(i + vec2(1, 1)), u.x), u.y);
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec2 q = vMacroPos.xz * 0.11 + vMacroPos.y * vec2(0.07, -0.05);
  float n = mNoise(q) * 0.65 + mNoise(q * 2.7 + 7.0) * 0.35;
  diffuseColor.rgb *= 1.0 + (n - 0.5) * ${strength.toFixed(3)};
  ${grime ? 'diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 1.1, vMacroPos.y));' : ''}
}`);
  };
  m.customProgramCacheKey = () => `macro-${strength}-${grime}`;
}

export async function createMaterials(texSize: number, small: boolean, anisotropy: number): Promise<Materials> {
  const tag = small ? 'lo' : 'hi';
  const base = `${import.meta.env.BASE_URL}textures/`;
  let source: Materials['source'] = 'scan';
  let wallMap: THREE.Texture, wallRough: THREE.Texture, wallNormal: THREE.Texture;
  let darkMap: THREE.Texture, darkRough: THREE.Texture, darkNormal: THREE.Texture;
  let floorMap: THREE.Texture, floorRough: THREE.Texture, floorNormal: THREE.Texture;
  try {
    // Wände: heller Putz. Boden: Holz. (Beton und Estrich bleiben nur als Ersatz, falls die Dateien fehlen.)
    const [wc, wr, wn, fc, fr, fn] = await Promise.all(
      ['plaster_color', 'plaster_rough', 'plaster_normal', 'wood_color', 'wood_rough', 'wood_normal'].map((n) => loadBitmap(`${base}${n}_${tag}.webp`))
    );
    const [oc, or, on] = await Promise.all(['oak_color', 'oak_rough', 'oak_normal'].map((n) => loadBitmap(`${base}${n}_${tag}.webp`)));
    wallMap = toTexture(calm(wc, 0.72), true, anisotropy);
    wallRough = toTexture(wr, false, anisotropy);
    wallNormal = toTexture(wn, false, anisotropy);
    // Sockel, Schubladen und Regale: Eiche
    darkMap = toTexture(oc, true, anisotropy);
    darkRough = toTexture(or, false, anisotropy);
    darkNormal = toTexture(on, false, anisotropy);
    floorMap = toTexture(fc, true, anisotropy);
    floorRough = toTexture(fr, false, anisotropy);
    floorNormal = toTexture(fn, false, anisotropy);
    // Dielen laufen längs durch die Halle
    for (const t of [floorMap, floorRough, floorNormal]) t.rotation = Math.PI / 2;
  } catch (e) {
    // Offline oder Datei fehlt: prozedurale Oberflächen statt leerer Wände
    console.warn('Texturen nicht geladen, prozedural weiter', e);
    source = 'procedural';
    const wall = concreteSet(texSize, 11, 0.56, true);
    const dark = concreteSet(texSize / 2, 23, 0.34, false);
    const fl = floorSet(texSize, 5);
    wallMap = wall.map; wallRough = wall.roughnessMap; wallNormal = wall.normalMap;
    darkMap = dark.map; darkRough = dark.roughnessMap; darkNormal = wall.normalMap;
    floorMap = fl.map; floorRough = fl.roughnessMap; floorNormal = fl.normalMap;
  }
  const brushed = brushedRoughness(texSize / 2, 3);
  // Scans werden ohne flipY hochgeladen, dadurch kippt die V-Achse: grünen Normalenkanal spiegeln
  const ny = source === 'scan' ? -1 : 1;

  const scan = source === 'scan';
  // Die Namen «concrete» und «floor» stammen aus der ersten Fassung; mit Scans sind es warmer Putz und Holz.
  // Der Putz-Scan ist mittelgrau; die Farbe hellt ihn zu einem warmen Weiss auf.
  const concrete = new THREE.MeshStandardMaterial({
    map: wallMap, roughnessMap: wallRough, normalMap: wallNormal,
    color: scan ? new THREE.Color(1.42, 1.34, 1.22) : 0xffffff,
    normalScale: new THREE.Vector2(scan ? 0.45 : 1.1, (scan ? 0.45 : 1.1) * ny), roughness: 1, metalness: 0
  });
  addMacroVariation(concrete, scan ? 0.03 : 0.22, true);
  // Sockel und dunkle Bauteile: dunkel gebeizte Eiche (der Name «concreteDark» stammt aus der ersten Fassung)
  const concreteDark = new THREE.MeshStandardMaterial({
    map: darkMap, roughnessMap: darkRough, normalMap: darkNormal,
    color: scan ? new THREE.Color(0.5, 0.41, 0.34) : 0xffffff,
    normalScale: new THREE.Vector2(0.8, 0.8 * ny), roughness: scan ? 0.8 : 0.95, metalness: 0, envMapIntensity: 0.9
  });
  concreteDark.userData.holz = scan;
  addMacroVariation(concreteDark, scan ? 0.06 : 0.12, false);
  const floor = new THREE.MeshStandardMaterial({
    map: floorMap, roughnessMap: floorRough, normalMap: floorNormal,
    color: scan ? new THREE.Color(0.8, 0.74, 0.68) : 0xffffff,
    normalScale: new THREE.Vector2(scan ? 0.6 : 0.35, (scan ? 0.6 : 0.35) * ny), roughness: 1, metalness: 0, envMapIntensity: scan ? 0.9 : 1.25
  });
  addMacroVariation(floor, scan ? 0.06 : 0.18, false);
  const metal = new THREE.MeshPhysicalMaterial({
    color: 0xaeb2b7, metalness: 1, roughness: 1, roughnessMap: brushed,
    anisotropy: 0.6, anisotropyRotation: 0
  });
  const blackMetal = new THREE.MeshPhysicalMaterial({
    color: 0x151618, metalness: 0.85, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.32
  });
  const brass = new THREE.MeshPhysicalMaterial({
    color: 0xc19a5b, metalness: 1, roughness: 0.3, roughnessMap: brushed, anisotropy: 0.45
  });
  // Klarglas: nur der Glanz wird addiert, der Hintergrund minimal abgedunkelt. Echte Transmission sah bei diesen dünnen
  // Scheiben gleich aus, zeichnete dafür aber die ganze Szene ein zweites Mal (Halle auf Ultra: 348 Aufrufe je Bild)
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x020303, metalness: 0, roughness: 0.04, ior: 1.5, envMapIntensity: 1.4,
    transparent: true, opacity: 0.06, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
  });
  // Streifend gesehen wird Glas dichter: So bleiben Ränder von Glocken, Bechern und Scheiben lesbar
  glass.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float rand = pow(max(1.0 - abs(dot(normal, normalize(vViewPosition))), 0.0), 2.5);
      outgoingLight += vec3(0.10, 0.12, 0.115) * rand;
      diffuseColor.a = min(0.8, diffuseColor.a + 0.35 * rand);
      #include <opaque_fragment>`);
  };
  const frostedGlass = new THREE.MeshPhysicalMaterial({
    color: 0xe8eef0, metalness: 0, roughness: 0.38, transmission: 1, thickness: 0.4, ior: 1.45,
    envMapIntensity: 1
  });
  const frostedFar = new THREE.MeshPhysicalMaterial({
    color: 0xe8eef0, metalness: 0, roughness: 0.38, transparent: true, opacity: 0.4, depthWrite: false
  });
  const lightStrip = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.96, 0.9).multiplyScalar(3.2), toneMapped: true });

  // Klarlack und Anisotropie kosten pro Pixel deutlich; nur ab Stufe Hoch
  const premium: [THREE.MeshPhysicalMaterial, 'clearcoat' | 'anisotropy', number][] = [
    [blackMetal, 'clearcoat', blackMetal.clearcoat], [metal, 'anisotropy', metal.anisotropy], [brass, 'anisotropy', brass.anisotropy]
  ];
  const applyTier = (s: TierSettings) => {
    const fine = s.tier !== 'low';
    if (fineDetail.on !== fine) { fineDetail.on = fine; fineDetail.users.forEach((m) => { m.needsUpdate = true; }); }
    const rich = s.tier === 'high' || s.tier === 'ultra';
    for (const [m, key, v] of premium) { m[key] = rich ? v : 0; m.needsUpdate = true; }
    // Ohne Transmission als einfache Transparenz zeichnen (deutlich billiger)
    const g = frostedGlass;
    g.transmission = s.transmission ? 1 : 0; g.transparent = !s.transmission; g.opacity = s.transmission ? 1 : 0.4;
    g.needsUpdate = true;
  };

  return { concrete, concreteDark, floor, metal, blackMetal, brass, glass, frostedGlass, frostedFar, lightStrip, source, applyTier };
}

/**
 * Feinzeichnung der Raumteile (interior.ts). Auf Niedrig ganz ohne ihren Shader-Code: Ohne Grafikkarte kostete sie dort
 * rund ein Drittel der Bildzeit. `users` werden beim Stufenwechsel neu übersetzt.
 */
export const fineDetail = { on: true, users: new Set<THREE.Material>() };

/** Setzt UVs einer Box so, dass die Textur in Weltmetern skaliert (1 Kachel = tile m). `laengs`: Maserung entlang x. */
export function worldUV(geo: THREE.BufferGeometry, tile: number, laengs = false): THREE.BufferGeometry {
  geo.computeBoundingBox();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    let u: number, v: number;
    if (ny > 0.5) { u = x; v = z; } else if (nx > 0.5) { u = z; v = y; } else { u = x; v = y; }
    if (laengs) uv.setXY(i, v / tile, u / tile); else uv.setXY(i, u / tile, v / tile);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Box in Weltkoordinaten mit Meter-UVs. Position bezieht sich auf die Box-Mitte. */
export function slab(w: number, h: number, d: number, mat: THREE.Material, tile = 3.6): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  // UVs beim Platzieren korrigieren: erst nach dem Setzen der Position aufrufen → siehe fixUV
  (m.userData as { tile: number }).tile = tile;
  return m;
}

/** Nach dem Positionieren aufrufen: rechnet Welt-UVs ein, damit Fugen über Bauteile hinweg durchlaufen. */
export function fixUV(m: THREE.Mesh) {
  m.updateWorldMatrix(true, false);
  const g = m.geometry.clone();
  g.applyMatrix4(m.matrixWorld);
  worldUV(g, (m.userData as { tile?: number }).tile ?? 3.6);
  (m.geometry.attributes.uv as THREE.BufferAttribute).copy(g.attributes.uv as THREE.BufferAttribute);
  m.geometry.attributes.uv.needsUpdate = true;
  g.dispose();
}
