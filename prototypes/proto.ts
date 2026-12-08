// Drei räumliche Konzepte für NEXUS als bedienbare Prototypen. Alle drei nutzen dieselben Katalogdaten und denselben
// Technologiegraphen (src/data/graph.ts); sie unterscheiden sich in der Raumorganisation, nicht in den Inhalten.
// Bewusst roh: einfache Körper, ein Licht, keine Texturen. Geprüft wird die Anordnung, nicht die Oberfläche.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PROJECTS, type Project } from '../src/data/projects';
import { techEdges, techLinks, type TechEdge } from '../src/data/graph';

type Concept = 'system' | 'cathedral' | 'campus';
const CONCEPTS: { id: Concept; tab: string; title: string; idea: string; hint: string }[] = [
  { id: 'system', tab: 'A · Living Systems Museum', title: 'Living Systems Museum', idea: 'Die Lage der Pavillons ergibt sich aus dem Technologiegraphen: Was Technik teilt, rückt zusammen und ist durch einen Steg verbunden. Projekte ohne eingetragene Gemeinsamkeit stehen am Rand.', hint: 'Ziehen dreht, Rad zoomt, Klick auf einen Pavillon fliegt hin.' },
  { id: 'cathedral', tab: 'B · Computational Cathedral', title: 'Computational Cathedral', idea: 'Ein Schiff mit elf Jochen. Die Höhe eines Pfeilers zählt die Verbindungen seines Projekts; gemeinsame Technik spannt sich als Rippe durch das Gewölbe.', hint: 'Rad geht durch das Schiff, Ziehen dreht den Blick, Klick auf einen Pfeiler fliegt hin.' },
  { id: 'campus', tab: 'C · Digital Research Campus', title: 'Digital Research Campus', idea: 'Vier Höfe auf Terrassen, gruppiert nach dem Katalogfeld «Bereich». Jedes Labor hat einen eigenen Grundriss; Brücken verbinden Höfe, zwischen denen Technik geteilt wird.', hint: 'Ziehen dreht, Rad zoomt, Klick auf ein Labor fliegt hin.' }
];

const links = techLinks(PROJECTS);
const edges = techEdges(links);
const degree = (id: string) => edges.filter((e) => e.a === id || e.b === id).length;
/** Gruppierung für den Campus: abgeleitet aus dem Feld `category` des Katalogs */
// Reihenfolge der Prüfung zählt: «AI Infrastructure» gehört zu KI, nicht zu Systeme
const field = (p: Project) => (/Game|Gaming/.test(p.category) ? 'Spiele' : /\bAI\b|Artificial/.test(p.category) ? 'KI' : /Systems|Infrastructure/.test(p.category) ? 'Systeme' : 'Web und Mobile');
const FIELDS = ['Spiele', 'Systeme', 'KI', 'Web und Mobile'];
const FIELD_COLOR: Record<string, number> = { Spiele: 0x7fb8a4, Systeme: 0xc98f5a, KI: 0x8fa3d9, 'Web und Mobile': 0xc9b86a };

const canvas = document.getElementById('gl') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e0f12);
scene.fog = new THREE.Fog(0x0e0f12, 90, 220);
const camera = new THREE.PerspectiveCamera(48, 1, 0.5, 400);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI / 2 - 0.05;
scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x1a1712, 1.1));
const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
sun.position.set(40, 70, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, far: 220 });
scene.add(sun);

let world = new THREE.Group();
let nodes = new Map<string, { pos: THREE.Vector3; body: THREE.Mesh; base: THREE.Color; view: THREE.Vector3 }>();
let edgeLines: { edge: TechEdge; line: THREE.Line }[] = [];
let concept: Concept = 'system';
let activeTech: string | null = null;
let current: string | null = null;

