// Gegenstände aus dem Mod-Projekt UMR (Waffen, Rüstungen, Trophäe) für Raum 09. Quelle und Lizenz: public/models/umr/HERKUNFT.txt,
// erzeugt mit modelle/umr.mjs. Fehlt die Datei, liefert gear() null und der Raum zeigt leere Sockel mit Hinweis.
import * as THREE from 'three';

/** Je Fläche 4 Ecken × xyz, u0 v0 u1 v1, 1 = selbstleuchtend */
type Quad = number[];
export type GearId = 'true_celestial_sword' | 'true_void_sword' | 'true_living_axe' | 'schleimkern_schwert' | 'netherite_slime_core_sword'
  | 'celestial_slime_core_sword' | 'king_slime_trophy' | 'true_celestial_armor' | 'true_void_armor';

const BASE = `${import.meta.env.BASE_URL}models/umr/`;
let items: Record<GearId, Record<string, Quad[]>> | null = null;
let loading: Promise<void> | null = null;
const materials = new Map<string, THREE.Material>();

/** Lädt die Flächen vorab; schlägt nie fehl */
export function preloadGear(): Promise<void> {
  loading ??= fetch(`${BASE}gegenstaende.json`)
    .then((r) => { if (!r.ok) throw new Error(`gegenstaende.json: ${r.status}`); return r.json(); })
    .then((j) => { items = j; })
    .catch((e) => console.warn('UMR-Gegenstände nicht geladen', e));
  return loading;
}

function pixels(name: string): THREE.Texture {
  const t = new THREE.TextureLoader().load(`${BASE}gegenstaende/${name}.png`);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function materialFor(name: string, glow: boolean): THREE.Material {
  const key = `${name}${glow ? '|glow' : ''}`;
  let m = materials.get(key);
  if (!m) {
    const map = pixels(name), worn = name.includes('_layer_');
    m = new THREE.MeshStandardMaterial({
      // Etwas gedämpft: weisse Platten sollen im Raumlicht nicht überstrahlen
      map, color: 0xc4c4c4, alphaTest: 0.5, roughness: 0.62, metalness: 0.08, side: worn ? THREE.DoubleSide : THREE.FrontSide,
      // Leuchtende Pixel wie im Spiel: bei Rüstungen eine eigene Maske, bei Waffen ganze Flächen
      ...(worn ? { emissiveMap: pixels(`${name}_glow`), emissive: 0xffffff, emissiveIntensity: 0.3 } : glow ? { emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.3 } : {})
    });
    m.userData.shared = true;
    materials.set(key, m);
  }
  return m;
}

/** Baut einen Gegenstand; Einheit Meter bei 16 Pixeln = 1 m. @returns null, wenn die Daten fehlen */
export function gear(id: GearId): THREE.Group | null {
  if (!items) return null;
  const g = new THREE.Group();
  g.name = id;
  for (const [name, quads] of Object.entries(items[id])) {
    for (const glow of [0, 1]) {
      const list = quads.filter((q) => q[16] === glow);
      if (!list.length) continue;
      const pos = new Float32Array(list.length * 12), nor = new Float32Array(list.length * 12), uv = new Float32Array(list.length * 8);
      const index: number[] = [];
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      list.forEach((q, i) => {
        for (let k = 0; k < 12; k++) pos[i * 12 + k] = q[k] / 16;
        a.fromArray(q, 0); b.fromArray(q, 3).sub(a); c.fromArray(q, 6).sub(a);
        const n = c.cross(b).normalize();
        for (let k = 0; k < 4; k++) n.toArray(nor, i * 12 + k * 3);
        const [u0, v0, u1, v1] = q.slice(12, 16);
        uv.set([u0, 1 - v0, u1, 1 - v0, u0, 1 - v1, u1, 1 - v1], i * 8);
        const p = i * 4;
        index.push(p, p + 2, p + 1, p + 2, p + 3, p + 1);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(index);
      const m = new THREE.Mesh(geo, materialFor(name, glow === 1));
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
  }
  return g;
}
