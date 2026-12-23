import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { box, contactShadow, damp, light, mesh, plinth, touchSpots } from './kit';
import { note, segmented, slider } from '../ui/controls';
import { place } from '../world/models';
import { gear, type GearId } from '../world/gear';
import { scanMaterial } from '../world/scans';

type ItemId = 'sword' | 'armor' | 'trophy';
type SetId = 'celestial' | 'void';
const ITEMS: { value: ItemId; label: string }[] = [{ value: 'sword', label: 'Waffe' }, { value: 'armor', label: 'Rüstung' }, { value: 'trophy', label: 'Trophäe' }];
const SETS: { value: SetId; label: string }[] = [{ value: 'celestial', label: 'Celestial' }, { value: 'void', label: 'Void' }];
const Z = -6.2;

/** Schimmer wie auf verzauberten Gegenständen: ein zurückhaltender, wandernder Streifen über der Oberfläche */
function glintMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uStrength: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vP;
      void main() {
        vP = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      varying vec3 vP;
      void main() {
        // Auf das Pixelraster der Modelle gerundet, damit der Streifen zum Stil passt
        vec3 p = floor(vP * 16.0) / 16.0;
        float a = fract((p.x + p.y + p.z) * 0.9 - uTime * 0.25);
        float s = smoothstep(0.0, 0.1, a) * smoothstep(0.26, 0.1, a);
        gl_FragColor = vec4(vec3(0.34, 0.2, 0.62) * s * uStrength * 0.45, 1.0);
      }
    `,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1
  });
}

/** Figur aus hellem Eichenholz, auf dem die Rüstung sitzt (Masse wie die Spielfigur, 16 Pixel = 1 m) */
function mannequin(mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const parts: [number, number, number, number, number, number][] = [
    // Mitte x, Unterkante y, Mitte z, Breite, Höhe, Tiefe in Pixeln
    [0, 24.2, 0, 6.6, 6.8, 6.6], [0, 12, 0, 7, 12, 3], [-6, 13, 0, 2.6, 10.6, 2.6], [6, 13, 0, 2.6, 10.6, 2.6], [-1.9, 0, 0, 2.8, 12, 2.8], [1.9, 0, 0, 2.8, 12, 2.8]
  ];
  for (const [x, y, z, w, h, d] of parts) {
    const m = mesh(box(w / 16, h / 16, d / 16), mat);
    m.position.set(x / 16, (y + h / 2) / 16, z / 16);
    g.add(m);
  }
  return g;
}

const lamps = new Map<THREE.Material, THREE.Material>();
/** Kopie des Materials mit warmem Lampenlicht über der eigenen Textur */
function underLamp(src: THREE.MeshStandardMaterial): THREE.Material {
  let m = lamps.get(src);
  if (!m) {
    const c = src.clone();
    if (!src.emissiveMap) { c.emissiveMap = src.map; c.emissive.set(0xffd9a8); c.emissiveIntensity = 0.34; }
    c.userData.shared = true;
    lamps.set(src, m = c);
  }
  return m;
}

/** Messingschild mit dem Namen der Waffe, 1,4 m breit */
function nameplate(text: string): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 168;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1d1510';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#ffe2b0';
  g.font = '600 90px "IBM Plex Sans", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 4, 980);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.23), new THREE.MeshBasicMaterial({ map, color: 0xd8d8d8 }));
}

export function createCVP(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();
  const glint = glintMaterial();
  const glints: THREE.Mesh[] = [];

  const withGlint = (id: GearId): THREE.Group | null => {
    const g = gear(id);
    for (const m of [...(g?.children ?? [])] as THREE.Mesh[]) {
      const o = new THREE.Mesh(m.geometry, glint);
      o.visible = false;
      glints.push(o);
      g!.add(o);
    }
    return g;
  };

  const stands: { id: ItemId; pivot: THREE.Group; lift: number; float: boolean; y: number }[] = [];
  const bySet: Record<SetId, THREE.Object3D[]> = { celestial: [], void: [] };
  const stand = (id: ItemId, x: number, w: number, h: number, y: number, float: boolean) => {
    const base = plinth(mats, w, h, w);
    base.position.set(x, 0, Z);
    root.add(base);
    const pivot = new THREE.Group();
    pivot.position.set(x, y, Z);
    root.add(pivot);
    stands.push({ id, pivot, lift: 0, float, y });
    return pivot;
  };

  const swords = stand('sword', -2.6, 1.05, 0.6, 0.86, true);
  const armour = stand('armor', 0, 1.5, 0.4, 0.42, false);
  const trophy = stand('trophy', 2.7, 1.05, 0.95, 0.97, false);

  let loaded = false;
  for (const set of ['celestial', 'void'] as SetId[]) {
    const blade = withGlint(`true_${set}_sword`), suit = withGlint(`true_${set}_armor`);
    if (!blade || !suit) continue;
    loaded = true;
    blade.position.y = 0.52;
    blade.scale.setScalar(1.3);
    suit.scale.setScalar(1.12);
    swords.add(blade);
    armour.add(suit);
    bySet[set].push(blade, suit);
  }
  if (loaded) {
    const body = mannequin(scanMaterial('oak', { color: 0xe8d6bb, roughness: 0.8, normal: 0.5 }));
    body.scale.setScalar(1.12);
    armour.add(body);
    const cup = withGlint('king_slime_trophy')!;
    cup.rotation.y = Math.PI;
    cup.scale.setScalar(1.25);
    trophy.add(cup);
  }

  // Waffenwand: weitere Waffen aus derselben Mod auf Messinghaltern
  const WALL: [GearId, number, string][] = [['schleimkern_schwert', -1, 'Schleimkern-Schwert'], ['netherite_slime_core_sword', 0.95, 'Netherite-Schleimkern'], ['celestial_slime_core_sword', 2.9, 'Celestial-Schleimkern'], ['true_living_axe', 4.85, 'True Living Axe']];
  for (const [id, x, name] of WALL) {
    const g = gear(id);
    if (!g) break;
    g.position.set(x, 3.75, -10.78);
    g.scale.setScalar(1.25);
    // Die Bildleuchte darüber steckt im vorberechneten Raumlicht; die Waffe selbst bekommt ihren Schein als eigenen Glanz
    for (const m of g.children as THREE.Mesh[]) m.material = underLamp(m.material as THREE.MeshStandardMaterial);
    root.add(g);
    const sign = nameplate(name);
    sign.position.set(x, 3.06, -10.95);
    root.add(sign);
    for (const y of [4.0, 4.95]) {
      const peg = mesh(new THREE.BoxGeometry(0.34, 0.05, 0.14), mats.brass);
      peg.position.set(x, y, -10.93);
      root.add(peg);
    }
  }

  // Schmiedeecke und Ständer mit Stangenwaffen
  if (place(root, 'waffenkammer/amboss', mats, {}, 4.4, 0, -8.9, 0.5)) {
    const shade = contactShadow(1.3, 1.3, 0.6);
    shade.position.set(4.4, 0.004, -8.9);
    root.add(shade);
    place(root, 'waffenkammer/hammer', mats, {}, 4.4, 0, -8.9, 0.5);
    place(root, 'waffenkammer/staender', mats, {}, -4.6, 0, -9.7, 0.25);
  }

  let selected: ItemId = 'sword', set: SetId = 'celestial';
  let glintOn = false, rotSpeed = 0.35, gl = 0;
  const showSet = () => { for (const s of ['celestial', 'void'] as SetId[]) for (const o of bySet[s]) o.visible = s === set; };
  showSet();

  let itemSeg: { set(v: ItemId): void } | null = null;
  const spots = touchSpots(root, stands.map((s) => ({
    at: [s.pivot.position.x, 1.5, Z] as [number, number, number], size: [1.5, 3, 1.4] as [number, number, number],
    act: () => { selected = s.id; itemSeg?.set(s.id); }
  })));

  return {
    project,
    root,
    accent: '#ffcf8a',
    tap: 'Klick auf ein Stück wählt es',
    hover: spots.hover,
    pointer: spots.pointer,
    focus: new THREE.Vector3(0, 1.75, Z),
    view: new THREE.Vector3(0.6, 2.5, 0.6),
    light: light([0, 6.9, -3.2], [0, 1.5, Z], 0xfff0e2, 80, 0.62),
    update(dt, t) {
      gl = damp(gl, glintOn ? 1 : 0, 4, dt);
      glint.uniforms.uTime.value = t;
      glint.uniforms.uStrength.value = gl;
      for (const m of glints) m.visible = gl > 0.01;
      for (const s of stands) {
        const on = s.id === selected;
        s.lift = damp(s.lift, on ? 1 : 0, 3, dt);
        if (s.float) s.pivot.position.y = s.y + Math.sin(t * 1.2) * 0.02;
        // Der gewählte Gegenstand dreht sich, die anderen drehen sich zur Vorderseite zurück
        if (on) s.pivot.rotation.y += dt * rotSpeed;
        else s.pivot.rotation.y = damp(Math.atan2(Math.sin(s.pivot.rotation.y), Math.cos(s.pivot.rotation.y)), 0, 2, dt);
        s.pivot.scale.setScalar(1 + s.lift * 0.06);
      }
    },
    buildControls(host) {
      itemSeg = segmented<ItemId>(host, 'Objekt', ITEMS, selected, (v) => { selected = v; });
      segmented<SetId>(host, 'Ausrüstung', SETS, set, (v) => { set = v; showSet(); });
      segmented<'on' | 'off'>(host, 'Schimmer-Shader', [{ value: 'on', label: 'An' }, { value: 'off', label: 'Aus' }], glintOn ? 'on' : 'off', (v) => { glintOn = v === 'on'; });
      slider(host, 'Drehung', 0, 2, 0.05, rotSpeed, (v) => { rotSpeed = v; }, (v) => `${v.toFixed(2)}`);
      note(host, loaded
        ? 'Waffen, Rüstungen und die King-Slime-Trophäe sind die Originalmodelle und Texturen aus der Mod UMR (© Andrin Maag, Aleksandar Nikolic und Mitwirkende). Von Create Vanilla Plus selbst sind hier keine Dateien hinterlegt.'
        : 'Die Modelle konnten nicht geladen werden, die Sockel bleiben deshalb leer.');
    }
  };
}