const stone = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.02 });
const solid = (geo: THREE.BufferGeometry, color: number, y = 0) => { const m = new THREE.Mesh(geo, stone(color)); m.position.y = y; m.castShadow = m.receiveShadow = true; return m; };
function label(text: string, sub: string): THREE.Sprite {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.font = '600 44px system-ui, sans-serif'; g.fillStyle = '#f3f3ef'; g.textAlign = 'center'; g.fillText(text, 256, 56, 500);
  g.font = '400 30px ui-monospace, monospace'; g.fillStyle = '#ff9f57'; g.fillText(sub, 256, 104, 500);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  s.scale.set(11, 2.75, 1); s.renderOrder = 5;
  return s;
}
/** Verbindung als Bogen von a nach b in Höhe h; Projekttechnik durchgezogen, Demotechnik gestrichelt */
function arc(a: THREE.Vector3, b: THREE.Vector3, h: number, e: TechEdge): THREE.Line {
  const mid = a.clone().add(b).multiplyScalar(0.5); mid.y = Math.max(a.y, b.y) + h;
  const pts = new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(40);
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = e.origin === 'project' ? new THREE.LineBasicMaterial({ color: 0xf3f3ef }) : new THREE.LineDashedMaterial({ color: 0x9aa0ad, dashSize: 1.1, gapSize: 0.8 });
  const line = new THREE.Line(geo, mat);
  line.computeLineDistances();
  return line;
}
function ground(size: number, color = 0x1b1c20) { const g = solid(new THREE.CircleGeometry(size, 96), color); g.rotation.x = -Math.PI / 2; g.castShadow = false; world.add(g); }
function place(p: Project, pos: THREE.Vector3, body: THREE.Mesh, view: THREE.Vector3, labelY: number) {
  body.userData.id = p.id;
  world.add(body);
  const l = label(p.name, `R${p.index} · ${p.room}`); l.position.set(pos.x, labelY, pos.z); world.add(l);
  nodes.set(p.id, { pos, body, base: (body.material as THREE.MeshStandardMaterial).color.clone(), view });
}

// ---------- A: Lage aus dem Graphen ----------
function buildSystem() {
  ground(80);
  // Kräftemodell mit festem Startwert: Verbundene ziehen sich an, alle stossen sich ab, alles hält zur Mitte
  const pos = PROJECTS.map((_, i) => new THREE.Vector2(Math.cos(i * 2.399) * 26, Math.sin(i * 2.399) * 26));
  const idx = new Map(PROJECTS.map((p, i) => [p.id, i]));
  for (let step = 0; step < 400; step++) {
    const f = pos.map(() => new THREE.Vector2());
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
      const d = pos[i].clone().sub(pos[j]); const len = Math.max(d.length(), 0.5);
      d.multiplyScalar(260 / (len * len * len)); f[i].add(d); f[j].sub(d);
    }
    for (const e of edges) {
      const i = idx.get(e.a)!, j = idx.get(e.b)!;
      const d = pos[j].clone().sub(pos[i]); const len = d.length();
      d.multiplyScalar(((len - (e.origin === 'project' ? 13 : 17)) / len) * 0.06 * e.techs.length); f[i].add(d); f[j].sub(d);
    }
    pos.forEach((p, i) => { f[i].add(p.clone().multiplyScalar(-0.012)); p.add(f[i].clampLength(0, 1.2)); });
  }
  PROJECTS.forEach((p, i) => {
    const at = new THREE.Vector3(pos[i].x, 0, pos[i].y);
    const r = 3.2 + degree(p.id) * 0.5;
    const body = solid(new THREE.CylinderGeometry(r, r + 0.4, 3.4, 40), degree(p.id) ? 0xd9d2c4 : 0x7d7a74, 1.7);
    body.position.x = at.x; body.position.z = at.z;
    const roof = solid(new THREE.CylinderGeometry(r + 0.9, r + 0.9, 0.3, 40), 0x2a2c31, 3.7); roof.position.x = at.x; roof.position.z = at.z; world.add(roof);
    place(p, at, body, at.clone().add(new THREE.Vector3(9, 9, 13)), 6.4);
  });
  for (const e of edges) {
    const a = nodes.get(e.a)!.pos, b = nodes.get(e.b)!.pos;
    // Begehbarer Steg am Boden und dieselbe Verbindung als Bogen darüber
    const d = b.clone().sub(a); const deck = solid(new THREE.BoxGeometry(e.origin === 'project' ? 2.2 : 1.1, 0.18, d.length()), e.origin === 'project' ? 0x8a8478 : 0x4a4c53, 0.09);
    deck.position.set((a.x + b.x) / 2, 0.09, (a.z + b.z) / 2); deck.rotation.y = Math.atan2(d.x, d.z); deck.castShadow = false; world.add(deck);
    const line = arc(a.clone().setY(4), b.clone().setY(4), 5, e); world.add(line); edgeLines.push({ edge: e, line });
  }
  camera.position.set(0, 62, 74); controls.target.set(0, 0, 0);
}

