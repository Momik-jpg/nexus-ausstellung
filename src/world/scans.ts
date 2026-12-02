// Fotogescannte Oberflächen von Poly Haven (CC0): Laminatboden, Eichenfurnier, Putz, Schiefer.
// Die Texturen laden im Hintergrund; bis dahin (oder falls eine Datei fehlt) zeigt das Material seine Grundfarbe.
import * as THREE from 'three';

export type ScanName = 'wood' | 'oak' | 'plaster' | 'slate';

let tag: 'hi' | 'lo' = 'hi';
let anisotropy = 4;
const loader = new THREE.TextureLoader();
const cache = new Map<string, THREE.Texture>();

/** Einmal beim Start: Auflösung und Filterung für alle Scans festlegen */
export function configureScans(small: boolean, aniso: number) { tag = small ? 'lo' : 'hi'; anisotropy = aniso; }

function tex(name: ScanName, kind: 'color' | 'rough' | 'normal'): THREE.Texture {
  const key = `${name}_${kind}`;
  let t = cache.get(key);
  if (!t) {
    t = loader.load(`${import.meta.env.BASE_URL}textures/${key}_${tag}.webp`, undefined, undefined, () => console.warn(`Textur ${key} nicht geladen`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anisotropy;
    if (kind === 'color') t.colorSpace = THREE.SRGBColorSpace;
    cache.set(key, t);
  }
  return t;
}

/** Material aus einem Scan. Die Kachelgrösse steuert die Geometrie über ihre UV-Koordinaten. */
export function scanMaterial(name: ScanName, opts: { color?: THREE.ColorRepresentation; roughness?: number; normal?: number; env?: number } = {}): THREE.MeshStandardMaterial {
  const n = opts.normal ?? 1;
  return new THREE.MeshStandardMaterial({
    map: tex(name, 'color'), roughnessMap: tex(name, 'rough'), normalMap: tex(name, 'normal'),
    normalScale: new THREE.Vector2(n, n), color: opts.color ?? 0xffffff, roughness: opts.roughness ?? 1, metalness: 0,
    envMapIntensity: opts.env ?? 0.8
  });
}
