import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { contactShadow, damp, light, mesh, plinth } from './kit';
import { note, segmented, slider } from '../ui/controls';
import { model, place } from '../world/models';

// Generische Voxel-Objekte (16 × 16 Sprites, extrudiert). Keine Assets aus der Mod.
const PALETTE: Record<string, [number, number, number, number]> = {
  // r, g, b, Metallanteil
  k: [0.10, 0.10, 0.12, 0.2], s: [0.78, 0.80, 0.84, 1], S: [0.95, 0.96, 0.98, 1], b: [0.42, 0.28, 0.16, 0],
  g: [0.86, 0.66, 0.30, 1], G: [1.0, 0.86, 0.45, 1], r: [0.62, 0.12, 0.16, 0.1], p: [0.55, 0.42, 0.95, 0.3], d: [0.30, 0.32, 0.36, 0.8]
};

const SPRITES: Record<string, string[]> = {
  sword: [
    '..............kk', '.............kSk', '............kSsk', '...........kSsk.', '..........kSsk..', '.........kSsk...',
    '........kSsk....', '.......kSsk.....', '..kk..kSsk......', '..kgkkSsk.......', '...kgSsk........', '...kbgk.........',
    '..kbkkgk........', '.kbk..kgk.......', 'kgk....kk.......', 'kk..............'
  ],
  chest: [
    '................', '..kkkk....kkkk..', '.kdssdkkkkdssdk.', '.kdsssdddddsssdk', '.kddsssssssssddk', '..kdsssSSsssdk..',
    '..kdssSppSssdk..', '..kdsssSSsssdk..', '..kdssssssssdk..', '..kddsssssssddk.', '..kdssssssssdk..', '..kdsssddsssdk..',
    '..kddssssssddk..', '...kkddddddkk...', '.....kkkkkk.....', '................'
  ],
  trophy: [
    '................', '...kkkkkkkkkk...', '..kgGGGGGGGGgk..', 'kkkgGGGgGGGGgkkk', 'kg.kgGGGGGGgk.gk', 'kg.kgGGGGGGgk.gk',
    '.kgkkgGGGGgkkgk.', '..kk.kgGGgk.kk..', '......kggk......', '.......kk.......', '......kggk......', '.....kgGGgk.....',
    '....kkkkkkkk....', '....kddddddk....', '....kkkkkkkk....', '................'
  ]
};

const ITEMS = [
  { id: 'sword', label: 'Klinge' },
  { id: 'chest', label: 'Rüstung' },
  { id: 'trophy', label: 'Bossbelohnung' }
] as const;
type ItemId = typeof ITEMS[number]['id'];

/** Eigener Shader: wandernder Glanzstreifen (wie ein Verzauberungsschimmer), additiv über dem Objekt */
function glintMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uStrength: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vP;
      void main() {
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vP = (instanceMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      varying vec3 vP;
      void main() {
        float a = fract((vP.x + vP.y) * 1.4 - uTime * 0.35);
        float b = fract((vP.x - vP.y * 0.6) * 2.1 + uTime * 0.22);
        float s = smoothstep(0.0, 0.08, a) * smoothstep(0.22, 0.08, a) + 0.6 * smoothstep(0.0, 0.05, b) * smoothstep(0.12, 0.05, b);
        gl_FragColor = vec4(vec3(0.55, 0.38, 1.0) * s * uStrength * 0.85, 1.0);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });
}

function voxelize(sprite: string[], size: number, depth: number, glint: THREE.ShaderMaterial) {
  const cells: { x: number; y: number; c: [number, number, number, number] }[] = [];
  sprite.forEach((line, y) => [...line].forEach((ch, x) => { if (PALETTE[ch]) cells.push({ x, y, c: PALETTE[ch] }); }));
  const geo = new THREE.BoxGeometry(size, size, depth);
  const metal = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.28 }), cells.length);
  const matte = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.7 }), cells.length);
  const glow = new THREE.InstancedMesh(geo, glint, cells.length);
  const m = new THREE.Matrix4();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const col = new THREE.Color();
  cells.forEach((cell, i) => {
    m.makeTranslation((cell.x - 7.5) * size, (7.5 - cell.y) * size, 0);
    const isMetal = cell.c[3] > 0.5;
    col.setRGB(cell.c[0], cell.c[1], cell.c[2], THREE.SRGBColorSpace);
    metal.setMatrixAt(i, isMetal ? m : hidden);
    matte.setMatrixAt(i, isMetal ? hidden : m);
    metal.setColorAt(i, col);
    matte.setColorAt(i, col);
    glow.setMatrixAt(i, m);
  });
  metal.castShadow = matte.castShadow = true;
  const g = new THREE.Group();
  g.add(metal, matte, glow);
  return { group: g, glow };
}