// ---------- B: Schiff mit Jochen, Pfeilern und Rippen ----------
function buildCathedral() {
  const BAY = 14, W = 11;
  const floor = solid(new THREE.BoxGeometry(W * 2 + 22, 0.3, BAY * 7), 0x1f2025, -0.15); floor.position.z = -BAY * 3; floor.castShadow = false; world.add(floor);
  const pierTop = new Map<string, THREE.Vector3>();
  PROJECTS.forEach((p, i) => {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
    const h = 9 + degree(p.id) * 3;
    const at = new THREE.Vector3(side * W, 0, -row * BAY);
    const body = solid(new THREE.BoxGeometry(2.4, h, 2.4), degree(p.id) ? 0xd9d2c4 : 0x8b8880, h / 2); body.position.x = at.x; body.position.z = at.z;
    // Kapelle hinter dem Pfeiler: der spätere Ort des Exponats
    const chapel = solid(new THREE.BoxGeometry(9, 5, 9), 0x2b2d33, 2.5); chapel.position.set(at.x + side * 6.5, 2.5, at.z); world.add(chapel);
    place(p, at, body, new THREE.Vector3(side * -3, 5, at.z + 12), h + 2.2);
    pierTop.set(p.id, new THREE.Vector3(at.x, h, at.z));
  });
  // Spitzbogen über jedem Joch: zwei Kreisbögen, die sich in der Mitte treffen
  for (let row = 0; row < 6; row++) {
    const left = PROJECTS[row * 2], right = PROJECTS[row * 2 + 1];
    if (!left || !right) continue;
    const a = pierTop.get(left.id)!, b = pierTop.get(right.id)!;
    const apex = new THREE.Vector3(0, Math.max(a.y, b.y) + 7, a.z);
    for (const from of [a, b]) {
      const mid = from.clone().lerp(apex, 0.5); mid.x += Math.sign(from.x) * 3; mid.y += 2;
      const tube = solid(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, apex), 24, 0.28, 6), 0x3a3c43); world.add(tube);
    }
  }
  for (const e of edges) {
    const line = arc(pierTop.get(e.a)!, pierTop.get(e.b)!, e.origin === 'project' ? 9 : 6, e); world.add(line); edgeLines.push({ edge: e, line });
  }
  camera.position.set(0, 6, 22); controls.target.set(0, 7, -BAY * 2);
}

