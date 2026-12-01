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
 * Legt Schalungsfugen und Ankerlöcher über den Scan. Eine Kachel = 3.6 × 3.6 m,
 * Paneele 1.8 × 0.9 m wie bei Sichtbeton üblich.
 */
function formwork(img: ImageBitmap, kind: 'color' | 'rough', dark: boolean): HTMLCanvasElement {
  const s = img.width;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  if (kind === 'color' && dark) g.filter = 'brightness(0.55) contrast(1.05)';
  else if (kind === 'color') g.filter = 'brightness(0.8) saturate(0.3) contrast(1.12)';
  g.drawImage(img, 0, 0);
  g.filter = 'none';
  const pw = s / 2, ph = s / 4;
  const line = Math.max(1, s / 1024);
  // Fugen: dunkler und rauer
  g.fillStyle = kind === 'color' ? 'rgba(20,18,16,0.3)' : 'rgba(255,255,255,0.35)';
  for (let i = 0; i <= 2; i++) g.fillRect(i * pw - line, 0, line * 2, s);
  for (let j = 0; j <= 4; j++) g.fillRect(0, j * ph - line, s, line * 2);
  // Ankerlöcher: sechs pro Paneel
  const r = s * 0.0038;
  for (let px = 0; px < 2; px++) for (let py = 0; py < 4; py++) {
    for (const fx of [1 / 6, 1 / 2, 5 / 6]) for (const fy of [1 / 4, 3 / 4]) {
      const x = px * pw + fx * pw, y = py * ph + fy * ph;
      const grd = g.createRadialGradient(x, y, 0, x, y, r * 1.8);
      if (kind === 'color') {
        grd.addColorStop(0, 'rgba(12,11,10,0.7)'); grd.addColorStop(0.45, 'rgba(24,22,20,0.38)'); grd.addColorStop(1, 'rgba(30,28,26,0)');
      } else {
        grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      }
      g.fillStyle = grd;
      g.beginPath(); g.arc(x, y, r * 1.8, 0, Math.PI * 2); g.fill();
    }
  }
  return c;
}

