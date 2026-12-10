// Modell-Schau: zeigt die Blender-Modelle aus public/models mit ihren Animationen (modelle.html)
import * as THREE from 'three';
import { CREATURE_MODELS, PROP_MODELS, loadModels } from './game/assets';

const q = new URLSearchParams(location.search);
const ALL: string[] = [...CREATURE_MODELS, ...PROP_MODELS];
const extra = (q.get('extra') ?? '').split(',').filter(Boolean);
const names = q.get('only')?.split(',') ?? [...ALL, ...extra];

const canvas = document.getElementById('gl') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9cc4dc);
scene.fog = new THREE.Fog(0x9cc4dc, 30, 80);
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 200);
scene.add(new THREE.HemisphereLight(0xd8ecff, 0x4a5a2a, 1.2));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
sun.position.set(12, 22, 15);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({ color: 0x6f8a4a, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const mixers: THREE.AnimationMixer[] = [];
type Entry = { name: string; root: THREE.Object3D; mixer?: THREE.AnimationMixer; clips: THREE.AnimationClip[]; size: number };
const entries: Entry[] = [];
let current = 0;
let anim = q.get('anim') ?? 'stehen';

function frame(e: Entry) {
  const box = new THREE.Box3().setFromObject(e.root);
  const c = box.getCenter(new THREE.Vector3());
  const r = Math.max(1, box.getSize(new THREE.Vector3()).length());
  return { c, r };
}

function play(e: Entry, name: string) {
  if (!e.mixer || name === 'none') { e.mixer?.stopAllAction(); return; }
  e.mixer.stopAllAction();
  const clip = e.clips.find((c) => c.name === name) ?? e.clips.find((c) => c.name === 'stehen') ?? e.clips[0];
  if (clip) e.mixer.clipAction(clip).play();
}

function show(i: number) {
  current = i;
  entries.forEach((e, k) => (e.root.visible = k === i || q.has('row')));
  const e = entries[i];
  document.getElementById('name')!.textContent = `${e.name}  ·  ${e.clips.map((c) => c.name).join(', ') || 'ohne Animation'}`;
  play(e, anim);
  document.querySelectorAll('#ui button').forEach((b, k) => b.classList.toggle('on', k === i));
}

async function main() {
  const ui = document.getElementById('ui')!;
  for (const name of names) {
    const a = (await loadModels([name])).get(name);
    if (!a) continue;
    const root = a.scene;
    const g = { animations: a.clips };
    scene.add(root);
    const e: Entry = { name, root, clips: g.animations, size: 1 };
    if (g.animations.length) { e.mixer = new THREE.AnimationMixer(root); mixers.push(e.mixer); }
    entries.push(e);
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => show(entries.indexOf(e));
    ui.append(b);
  }
  if (q.has('row')) {
    let x = 0;
    for (const e of entries) {
      const { r } = frame(e);
      e.root.position.x = x + r * 0.35;
      x += r * 0.75;
      play(e, anim);
    }
  }
  for (const a of ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen', 'fressen', 'feuer', 'schlag', 'sprung', 'schwimmen']) {
    const b = document.createElement('button');
    b.textContent = '▶ ' + a;
    b.style.marginLeft = a === 'stehen' ? '18px' : '0';
    b.onclick = () => { anim = a; show(current); };
    ui.append(b);
  }
  show(Math.max(0, names.indexOf(q.get('show') ?? names[0])));
  (window as unknown as { gallery: unknown }).gallery = { ready: true, entries: entries.map((e) => ({ name: e.name, clips: e.clips.map((c) => c.name) })) };
}

const clock = new THREE.Clock();
let t = Number(q.get('t') ?? 0);
function loop() {
  const dt = q.has('t') ? 0 : clock.getDelta();
  if (q.has('t')) { for (const m of mixers) m.setTime(t); } else for (const m of mixers) m.update(dt);
  t += dt;
  const w = innerWidth, h = innerHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  const e = entries[current];
  if (e) {
    let c: THREE.Vector3, r: number;
    if (q.has('row')) { const b = new THREE.Box3(); entries.forEach((x) => b.expandByObject(x.root)); c = b.getCenter(new THREE.Vector3()); r = b.getSize(new THREE.Vector3()).length() * 0.55; }
    else ({ c, r } = frame(e));
    const yaw = Number(q.get('yaw') ?? 0.6) + (q.has('spin') ? performance.now() / 6000 : 0);
    camera.position.set(c.x + Math.sin(yaw) * r * 1.3, c.y + r * 0.35, c.z + Math.cos(yaw) * r * 1.3);
    camera.lookAt(c);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
main();
loop();
