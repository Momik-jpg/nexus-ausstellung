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
  applyTier(s: TierSettings): void;
}

function withRepeat<T extends THREE.Texture>(t: T, x: number, y: number): T {
  const c = t.clone();
  c.needsUpdate = true;
  c.repeat.set(x, y);
  return c;
}

export function createMaterials(texSize: number): Materials {
  const wall = concreteSet(texSize, 11, 0.56, true);
  const dark = concreteSet(texSize / 2, 23, 0.34, false);
  const fl = floorSet(texSize, 5);
  const brushed = brushedRoughness(texSize / 2, 3);

  const concrete = new THREE.MeshStandardMaterial({
    map: wall.map, roughnessMap: wall.roughnessMap, normalMap: wall.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1, metalness: 0
  });
  const concreteDark = new THREE.MeshStandardMaterial({
    map: dark.map, roughnessMap: dark.roughnessMap, normalMap: dark.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6), roughness: 1, metalness: 0
  });
  const floor = new THREE.MeshStandardMaterial({
    map: withRepeat(fl.map, 1, 1), roughnessMap: fl.roughnessMap, normalMap: fl.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4), roughness: 1, metalness: 0, envMapIntensity: 1.2
  });
  const metal = new THREE.MeshPhysicalMaterial({
    color: 0xb9bcc0, metalness: 1, roughness: 1, roughnessMap: brushed,
    anisotropy: 0.7, anisotropyRotation: 0, clearcoat: 0
  });
  const blackMetal = new THREE.MeshPhysicalMaterial({
    color: 0x18191b, metalness: 0.9, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.4
  });
  const brass = new THREE.MeshPhysicalMaterial({
    color: 0xc9a46a, metalness: 1, roughness: 0.28, roughnessMap: brushed, anisotropy: 0.5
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

  const applyTier = (s: TierSettings) => {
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

  return { concrete, concreteDark, floor, metal, blackMetal, brass, glass, frostedGlass, lightStrip, applyTier };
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