/** Fugen im Estrich alle 6 m; der Scan bekommt einen polierten, dunkleren Ton */
function polishedFloor(img: ImageBitmap, kind: 'color' | 'rough'): HTMLCanvasElement {
  const s = img.width;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  // Rauheit des Scans stark absenken: polierter Estrich glänzt, behält aber die Wolken
  g.filter = kind === 'color' ? 'brightness(0.46) saturate(0.35) contrast(1.08)' : 'brightness(0.42) contrast(1.25)';
  g.drawImage(img, 0, 0);
  g.filter = 'none';
  const line = Math.max(1.5, s / 700);
  g.fillStyle = kind === 'color' ? 'rgba(8,8,8,0.55)' : 'rgba(255,255,255,0.7)';
  g.fillRect(0, 0, s, line);
  g.fillRect(0, 0, line, s);
  return c;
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
  let darkMap: THREE.Texture, darkRough: THREE.Texture;
  let floorMap: THREE.Texture, floorRough: THREE.Texture, floorNormal: THREE.Texture;
  try {
    const [wc, wr, wn, fc, fr, fn] = await Promise.all(
      ['wall_color', 'wall_rough', 'wall_normal', 'floor_color', 'floor_rough', 'floor_normal'].map((n) => loadBitmap(`${base}${n}_${tag}.webp`))
    );
    wallMap = toTexture(formwork(wc, 'color', false), true, anisotropy);
    wallRough = toTexture(formwork(wr, 'rough', false), false, anisotropy);
    wallNormal = toTexture(wn, false, anisotropy);
    darkMap = toTexture(formwork(wc, 'color', true), true, anisotropy);
    darkRough = wallRough;
    floorMap = toTexture(polishedFloor(fc, 'color'), true, anisotropy);
    floorRough = toTexture(polishedFloor(fr, 'rough'), false, anisotropy);
    floorNormal = toTexture(fn, false, anisotropy);
  } catch (e) {
    // Offline oder Datei fehlt: prozedurale Oberflächen statt leerer Wände
    console.warn('Texturen nicht geladen, prozedural weiter', e);
    source = 'procedural';
    const wall = concreteSet(texSize, 11, 0.56, true);
    const dark = concreteSet(texSize / 2, 23, 0.34, false);
    const fl = floorSet(texSize, 5);
    wallMap = wall.map; wallRough = wall.roughnessMap; wallNormal = wall.normalMap;
    darkMap = dark.map; darkRough = dark.roughnessMap;
    floorMap = fl.map; floorRough = fl.roughnessMap; floorNormal = fl.normalMap;
  }
  const brushed = brushedRoughness(texSize / 2, 3);
  // Scans werden ohne flipY hochgeladen, dadurch kippt die V-Achse: grünen Normalenkanal spiegeln
  const ny = source === 'scan' ? -1 : 1;

  const concrete = new THREE.MeshStandardMaterial({
    map: wallMap, roughnessMap: wallRough, normalMap: wallNormal,
    normalScale: new THREE.Vector2(1.1, 1.1 * ny), roughness: 1, metalness: 0
  });
  addMacroVariation(concrete, 0.22, true);
  const concreteDark = new THREE.MeshStandardMaterial({
    map: darkMap, roughnessMap: darkRough, normalMap: wallNormal,
    normalScale: new THREE.Vector2(0.8, 0.8 * ny), roughness: 0.95, metalness: 0
  });
  addMacroVariation(concreteDark, 0.12, false);
  const floor = new THREE.MeshStandardMaterial({
    map: floorMap, roughnessMap: floorRough, normalMap: floorNormal,
    normalScale: new THREE.Vector2(0.35, 0.35 * ny), roughness: 1, metalness: 0, envMapIntensity: 1.25
  });
  addMacroVariation(floor, 0.18, false);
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
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.04, transmission: 1, thickness: 0.06, ior: 1.5,
    transparent: false, envMapIntensity: 1.4, specularIntensity: 1
  });
  const frostedGlass = new THREE.MeshPhysicalMaterial({
    color: 0xe8eef0, metalness: 0, roughness: 0.38, transmission: 1, thickness: 0.4, ior: 1.45,
    envMapIntensity: 1
  });
  const lightStrip = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.96, 0.9).multiplyScalar(3.2), toneMapped: true });

  // Klarlack und Anisotropie kosten pro Pixel deutlich; nur ab Stufe Hoch
  const premium: [THREE.MeshPhysicalMaterial, 'clearcoat' | 'anisotropy', number][] = [
    [blackMetal, 'clearcoat', blackMetal.clearcoat], [metal, 'anisotropy', metal.anisotropy], [brass, 'anisotropy', brass.anisotropy]
  ];
  const applyTier = (s: TierSettings) => {
    const rich = s.tier === 'high' || s.tier === 'ultra';
    for (const [m, key, v] of premium) { m[key] = rich ? v : 0; m.needsUpdate = true; }
    for (const g of [glass, frostedGlass]) {
      if (s.transmission) {
        g.transmission = 1; g.transparent = false; g.opacity = 1;
      } else {
        // Ohne Transmission als einfache Transparenz zeichnen (deutlich billiger)
        g.transmission = 0; g.transparent = true; g.opacity = g === glass ? 0.07 : 0.4;
      }
      g.needsUpdate = true;
    }
  };

  return { concrete, concreteDark, floor, metal, blackMetal, brass, glass, frostedGlass, lightStrip, source, applyTier };
}

/** Setzt UVs einer Box so, dass die Textur in Weltmetern skaliert (1 Kachel = tile m). */
export function worldUV(geo: THREE.BufferGeometry, tile: number): THREE.BufferGeometry {
  geo.computeBoundingBox();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    let u: number, v: number;
    if (ny > 0.5) { u = x; v = z; } else if (nx > 0.5) { u = z; v = y; } else { u = x; v = y; }
    uv.setXY(i, u / tile, v / tile);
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