// ---------- C: Höfe auf Terrassen ----------
function buildCampus() {
  ground(90, 0x16181b);
  const centers: Record<string, THREE.Vector3> = { Spiele: new THREE.Vector3(-26, 0, -14), Systeme: new THREE.Vector3(24, 2.4, -22), KI: new THREE.Vector3(30, 4.8, 20), 'Web und Mobile': new THREE.Vector3(-20, 1.2, 26) };
  for (const f of FIELDS) {
    const members = PROJECTS.filter((p) => field(p) === f);
    const c = centers[f];
    const R = 9 + members.length * 2.2;
    const terrace = solid(new THREE.CylinderGeometry(R, R + 1.5, c.y + 0.6, 6), 0x24262b, (c.y + 0.6) / 2 - 0.3); terrace.position.x = c.x; terrace.position.z = c.z; world.add(terrace);
    const sign = label(f, `${members.length} Projekte`); sign.position.set(c.x, c.y + 13, c.z); sign.scale.multiplyScalar(1.25); world.add(sign);
    members.forEach((p, k) => {
      const ang = (k / members.length) * Math.PI * 2 + 0.6;
      const at = new THREE.Vector3(c.x + Math.cos(ang) * (R - 5), c.y + 0.3, c.z + Math.sin(ang) * (R - 5));
      // Eigener Grundriss je Labor: Seitenverhältnis und Höhe aus der Position im Katalog, damit keine zwei gleich sind
      const n = Number(p.index);
      const w = 4 + (n % 3) * 1.6, d = 4 + ((n + 1) % 4) * 1.3, h = 3 + (n % 4) * 1.2;
      const body = solid(new THREE.BoxGeometry(w, h, d), FIELD_COLOR[f], at.y + h / 2); body.position.x = at.x; body.position.z = at.z; body.rotation.y = -ang;
      place(p, at, body, at.clone().add(new THREE.Vector3(10, 9, 12)), at.y + h + 2.4);
    });
  }
  for (const e of edges) {
    const a = nodes.get(e.a)!.pos, b = nodes.get(e.b)!.pos;
    const line = arc(a.clone().setY(a.y + 5), b.clone().setY(b.y + 5), 7, e); world.add(line); edgeLines.push({ edge: e, line });
  }
  camera.position.set(-10, 58, 78); controls.target.set(2, 2, 2);
}

// ---------- Aufbau, Hervorhebung, Kamera ----------
function dispose(g: THREE.Object3D) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const mat of ([] as THREE.Material[]).concat(m.material ?? [])) { (mat as THREE.SpriteMaterial).map?.dispose(); mat.dispose(); }
  });
}
function build(c: Concept) {
  scene.remove(world); dispose(world);
  world = new THREE.Group(); nodes = new Map(); edgeLines = []; concept = c; current = null; flight = null;
  ({ system: buildSystem, cathedral: buildCathedral, campus: buildCampus })[c]();
  scene.add(world);
  const info = CONCEPTS.find((x) => x.id === c)!;
  document.getElementById('title')!.textContent = info.title;
  document.getElementById('idea')!.textContent = info.idea;
  document.getElementById('hint')!.textContent = info.hint;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.c === c));
  history.replaceState(null, '', `?konzept=${c}`);
  paint();
}
function paint() {
  const on = new Set(activeTech ? links.filter((l) => l.tech === activeTech).flatMap((l) => l.projects) : []);
  for (const [id, n] of nodes) {
    const m = n.body.material as THREE.MeshStandardMaterial;
    m.color.copy(n.base); m.emissive.setHex(0);
    if (activeTech && on.has(id)) m.emissive.setHex(0x8a4a12);
    if (activeTech && !on.has(id)) m.color.multiplyScalar(0.45);
    if (id === current) m.emissive.setHex(0xb85e10);
  }
  for (const { edge, line } of edgeLines) {
    const hit = !activeTech || edge.techs.includes(activeTech);
    (line.material as THREE.LineBasicMaterial).color.setHex(!hit ? 0x33353b : activeTech ? 0xff9f57 : edge.origin === 'project' ? 0xf3f3ef : 0x9aa0ad);
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('.chips button')) b.setAttribute('aria-pressed', String(b.dataset.t === activeTech));
  for (const b of document.querySelectorAll<HTMLButtonElement>('.list button')) b.setAttribute('aria-current', String(b.dataset.id === current));
}
let flight: { from: THREE.Vector3; to: THREE.Vector3; t0: THREE.Vector3; t1: THREE.Vector3; k: number } | null = null;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function go(id: string) {
  const n = nodes.get(id); if (!n) return;
  current = id;
  flight = { from: camera.position.clone(), to: n.view.clone(), t0: controls.target.clone(), t1: n.pos.clone().setY(n.pos.y + 2.5), k: reduced ? 1 : 0 };
  paint();
}

