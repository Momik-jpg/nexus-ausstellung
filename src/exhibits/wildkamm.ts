import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { damp, glowPlane, light, mesh, contactShadow } from './kit';
import { button, note, readouts, segmented, el } from '../ui/controls';

// WILDKAMM als Inselmodell auf einem Sockel. Das Gelände entsteht mit demselben Verfahren wie im Spiel
// (games/wildkamm/src/logic/terrain.ts und rng.ts), verkleinert und überhöht. Kein Spielcode, keine eigenen Lichter.

/**
 * Adresse des Spiels; null, solange keine geprüfte Adresse feststeht (dann erscheint kein Link). Der Link öffnet dieselbe
 * Insel (?insel=). Am 10. Dezember 2026 geprüft: Die Adresse liefert WILDKAMM (Titel «WILDKAMM», auch mit ?insel=1337).
 */
export const WILDKAMM_URL: string | null = 'https://wildkamm.vercel.app/';

// --- Geländeverfahren aus WILDKAMM (gleiche Nummer, gleiche Insel) ---
const WORLD_SIZE = 640;
const MAX_HEIGHT = 46;
function hash2(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const smooth = (t: number) => t * t * (3 - 2 * t);
function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const tx = smooth(x - xi), ty = smooth(y - yi);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}
function fbm(x: number, y: number, seed: number, octaves = 5): number {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq, seed + i * 101);
    norm += amp; amp *= 0.5; freq *= 2.03;
  }
  return sum / norm;
}
function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export function heightAt(x: number, z: number, seed: number): number {
  const half = WORLD_SIZE / 2;
  const d = Math.hypot(x, z) / half;
  const wobble = (fbm(x * 0.006 + 40, z * 0.006 - 13, seed + 7, 3) - 0.5) * 0.3;
  const mask = 1 - smoothstep(0.4, 0.95, d + wobble);
  const lowland = 2 + fbm(x * 0.012, z * 0.012, seed, 5) * 11;
  const r = 1 - Math.abs(fbm(x * 0.005 + 9, z * 0.005 + 3, seed + 31, 4) * 2 - 1);
  const mountain = Math.pow(r, 4) * MAX_HEIGHT * (1 - smoothstep(0.15, 0.7, d + wobble));
  return -16 + (lowland + mountain + 16) * mask;
}
type Biome = 'wasser' | 'strand' | 'wiese' | 'wald' | 'fels' | 'gipfel';
function slopeAt(x: number, z: number, seed: number): number {
  const dx = heightAt(x + 1, z, seed) - heightAt(x - 1, z, seed);
  const dz = heightAt(x, z + 1, seed) - heightAt(x, z - 1, seed);
  return Math.hypot(dx, dz) / 2;
}
function biomeAt(x: number, z: number, seed: number, h = heightAt(x, z, seed)): Biome {
  if (h < 0) return 'wasser';
  if (h < 1.6) return 'strand';
  if (h > 30) return 'gipfel';
  if (slopeAt(x, z, seed) > 0.85 || h > 22) return 'fels';
  return fbm(x * 0.015 + 100, z * 0.015, seed + 55, 3) > 0.52 ? 'wald' : 'wiese';
}
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Modellmasse ---
/** Radius des Inselmodells (m) und Massstab Welt → Modell */
const R = 2.3;
const S = R / (WORLD_SIZE / 2);
/** Überhöhung: Die Insel wäre im Massstab sonst flach wie ein Blatt */
const EXAG = 2.4;
const BASE_Y = 1.0;
const SEA_FLOOR = -16;
const toY = (h: number) => BASE_Y + 0.05 + (h - SEA_FLOOR) * S * EXAG;
const WATER_Y = toY(0) - 0.004;
const CENTER = new THREE.Vector3(0, 0, -6.2);

const BIOME_COLOR: Record<Biome, number> = {
  wasser: 0xb8a77f, strand: 0xd8c690, wiese: 0x7fa356, wald: 0x3f6b3a, fels: 0x7c7770, gipfel: 0xe6e8ea
};