export function createCVP(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();
  const glint = glintMaterial();
  const stands: { id: ItemId; pivot: THREE.Group; glow: THREE.InstancedMesh; lift: number }[] = [];
  const xs = [-2.4, 0, 2.4];
  ITEMS.forEach((it, i) => {
    const base = plinth(mats, 1.1, 1.1, 1.1);
    base.position.set(xs[i], 0, -6.2);
    root.add(base);
    const pivot = new THREE.Group();
    pivot.position.set(xs[i], 2.15, -6.2);
    root.add(pivot);
    const v = voxelize(SPRITES[it.id], 0.085, 0.085, glint);
    pivot.add(v.group);
    // Halter aus Messing
    const rod = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), mats.brass);
    rod.position.set(xs[i], 1.32, -6.2);
    root.add(rod);
    stands.push({ id: it.id, pivot, glow: v.glow, lift: 0 });
  });
  // Waffenwand: Messingleisten rechts neben der Raumnummer, daran Rundschilde mit gekreuzten Schwertern
  for (let i = 0; i < 2; i++) {
    const strip = mesh(new THREE.BoxGeometry(7, 0.025, 0.06), mats.brass);
    strip.position.set(1.9, 3.85 + i * 1.7, -10.95);
    root.add(strip);
  }
  const at = (x: number, y: number, z: number, rz: number, k: number) => new THREE.Matrix4().makeRotationZ(rz).scale(new THREE.Vector3(k, k, k)).setPosition(x, y, z);
  const shieldX = [-0.5, 1.9, 4.3];
  const blades = model('waffenkammer/schwert', mats, {}, shieldX.flatMap((x) => [-1, 1].map((s) => at(x + s * 0.37, 4.31, -10.9 + s * 0.012, s * 0.72, 1.25))));
  const shields = model('waffenkammer/schild', mats, {}, shieldX.map((x) => at(x, 4.7, -10.78, 0, 0.74)));
  if (blades && shields) root.add(blades, shields);
  // Schmiedeecke und Ständer mit Stangenwaffen
  if (place(root, 'waffenkammer/amboss', mats, {}, 4.1, 0, -8.7, 0.5)) {
    const shade = contactShadow(1.3, 1.3, 0.6);
    shade.position.set(4.1, 0.004, -8.7);
    root.add(shade);
    place(root, 'waffenkammer/hammer', mats, {}, 4.1, 0, -8.7, 0.5);
    place(root, 'waffenkammer/staender', mats, {}, -4.6, 0, -9.7, 0.25);
  }

  let selected: ItemId = 'sword';
  let glintOn = true, rotSpeed = 0.5;
  let gl = 1;

  return {
    project,
    root,
    accent: '#d7c8ff',
    focus: new THREE.Vector3(0, 1.8, -6.2),
    view: new THREE.Vector3(0.8, 2.6, 1.0),
    light: light([0, 6.9, -4.5], [0, 1.8, -6.2], 0xfff0e2, 180, 0.55),
    update(dt, t) {
      gl = damp(gl, glintOn ? 1 : 0, 4, dt);
      glint.uniforms.uTime.value = t;
      glint.uniforms.uStrength.value = gl;
      for (const s of stands) {
        const on = s.id === selected;
        s.lift = damp(s.lift, on ? 1 : 0, 3, dt);
        s.pivot.position.y = 2.15 + s.lift * 0.25 + Math.sin(t * 1.2 + s.pivot.position.x) * 0.02;
        s.pivot.rotation.y += dt * rotSpeed * (0.3 + s.lift);
        s.pivot.scale.setScalar(1 + s.lift * 0.18);
        s.glow.visible = gl > 0.01;
      }
    },
    buildControls(host) {
      segmented<ItemId>(host, 'Objekt', ITEMS.map((i) => ({ value: i.id, label: i.label })), selected, (v) => { selected = v; });
      segmented<'on' | 'off'>(host, 'Schimmer-Shader', [{ value: 'on', label: 'An' }, { value: 'off', label: 'Aus' }], 'on', (v) => { glintOn = v === 'on'; });
      slider(host, 'Drehung', 0, 2, 0.05, rotSpeed, (v) => { rotSpeed = v; }, (v) => `${v.toFixed(2)}`);
      note(host, 'Die drei Objekte sind generische 16 × 16-Pixelvorlagen, als Voxel extrudiert. Es sind keine Assets aus Create Vanilla Plus. Welche Waffen, Rüstungen und Belohnungen die Mod genau hat, ist hier nicht hinterlegt.');
    }
  };
}