const tabs = document.querySelector('.tabs')!;
for (const c of CONCEPTS) { const b = document.createElement('button'); b.type = 'button'; b.role = 'tab'; b.dataset.c = c.id; b.textContent = c.tab; b.addEventListener('click', () => build(c.id)); tabs.append(b); }
const chips = document.getElementById('chips')!;
for (const l of links) {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.t = l.tech; b.className = l.origin;
  b.textContent = `${l.tech} · ${l.projects.length}`; b.title = `${l.origin === 'project' ? 'Technik der Originalprojekte' : 'Technik der NEXUS-Demos'}: ${l.projects.join(', ')}`;
  b.addEventListener('click', () => { activeTech = activeTech === l.tech ? null : l.tech; paint(); });
  chips.append(b);
}
const list = document.getElementById('list')!;
for (const p of PROJECTS) {
  const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button'; b.dataset.id = p.id;
  const n = document.createElement('span'); n.className = 'n'; n.textContent = `R${p.index}`;
  const d = degree(p.id);
  b.append(n, document.createTextNode(`${p.name} · ${d === 0 ? 'keine Verbindung' : d === 1 ? '1 Verbindung' : `${d} Verbindungen`}`));
  b.addEventListener('click', () => go(p.id)); li.append(b); list.append(li);
}

const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); let downAt = { x: 0, y: 0 };
const pick = (e: PointerEvent) => { ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.intersectObjects([...nodes.values()].map((n) => n.body), false)[0]?.object.userData.id as string | undefined; };
const tip = document.getElementById('label')!;
canvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => { if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 5) { const id = pick(e); if (id) go(id); } });
canvas.addEventListener('pointermove', (e) => {
  const id = pick(e); const p = id ? PROJECTS.find((x) => x.id === id) : null;
  tip.hidden = !p; canvas.style.cursor = p ? 'pointer' : '';
  if (p) { tip.textContent = `${p.name} · ${p.stack.join(', ')}`; tip.style.left = `${e.clientX}px`; tip.style.top = `${e.clientY}px`; }
});
// Im Schiff führt das Rad längs durch den Raum statt zu zoomen
canvas.addEventListener('wheel', (e) => { if (concept !== 'cathedral') return; e.preventDefault(); e.stopPropagation(); const dz = e.deltaY * 0.03; camera.position.z = THREE.MathUtils.clamp(camera.position.z + dz * -1, -78, 30); controls.target.z = camera.position.z - 30; flight = null; }, { capture: true, passive: false });

const frames: number[] = []; let last = performance.now();
const meter = document.getElementById('meter')!;
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
function tick() {
  const now = performance.now(); frames.push(now - last); if (frames.length > 180) frames.shift(); last = now;
  if (flight) {
    flight.k = Math.min(1, flight.k + 0.022); const k = flight.k * flight.k * (3 - 2 * flight.k);
    camera.position.lerpVectors(flight.from, flight.to, k); controls.target.lerpVectors(flight.t0, flight.t1, k);
    if (flight.k >= 1) flight = null;
  }
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
const metrics = () => { const s = [...frames].sort((a, b) => a - b); return { concept, frameMedianMs: +(s[Math.floor(s.length / 2)] ?? 0).toFixed(1), frameP95Ms: +(s[Math.floor(s.length * 0.95)] ?? 0).toFixed(1), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }; };
setInterval(() => { const m = metrics(); meter.textContent = `${m.frameMedianMs} ms · ${m.calls} Aufrufe · ${m.triangles.toLocaleString('de-CH')} Dreiecke`; }, 500);
(window as unknown as { __proto: unknown }).__proto = { metrics, go, build, nodes: () => [...nodes.keys()] };

const wanted = new URLSearchParams(location.search).get('konzept') as Concept | null;
build(CONCEPTS.some((c) => c.id === wanted) ? wanted! : 'system');
requestAnimationFrame(tick);