/** Färbt eine Geometrie und setzt sie an ihren Platz (wie die Modelle im Spiel) */
function part(g: THREE.BufferGeometry, color: number, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]) {
  const geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute('uv');
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
  const c = new THREE.Color(color), n = geo.getAttribute('position').count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
const merge = (parts: THREE.BufferGeometry[]) => { const g = mergeGeometries(parts)!; g.computeVertexNormals(); return g; };

type Time = 'day' | 'dusk' | 'night';
const TINT: Record<Time, number> = { day: 0xffffff, dusk: 0xffc89a, night: 0x3e4a78 };
const GLOW: Record<Time, number> = { day: 0.25, dusk: 0.7, night: 2.2 };

interface Island {
  group: THREE.Group;
  trees: number;
  camp: THREE.Vector3;
  dispose(): void;
}

export function createWildkamm(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();

  // Sockel: runde Betontrommel mit Metallkante, das Modell liegt darauf
  const plinthGeo = new THREE.CylinderGeometry(R + 0.25, R + 0.32, BASE_Y, 64);
  const drum = mesh(plinthGeo, mats.concreteDark);
  drum.position.set(CENTER.x, BASE_Y / 2, CENTER.z);
  const rim = mesh(new THREE.TorusGeometry(R + 0.26, 0.018, 6, 96), mats.metal, false);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(CENTER.x, BASE_Y + 0.01, CENTER.z);
  const shadow = contactShadow((R + 0.4) * 2.6, (R + 0.4) * 2.6, 0.55);
  shadow.position.set(CENTER.x, 0.003, CENTER.z);
  root.add(drum, rim, shadow);

  // Meer: flache Glasscheibe auf Höhe null
  const seaMat = new THREE.MeshStandardMaterial({ color: 0x2f6f86, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.72 });
  const sea = mesh(new THREE.CylinderGeometry(R + 0.2, R + 0.2, 0.01, 64), seaMat, false);
  sea.position.set(CENTER.x, WATER_Y, CENTER.z);
  sea.renderOrder = 2;
  root.add(sea);

  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 });
  const propMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
  const emberMat = new THREE.MeshStandardMaterial({ color: 0xff7a2a, emissive: 0xff4a10, emissiveIntensity: 1, flatShading: true, roughness: 0.6 });

  const treeGeo = merge([
    part(new THREE.CylinderGeometry(0.008, 0.012, 0.06, 5), 0x5b4129, [0, 0.03, 0]),
    part(new THREE.IcosahedronGeometry(0.045, 0), 0x2f5d34, [0, 0.085, 0], [0.3, 0.2, 0], [1, 0.9, 1])
  ]);
  const rockGeo = merge([part(new THREE.DodecahedronGeometry(0.03, 0), 0x8a8780, [0, 0.01, 0], [0.4, 0.3, 0], [1.2, 0.7, 1])]);

  // Basis im Massstab des Modells: Fundament, drei Wände, Dach, Lagerfeuer davor
  const hutGeo = merge([
    part(new THREE.BoxGeometry(0.16, 0.02, 0.16), 0x8a8780, [0, 0.01, 0]),
    part(new THREE.BoxGeometry(0.16, 0.09, 0.015), 0x7a5838, [0, 0.065, -0.072]),
    part(new THREE.BoxGeometry(0.015, 0.09, 0.16), 0x7a5838, [-0.072, 0.065, 0]),
    part(new THREE.BoxGeometry(0.015, 0.09, 0.16), 0x7a5838, [0.072, 0.065, 0]),
    part(new THREE.BoxGeometry(0.18, 0.015, 0.18), 0x5b4129, [0, 0.117, 0]),
    ...[0, 1, 2, 3].map((i) => part(new THREE.BoxGeometry(0.018, 0.008, 0.008), 0x3a2a1a, [Math.cos(i * 1.6) * 0.012, 0.004, 0.14 + Math.sin(i * 1.6) * 0.012], [0, i * 1.6, 0]))
  ]);
  const hut = new THREE.Mesh(hutGeo, propMat);
  hut.castShadow = true;
  const fire = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.03, 5), emberMat);
  fire.position.set(0, 0.018, 0.14);
  const fireGlow = glowPlane(0.3, 0.22, 0xff8a3a, 1);
  fireGlow.position.set(0, 0.1, 0.15);
  const camp = new THREE.Group();
  camp.add(hut, fire, fireGlow);
  root.add(camp);

  // Glutmähne: Katze mit Glutmähne, auf Modellgrösse (rund 6 cm lang)
  const cat = new THREE.Group();
  const catBody = new THREE.Mesh(merge([
    part(new THREE.BoxGeometry(0.85, 0.75, 2.1), 0x6b3020, [0, 1.15, -0.1]),
    part(new THREE.BoxGeometry(0.62, 0.55, 0.7), 0x7a3b22, [0, 1.55, 1.15]),
    part(new THREE.BoxGeometry(0.42, 0.3, 0.38), 0x4a2016, [0, 1.42, 1.62]),
    part(new THREE.CylinderGeometry(0.06, 0.1, 1.3, 5), 0x6b3020, [0, 1.35, -1.75], [-0.9, 0, 0]),
    ...[[0.3, 0.7], [-0.3, 0.7], [0.3, -0.8], [-0.3, -0.8]].map(([x, z]) => part(new THREE.BoxGeometry(0.22, 0.8, 0.22), 0x4a2016, [x, 0.4, z]))
  ]), propMat);
  catBody.castShadow = true;
  const maneParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    maneParts.push(part(new THREE.ConeGeometry(0.13, 0.65, 4), 0xffffff, [Math.cos(a) * 0.38, 1.6 + Math.sin(a) * 0.38, 0.7], [Math.sin(a) * 1.2 - 0.4, 0, -Math.cos(a) * 1.2]));
  }
  const mane = new THREE.Mesh(merge(maneParts), emberMat);
  cat.add(catBody, mane);
  cat.scale.setScalar(0.03);
  root.add(cat);

  // Schild an der Rückwand: Inselnummer
  const label = document.createElement('canvas');
  label.width = 512; label.height = 128;
  const lctx = label.getContext('2d')!;
  const labelTex = new THREE.CanvasTexture(label);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: labelTex, transparent: true }));
  plate.position.set(0, 2.15, -10.38);
  root.add(plate);

  let island: Island | null = null;
  let seed = 1337;
  let time: Time = 'day';
  let roam = true;
  const tint = new THREE.Color(1, 1, 1);
  let glow = GLOW.day;
  let active = false;
  let catAngle = 0;
  const catPos = new THREE.Vector3();
  let states: ReturnType<typeof readouts> | null = null;
  let playLink: HTMLAnchorElement | null = null;
  const playHref = () => `${WILDKAMM_URL}?insel=${seed}`;

  function drawLabel() {
    lctx.clearRect(0, 0, 512, 128);
    lctx.fillStyle = 'rgba(20,22,20,0.78)';
    lctx.fillRect(0, 0, 512, 128);
    lctx.fillStyle = '#e8f5dc';
    lctx.font = '600 44px "IBM Plex Sans", sans-serif';
    lctx.fillText('WILDKAMM', 28, 60);
    lctx.font = '28px "IBM Plex Mono", monospace';
    lctx.fillStyle = '#9fd27a';
    lctx.fillText(`Insel ${seed}`, 28, 104);
    labelTex.needsUpdate = true;
  }

  function buildIsland(s: number): Island {
    const group = new THREE.Group();
    group.position.copy(CENTER);
    // Gelände als Polargitter: Ringe von der Mitte zum Rand, Höhe und Biom aus dem Spielverfahren
    const RINGS = 44, SEGS = 112;
    const pos: number[] = [], col: number[] = [];
    const c = new THREE.Color();
    const sample = (ri: number, si: number) => {
      const r = (ri / RINGS) * R, a = (si / SEGS) * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const wx = x / S, wz = z / S;
      const h = Math.max(heightAt(wx, wz, s), SEA_FLOOR);
      const edge = ri === RINGS;
      c.setHex(BIOME_COLOR[biomeAt(wx, wz, s, h)]);
      return { x, y: (edge ? BASE_Y : toY(h)) - BASE_Y, z, r: c.r, g: c.g, b: c.b };
    };
    const grid: ReturnType<typeof sample>[][] = [];
    for (let ri = 0; ri <= RINGS; ri++) { grid.push([]); for (let si = 0; si < SEGS; si++) grid[ri].push(sample(ri, si)); }
    const push = (v: ReturnType<typeof sample>) => { pos.push(v.x, v.y, v.z); col.push(v.r, v.g, v.b); };
    for (let ri = 0; ri < RINGS; ri++) for (let si = 0; si < SEGS; si++) {
      const a = grid[ri][si], b = grid[ri][(si + 1) % SEGS], cc = grid[ri + 1][si], d = grid[ri + 1][(si + 1) % SEGS];
      push(a); push(d); push(cc);
      push(a); push(b); push(d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const terrain = mesh(geo, terrainMat);
    terrain.position.y = BASE_Y;
    group.add(terrain);

    // Bewuchs und Felsen: Zufallsraster wie im Spiel, aber dünner
    const rand = rng(s ^ 0x5eed);
    const trees: THREE.Matrix4[] = [], rocks: THREE.Matrix4[] = [];
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    let camp: { x: number; z: number; score: number } = { x: 0, z: 0, score: -Infinity };
    for (let i = 0; i < 2600 && trees.length < 260; i++) {
      const x = (rand() * 2 - 1) * (R - 0.08), z = (rand() * 2 - 1) * (R - 0.08);
      if (Math.hypot(x, z) > R - 0.08) continue;
      const wx = x / S, wz = z / S, h = heightAt(wx, wz, s), biome = biomeAt(wx, wz, s, h);
      const y = toY(h);
      const k = 0.75 + rand() * 0.6;
      q.setFromAxisAngle(up, rand() * Math.PI * 2);
      if (biome === 'wald' && rand() < 0.8) trees.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(k, k, k)));
      else if ((biome === 'fels' || biome === 'gipfel') && rand() < 0.35 && rocks.length < 80) rocks.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(k, k, k)));
      else if (biome === 'wiese') {
        // Lagerplatz: flache Wiese nahe der Mitte
        const score = -slopeAt(wx, wz, s) * 4 - Math.hypot(x, z) * 0.8;
        if (score > camp.score) camp = { x, z, score };
      }
    }
    const inst = (g: THREE.BufferGeometry, list: THREE.Matrix4[]) => {
      const im = new THREE.InstancedMesh(g, propMat, Math.max(1, list.length));
      list.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.count = list.length;
      im.castShadow = true;
      im.receiveShadow = true;
      group.add(im);
      return im;
    };
    inst(treeGeo, trees);
    inst(rockGeo, rocks);
    const campPos = new THREE.Vector3(camp.x, toY(heightAt(camp.x / S, camp.z / S, s)), camp.z);
    return {
      group, trees: trees.length, camp: campPos,
      dispose() { geo.dispose(); group.removeFromParent(); }
    };
  }

  function setIsland(s: number) {
    seed = s;
    island?.dispose();
    island = buildIsland(s);
    root.add(island.group);
    camp.position.copy(island.camp).add(CENTER);
    // Feuer zeigt zur Raummitte
    camp.rotation.y = Math.atan2(-island.camp.x, -island.camp.z);
    drawLabel();
    states?.('seed', String(s));
    states?.('trees', String(island.trees));
    if (playLink) { playLink.href = playHref(); playLink.textContent = `Insel ${s} in WILDKAMM spielen`; }
    void env.prepare(island.group);
  }
  setIsland(seed);

  function setTime(t: Time) {
    time = t;
    states?.('time', t === 'day' ? 'Tag' : t === 'dusk' ? 'Dämmerung' : 'Nacht');
  }

  return {
    project,
    root,
    accent: '#9fd27a',
    focus: new THREE.Vector3(0, 1.3, -6.2),
    view: new THREE.Vector3(0, 4.0, -1.4),
    light: light([0, 6.9, -4], [0, 1, -6.2], 0xfff2dc, 14, 0.6),
    update(dt, t) {
      tint.lerp(new THREE.Color(TINT[time]), 1 - Math.exp(-3 * dt));
      terrainMat.color.copy(tint);
      propMat.color.copy(tint);
      seaMat.color.setHex(0x2f6f86).multiply(tint);
      glow = damp(glow, GLOW[time], 3, dt);
      const flick = 0.9 + 0.1 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1);
      emberMat.emissiveIntensity = glow * 2 * flick;
      (fireGlow.material as THREE.MeshBasicMaterial).color.setHex(0xff8a3a).multiplyScalar(glow * flick);
      sea.position.y = WATER_Y + Math.sin(t * 0.8) * 0.002;
      if (!island) return;
      // Glutmähne: Kreis um das Lager oder Ruheplatz am Feuer
      const base = camp.position;
      let tx: number, tz: number;
      if (roam) {
        catAngle += dt * (active ? 0.35 : 0.15);
        tx = base.x + Math.cos(catAngle) * 0.32;
        tz = base.z + Math.sin(catAngle) * 0.32;
      } else {
        const off = new THREE.Vector3(0.06, 0, 0.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), camp.rotation.y);
        tx = base.x + off.x; tz = base.z + off.z;
      }
      const prev = catPos.clone();
      catPos.x = damp(catPos.x, tx, 4, dt);
      catPos.z = damp(catPos.z, tz, 4, dt);
      const lx = catPos.x - CENTER.x, lz = catPos.z - CENTER.z;
      catPos.y = toY(Math.max(heightAt(lx / S, lz / S, seed), 0));
      cat.position.copy(catPos);
      const v = catPos.clone().sub(prev);
      if (v.lengthSq() > 1e-9) cat.rotation.y = Math.atan2(v.x, v.z);
      mane.scale.setScalar(1 + 0.06 * Math.sin(t * 6));
    },
    buildControls(host) {
      states = readouts(host, [
        { key: 'seed', label: 'Inselnummer', value: String(seed) },
        { key: 'trees', label: 'Bäume', value: String(island?.trees ?? 0) },
        { key: 'time', label: 'Tageszeit', value: 'Tag' }
      ]);
      button(host, 'Neue Insel', () => { setIsland(1 + Math.floor(Math.random() * 99998)); env.toast(`Insel ${seed} gebaut`); }, 'primary');
      button(host, 'Insel 1337 (Testinsel des Spiels)', () => setIsland(1337));
      segmented<Time>(host, 'Tageszeit', [{ value: 'day', label: 'Tag' }, { value: 'dusk', label: 'Dämmerung' }, { value: 'night', label: 'Nacht' }], time, setTime);
      segmented<'roam' | 'rest'>(host, 'Glutmähne', [{ value: 'roam', label: 'Streift umher' }, { value: 'rest', label: 'Ruht am Feuer' }], roam ? 'roam' : 'rest', (v) => { roam = v === 'roam'; });
      if (WILDKAMM_URL) {
        const a = el('a', 'btn btn-ghost', `Insel ${seed} in WILDKAMM spielen`);
        a.href = playHref();
        a.target = '_blank';
        a.rel = 'noopener';
        host.append(a);
        playLink = a;
      }
      note(host, 'Die Insel entsteht mit demselben Geländeverfahren wie im Spiel, verkleinert und überhöht. Basis, Glutmähne und Tageszeit sind ein Modell für NEXUS, nicht das Spiel selbst.');
      setTime(time);
    },
    onEnter() { active = true; },
    onLeave() { active = false; },
    showPoint(key) {
      if (key === 'nacht') setTime('night');
      if (key === 'insel1337') setIsland(1337);
    }
  };
}
