// Modell-Schau: zeigt die Block-Gestalten (Tiere, Spielfigur, Bäume, Pflanzen) mit ihren Animationen (modelle.html)
// ?only=a,b  ?anim=gehen  ?t=1.2 (Standbild)  ?yaw=0.6  ?row (alle nebeneinander)
import * as THREE from 'three';
import { buildVoxel, type VoxelModel } from './game/voxel.ts';
import { blockProp, blockStructure } from './game/blockprops.ts';
import { modelScale } from './game/views.ts';
import { SPECIES, type SpeciesId } from './logic/creatures.ts';

const q = new URLSearchParams(location.search);
const CREATURES = ['spieler', ...Object.keys(SPECIES)];
const PROPS = ['baum', 'baum:1', 'baum:2', 'baum2', 'tanne', 'palme', 'riese', 'stein', 'erz', 'busch', 'faser', 'gras', 'blumen', 'farn', 'blattpflanze', 'mais'];
const names = q.get('only')?.split(',') ?? [...CREATURES, ...PROPS];

const canvas = document.getElementById('gl') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9cc4dc);
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 300);
scene.add(new THREE.HemisphereLight(0xd8ecff, 0x4a5a2a, 1.1));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
sun.position.set(12, 22, 15);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0x6fa83c }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

type Entry = { name: string; root: THREE.Object3D; v?: VoxelModel };
const entries: Entry[] = [];
let current = 0;
let anim = q.get('anim') ?? 'stehen';

for (const name of names) {
  let e: Entry;
  if (CREATURES.includes(name)) {
    const v = buildVoxel(name as SpeciesId | 'spieler');
    if (name !== 'spieler') v.root.scale.setScalar(modelScale(name as SpeciesId));
    if (v.saddle && q.has('sattel')) v.saddle.visible = true;
    e = { name, root: v.root, v };
  } else {
    // bau:wand usw. zeigt Bauteile
    const p = name.startsWith('bau:') ? blockStructure(name.slice(4)) : blockProp(name);
    const m = new THREE.Mesh(p.geometry, p.materials);
    m.castShadow = true;
    e = { name, root: m };
  }
  scene.add(e.root);
  entries.push(e);
}

function frame(e: Entry) {
  const box = new THREE.Box3().setFromObject(e.root);
  return { c: box.getCenter(new THREE.Vector3()), r: Math.max(1, box.getSize(new THREE.Vector3()).length()) };
}

function play(e: Entry, name: string) {
  if (!e.v) return;
  if (['angriff', 'bruellen', 'feuer', 'schlag', 'sprung'].includes(name)) {
    e.v.anim.loop('stehen');
    e.v.anim.once(name);
  } else e.v.anim.loop(name, 1, 0);
}

function show(i: number) {
  current = i;
  entries.forEach((e, k) => (e.root.visible = k === i || q.has('row')));
  document.getElementById('name')!.textContent = entries[i].name;
  play(entries[i], anim);
  document.querySelectorAll('#ui button').forEach((b, k) => b.classList.toggle('on', k === i));
}

const ui = document.getElementById('ui')!;
entries.forEach((e, i) => {
  const b = document.createElement('button');
  b.textContent = e.name;
  b.onclick = () => show(i);
  ui.append(b);
});
for (const a of ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen', 'fressen', 'feuer', 'fliegen', 'schlag', 'sprung', 'schwimmen', 'reiten']) {
  const b = document.createElement('button');
  b.textContent = '▶ ' + a;
  b.onclick = () => {
    anim = a;
    show(current);
  };
  ui.append(b);
}
if (q.has('row')) {
  let x = 0;
  for (const e of entries) {
    const { r } = frame(e);
    e.root.position.x = x + r * 0.3;
    x += r * 0.62;
    play(e, anim);
  }
}
show(Math.max(0, names.indexOf(q.get('show') ?? names[0])));
(window as unknown as { gallery: unknown }).gallery = { ready: true, entries: entries.map((e) => e.name) };

const clock = new THREE.Clock();
const still = q.has('t');
if (still) for (const e of entries) e.v?.anim.update(Number(q.get('t')));
function loop() {
  const dt = clock.getDelta();
  if (!still) for (const e of entries) e.v?.anim.update(dt);
  const w = innerWidth;
  const h = innerHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const e = entries[current];
  if (e) {
    let c: THREE.Vector3;
    let r: number;
    if (q.has('row')) {
      const b = new THREE.Box3();
      entries.forEach((x) => b.expandByObject(x.root));
      c = b.getCenter(new THREE.Vector3());
      r = b.getSize(new THREE.Vector3()).length() * 0.5;
    } else ({ c, r } = frame(e));
    const yaw = Number(q.get('yaw') ?? 0.6);
    camera.position.set(c.x + Math.sin(yaw) * r * 1.2, c.y + r * 0.35, c.z + Math.cos(yaw) * r * 1.2);
    camera.lookAt(c);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
loop();
