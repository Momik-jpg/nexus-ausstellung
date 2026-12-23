import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { damp, emissive, light, mesh, plinth, box } from './kit';
import { button, el, note, readouts, row, segmented, slider } from '../ui/controls';
import { buildRig, loadBedrock, loadMob, type BedrockRig, type LoadedRig } from './bedrock';
import { createHabitat, createPlayer, gameLight, inGameLight } from './habitat';
import { MOBS, type Mob, type MobId } from './mobs';
import { place } from '../world/models';
import { chainOf, chainRotation, chainVerdict } from './chain';

function pixelTexture(seed: number, palette: string[]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d')!;
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    g.fillStyle = palette[Math.floor(rnd() * palette.length)];
    g.fillRect(x, y, 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createUMR(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();
  const center = new THREE.Vector3(0, 0, -5.4);

  // Labor-Architektur: Drehteller auf Betonsockel, mattierte Glasschirme dahinter
  const base = plinth(mats, 4.2, 0.36, 4.2);
  base.position.copy(center);
  root.add(base);
  const turntable = new THREE.Group();
  turntable.position.set(center.x, 0.4, center.z);
  root.add(turntable);
  // Eigenes, mattes Metall für den Drehteller: Das gebürstete Hallenmetall warf beim Drehen einen Glanz,
  // der die Scheibe je nach Winkel fast weiss überstrahlte (gemessen: Helligkeit 80 bis 250 von 255).
  // Die Scheibe liegt genau im Lichtkegel des Raumspots. Darum matt und dunkel (Anthrazit): Helle Flächen
  // laufen dort ins Weiss, und das helle Modell hebt sich so besser ab.
  const discMat = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.5 });
  const disc = mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.06, 96), discMat);
  disc.position.y = 0.03;
  turntable.add(disc);
  // Boden aus Blöcken in echter Grösse (1 Block = 1 m) und eine graue Figur zum Vergleich
  const habitat = createHabitat();
  habitat.group.position.y = -0.035; // knapp über dem Sockel
  habitat.set(MOBS[0].ground);
  turntable.add(habitat.group);
  const FLOOR = habitat.group.position.y + habitat.top;
  const player = createPlayer();
  // Sie steht fest auf einem Pfosten in der hinteren Ecke des Sockels und verdeckt darum nie die Kreatur
  player.position.set(center.x - 1.76, 0.4 + FLOOR, center.z - 1.76);
  player.rotation.y = 0.5;
  const post = mesh(box(0.5, 0.4 + FLOOR - 0.36, 0.5), mats.concreteDark);
  post.position.set(player.position.x, 0.36 + (0.4 + FLOOR - 0.36) / 2, player.position.z);
  root.add(player, post);
  // Werkbank mit Messwerkzeugen
  const bench = mesh(box(2.6, 0.06, 0.8), mats.blackMetal);
  bench.position.set(4.3, 0.92, -7.6);
  root.add(bench);
  for (const x of [3.1, 5.5]) {
    const leg = mesh(box(0.05, 0.9, 0.7), mats.metal);
    leg.position.set(x, 0.45, -7.6);
    root.add(leg);
  }

  const crystal = new THREE.MeshStandardMaterial({ color: 0xb45cff, emissive: 0x5a1aa0, emissiveIntensity: 0.7, roughness: 0.25 });
  // Auf der Werkbank: Mikroskop, Kristallproben unter der Glasglocke und in Gläsern
  place(root, 'labor/korpus', mats, {}, 3.62, 0, -7.6);
  place(root, 'labor/mikro', mats, {}, 4.25, 0.95, -7.55, -0.5, 1.15);
  place(root, 'labor/glocke', mats, { accent: crystal }, 5.05, 0.95, -7.62, 0.4, 1.15);
  place(root, 'labor/probe', mats, { accent: crystal }, 3.3, 0.95, -7.5, 0.1, 1.2);

  // ---------- Kreatur aus Würfeln mit Knochenhierarchie ----------
  const skin = new THREE.MeshStandardMaterial({ map: pixelTexture(7, ['#3a5a48', '#2f4d3d', '#466b55', '#29443a', '#527a62']), roughness: 0.9, envMapIntensity: 0.5 });
  const belly = new THREE.MeshStandardMaterial({ map: pixelTexture(3, ['#8f8467', '#7d7358', '#9a8f72']), roughness: 0.92, envMapIntensity: 0.5 });
  const allMats = [skin, belly];

  const rig = new THREE.Group(); // Wurzelknochen
  rig.position.y = FLOOR;
  turntable.add(rig);
  const body = new THREE.Group();
  body.position.set(0, 0.78, 0);
  rig.add(body);
  const torso = mesh(new THREE.BoxGeometry(0.9, 0.62, 1.35), skin);
  body.add(torso);
  const underside = mesh(new THREE.BoxGeometry(0.7, 0.06, 1.1), belly);
  underside.position.y = -0.33;
  body.add(underside);
  const spines: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const s = mesh(new THREE.BoxGeometry(0.12, 0.18 + (i % 2) * 0.06, 0.12), belly);
    s.position.set(0, 0.38, -0.45 + i * 0.3);
    body.add(s);
    spines.push(s);
  }
  const neck = new THREE.Group();
  neck.position.set(0, 0.12, 0.68);
  body.add(neck);
  const head = mesh(new THREE.BoxGeometry(0.62, 0.52, 0.56), skin);
  head.position.set(0, 0.1, 0.3);
  neck.add(head);
  const snout = mesh(new THREE.BoxGeometry(0.4, 0.22, 0.2), belly);
  snout.position.set(0, -0.05, 0.62);
  neck.add(snout);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.02), emissive(0xe9fff6, 3));
    eye.position.set(s * 0.17, 0.18, 0.585);
    neck.add(eye);
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0.05, -0.68);
  body.add(tail);
  const tailMesh = mesh(new THREE.BoxGeometry(0.22, 0.22, 0.7), skin);
  tailMesh.position.z = -0.35;
  tail.add(tailMesh);
  const legs: THREE.Group[] = [];
  for (const [x, z] of [[-0.32, 0.45], [0.32, 0.45], [-0.32, -0.45], [0.32, -0.45]]) {
    const hip = new THREE.Group();
    hip.position.set(x, -0.28, z);
    body.add(hip);
    const leg = mesh(new THREE.BoxGeometry(0.22, 0.5, 0.22), skin);
    leg.position.y = -0.25;
    hip.add(leg);
    legs.push(hip);
  }

  // Knochen-Overlay. Alle Materialien entstehen einmal; Hervorhebungen tauschen nur Zuweisungen.
  const bones = new THREE.Group();
  bones.visible = false;
  turntable.add(bones);
  const boneMat = new THREE.LineBasicMaterial({ color: 0xbfb3ff, depthTest: false, transparent: true });
  const selLineMat = new THREE.LineBasicMaterial({ color: 0xffb347, depthTest: false, transparent: true });
  const jointMat = new THREE.MeshBasicMaterial({ color: 0xd9d2ff, depthTest: false, transparent: true });
  const jointSelMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb347).multiplyScalar(2.2), depthTest: false, transparent: true });
  let joints: THREE.Object3D[] = [];
  let jointMeshes: THREE.Mesh[] = [];
  let pairs: [THREE.Object3D, THREE.Object3D][] = [];
  let lineGeo = new THREE.BufferGeometry();
  let selGeo = new THREE.BufferGeometry();
  const lines = new THREE.LineSegments(lineGeo, boneMat);
  const selLines = new THREE.LineSegments(selGeo, selLineMat);
  lines.renderOrder = 20;
  selLines.renderOrder = 21;
  lines.frustumCulled = selLines.frustumCulled = false;
  bones.add(lines, selLines);
  const setSkeleton = (j: THREE.Object3D[], pr: [THREE.Object3D, THREE.Object3D][], jointSize: number) => {
    jointMeshes.forEach((m) => { bones.remove(m); m.geometry.dispose(); });
    joints = j;
    pairs = pr;
    const jointGeo = new THREE.OctahedronGeometry(jointSize);
    jointMeshes = j.map(() => {
      const m = new THREE.Mesh(jointGeo, jointMat);
      m.renderOrder = 20;
      bones.add(m);
      return m;
    });
    lineGeo.dispose();
    selGeo.dispose();
    lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pr.length * 6), 3));
    selGeo = new THREE.BufferGeometry();
    selGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pr.length * 6), 3));
    selGeo.setDrawRange(0, 0);
    lines.geometry = lineGeo;
    selLines.geometry = selGeo;
  };
  setSkeleton([rig, body, neck, tail, ...legs], [[rig, body], [body, neck], [body, tail], ...legs.map((l) => [body, l] as [THREE.Object3D, THREE.Object3D])], 0.045);

  // Achsen am Drehpunkt des gewählten Knochens, ausgerichtet wie in der Modelldatei
  // (der Loader spiegelt X, darum zeigt die rote Achse hier nach -X)
  const axes = new THREE.Group();
  {
    const rod = new THREE.CylinderGeometry(0.022, 0.022, 1, 6);
    rod.translate(0, 0.5, 0);
    const axis = (color: number, rx: number, rz: number) => {
      const m = new THREE.Mesh(rod, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), depthTest: false, transparent: true }));
      m.rotation.set(rx, 0, rz);
      m.renderOrder = 22;
      axes.add(m);
    };
    axis(0xff5a4d, 0, Math.PI / 2);  // X der Datei = -X der Darstellung
    axis(0x5fe07a, 0, 0);            // Y
    axis(0x5a9bff, Math.PI / 2, 0);  // Z
  }
  axes.visible = false;

  // ---------- Kreaturen aus dem Mod UMR (Projektdateien) ----------
  // Silberfisch: Geometrie V07, Textur V06, Animationen V08; die anderen über modelle/mobs.mjs
  type Anim = 'idle' | 'walk' | 'attack';
  type View = 'material' | 'wire' | 'bones';
  type Compare = 'off' | 'bind' | 'held' | Anim;
  type Mat = THREE.MeshStandardMaterial;
  const ANIM_LABEL: Record<Anim, string> = { idle: 'Ruhe', walk: 'Laufen', attack: 'Angriff' };
  let mob: Mob = MOBS[0];
  /** Bereits gewählt, aber vielleicht noch am Laden */
  let wanted: Mob = mob;
  let holder: THREE.Group | null = null;
  let big = false;
  let real: LoadedRig | null = null;
  /** Zweites, blasses Modell für den Vergleich; aus denselben Dateien gebaut */
  let ghost: BedrockRig | null = null;
  let looks: { solid: Mat; xray: Mat; tint: Mat; tintXray: Mat; child: Mat; childXray: Mat; ghost: Mat } | null = null;

  let anim: Anim = 'idle';
  let view: View = 'material';
  let compare: Compare = 'off';
  let held: { clip: Anim; time: number } | null = null;
  let selectedBone = -1;
  let spin = true;
  let speed = 1;
  let phase = 0;
  let headYaw = 0;
  let tour = -1;
  let pendingPoint = -1;
  // Transformationskette des gewählten Knochens: Weg von der Wurzel, Ruhedrehungen und Elternknochen aller Knochen
  let chain: number[] = [];
  let chainJoints = new Set<THREE.Object3D>();
  let restQ: THREE.Quaternion[] = [];
  let parentOf: number[] = [];
  const collapsed = new Set<number>();
  const tmp = new THREE.Vector3();

  const modelDir = `${import.meta.env.BASE_URL}models/umr/`;
  /** Grösse: wie im Spiel, oder so gross, dass auch kleine Tiere die Bühne füllen */
  function fit() {
    if (!real || !holder) return;
    holder.scale.setScalar(1);
    const size = new THREE.Box3().setFromObject(real.root).getSize(new THREE.Vector3()).divide(turntable.getWorldScale(new THREE.Vector3()));
    const k = big ? Math.max(mob.scale, 2.6 / Math.max(size.x, size.y, size.z)) : mob.scale;
    holder.scale.setScalar(k);
    axes.scale.setScalar(0.3 / k);
    player.visible = !big;
  }
  /** Baut alle Darstellungen einer Kreatur auf und tauscht sie erst ein, wenn ihre Shader übersetzt sind */
  async function show(next: Mob): Promise<void> {
    wanted = next;
    refreshMob();
    const r = next.id === 'corrupted_silverfish'
      ? await loadBedrock(`${modelDir}silverfish_v07.geo.json`, `${modelDir}silverfish_v06.png`, `${modelDir}silverfish_v08.animation.json`)
      : await loadMob(`${modelDir}mobs/${next.id}`, next.glow);
    const stage = new THREE.Group();
    stage.position.y = FLOOR;
    stage.visible = false;
    stage.add(r.root);

    // Jede Darstellung hat ihr eigenes Material. Ein Wechsel der Ansicht oder der Auswahl weist nur zu
    // und erzeugt weder Materialien noch Shader.
    inGameLight(r.material);
    const variant = (from: Mat, fn: (m: Mat) => void): Mat => { const m = inGameLight(from.clone()); fn(m); return m; };
    const glow = (v: number) => (m: Mat) => { m.emissiveMap = null; m.emissive.set(0xff9f57); m.emissiveIntensity = v; };
    // alphaTest unter der Deckkraft, sonst verwirft der Shader das ganze halbtransparente Modell
    const xray = variant(r.material, (m) => { m.transparent = true; m.opacity = 0.35; m.alphaTest = 0.15; });
    const made = {
      solid: r.material, xray,
      tint: variant(r.material, glow(0.6)), tintXray: variant(xray, glow(0.6)),
      child: variant(r.material, glow(0.14)), childXray: variant(xray, glow(0.14)),
      // Das Vergleichsmodell liegt minimal hinter dem Hauptmodell: Wo beide Posen gleich sind, bleibt es verdeckt
      ghost: variant(r.material, (m) => {
        m.transparent = true; m.opacity = 0.5; m.alphaTest = 0.15; m.depthWrite = false; m.color.set(0x8fc7ff);
        m.emissiveMap = null; m.emissive.set(0x1c4a78); m.emissiveIntensity = 0.6;
        m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 2;
      })
    };
    const twin = buildRig(r.files.geo, r.files.anim, made.ghost);
    // Dieselben Würfelgeometrien wie das Hauptmodell: nichts wird beim ersten Einblenden neu hochgeladen
    twin.bones.forEach((b, i) => b.meshes.forEach((m, n) => { m.geometry.dispose(); m.geometry = r.bones[i].meshes[n].geometry; }));
    twin.root.traverse((o) => { o.castShadow = false; });
    twin.root.visible = false;
    stage.add(twin.root);
    const drop = () => {
      stage.removeFromParent();
      r.bones.forEach((b) => b.meshes.forEach((m) => m.geometry.dispose()));
      r.material.map?.dispose();
      r.material.emissiveMap?.dispose();
      Object.values(made).forEach((m) => m.dispose());
    };

    // Vorwärmen: Je ein winziges Objekt pro Shader-Variante liegt dauerhaft im Sockel. So übersetzt der
    // Renderer alle Varianten, sobald das Modell erscheint, und nicht erst beim ersten Klick im Inspektor.
    const warm = new THREE.Group();
    const dot = new THREE.BoxGeometry(1e-5, 1e-5, 1e-5);
    for (const m of [made.solid, made.xray, made.tint, jointMat]) { const w = new THREE.Mesh(dot, m); w.receiveShadow = true; warm.add(w); }
    warm.add(new THREE.LineSegments(dot, boneMat));
    warm.position.y = -0.2;
    stage.add(warm);
    turntable.add(stage);
    await env.prepare(stage);
    if (wanted !== next) { drop(); return; } // inzwischen wurde eine andere gewählt

    axes.removeFromParent();
    dropMob();
    dropMob = drop;
    holder = stage;
    real = r;
    ghost = twin;
    looks = made;
    mob = next;
    restQ = r.bones.map((b) => new THREE.Quaternion().setFromEuler(b.restRot));
    parentOf = r.bones.map((b) => b.parent?.index ?? -1);
    ANIM_LABEL.walk = next.walk ?? 'Laufen';
    ANIM_LABEL.attack = next.attack ?? 'Angriff';
    selectedBone = -1; chain = []; chainJoints.clear(); collapsed.clear();
    compare = 'off'; held = null; tour = -1;
    habitat.set(next.ground);
    setSkeleton(r.bones.map((b) => b.group), r.bones.filter((b) => b.parent).map((b) => [b.parent!.group, b.group] as [THREE.Object3D, THREE.Object3D]), 0.03);
    fit();
    r.play(anim);
    applyView();
    stage.visible = true;
    rig.visible = false;
    refreshMob();
    // Ein Direktlink kam, bevor das Modell geladen war
    if (pendingPoint >= 0) { const i = pendingPoint; pendingPoint = -1; setTour(i); }
    // War das Panel schon offen, als das Modell noch lud: jetzt den richtigen Inspektor zeigen
    if (ui?.wrap.isConnected) { const w = ui.wrap; w.replaceChildren(); build(w); }
  }
  let dropMob: () => void = () => {};
  function choose(id: MobId) {
    const next = MOBS.find((m) => m.id === id)!;
    if (next === wanted) return;
    show(next).catch((e) => {
      console.warn('Kreatur nicht geladen', e);
      if (wanted !== next) return;
      wanted = mob;
      refreshMob();
      env.toast(`${next.name} liess sich nicht laden`);
    });
  }
  let refreshMob: () => void = () => {};
  show(MOBS[0]).catch((e) => console.warn('UMR-Modell nicht geladen, Würfel-Nachbau bleibt', e));

  // Bedienelemente des offenen Panels; null, solange keines gebaut ist
  interface Ui {
    wrap: HTMLElement;
    play?: HTMLButtonElement; timeline?: HTMLInputElement; timelineOut?: HTMLElement | null; marks?: HTMLElement; marksNote?: HTMLElement;
    animSeg?: { set(v: Anim): void }; viewSeg?: { set(v: View): void }; spinSeg?: { set(v: 'on' | 'off'): void };
    explode?: HTMLInputElement; compareSel?: HTMLSelectElement; compareNote?: HTMLElement;
    rows?: HTMLElement[]; boneTitle?: HTMLElement; bone?: (key: string, value: string) => void;
    chainList?: HTMLOListElement; chainVals?: HTMLElement[]; chainSum?: HTMLElement;
    tourTitle?: HTMLElement; tourText?: HTMLElement; tourPrev?: HTMLButtonElement; tourNext?: HTMLButtonElement;
  }
  let ui: Ui | null = null;
  // Während des Aufbaus hängt das Panel noch nicht im Dokument; die Anzeigen sollen trotzdem gefüllt werden
  let building = false;
  const live = () => (ui && (building || ui.wrap.isConnected) ? ui : null);

  /** Alle Knochen unterhalb eines Knochens (er selbst nicht) */
  const under = (index: number): Set<number> => {
    const out = new Set<number>();
    const walk = (i: number) => { for (const c of real!.bones[i].children) { out.add(c); walk(c); } };
    walk(index);
    return out;
  };

  // ---------- Zustand setzen: Modell und, falls offen, Bedienelemente ----------
  function applyView() {
    const x = view === 'bones';
    if (real && looks) {
      looks.solid.wireframe = looks.tint.wireframe = looks.child.wireframe = view === 'wire';
      const sub = selectedBone >= 0 ? under(selectedBone) : null;
      for (const b of real.bones) {
        const mat = b.index === selectedBone ? (x ? looks.tintXray : looks.tint) : sub?.has(b.index) ? (x ? looks.childXray : looks.child) : x ? looks.xray : looks.solid;
        for (const m of b.meshes) m.material = mat;
      }
      jointMeshes.forEach((m, i) => { const on = i === selectedBone; m.material = on ? jointSelMat : jointMat; m.scale.setScalar(on ? 2.4 : 1); });
    } else {
      for (const m of allMats) { m.wireframe = view === 'wire'; m.transparent = x; m.opacity = x ? 0.35 : 1; m.needsUpdate = true; }
    }
    bones.visible = x;
    if (x) syncBones();
  }
  function setView(v: View) { view = v; applyView(); live()?.viewSeg?.set(v); }
  function setSpin(on: boolean) { spin = on; live()?.spinSeg?.set(on ? 'on' : 'off'); }
  function setAnim(v: Anim) {
    anim = v; phase = 0;
    real?.play(v);
    live()?.animSeg?.set(v);
    refreshMarks(); refreshTree(); refreshBone(); syncTimeline();
  }
  function setPaused(p: boolean) { if (real) { real.paused = p; syncTimeline(); } }
  function setExplode(v: number) {
    if (!real) return;
    real.explode = v;
    const u = live();
    if (u?.explode) { u.explode.value = String(v); const out = u.explode.parentElement?.querySelector('output'); if (out) out.textContent = `${Math.round(v * 100)} %`; }
  }
  function selectBone(i: number) {
    selectedBone = i;
    chain = real && i >= 0 ? chainOf(parentOf, i) : [];
    chainJoints = new Set(chain.map((k) => real!.bones[k].group));
    axes.removeFromParent();
    axes.visible = i >= 0;
    if (real && i >= 0) {
      real.bones[i].group.add(axes);
      // Den Weg zum Knochen im Baum aufklappen
      for (let p = real.bones[i].parent; p; p = p.parent) collapsed.delete(p.index);
    }
    applyView(); refreshTree(); refreshBone(); refreshMarks(); refreshChain();
  }
  function setCompare(c: Compare) {
    if (!real || !ghost) return;
    if (c === 'held' && !held) c = 'off';
    compare = c;
    ghost.root.visible = c !== 'off';
    if (c === 'bind') ghost.play(null);
    else if (c === 'held') { ghost.play(held!.clip); ghost.seek(held!.time); }
    else if (c !== 'off') ghost.play(c);
    const u = live();
    if (u?.compareSel) u.compareSel.value = c;
    if (u?.compareNote) u.compareNote.textContent = {
      off: 'Kein Vergleich eingeblendet.',
      bind: 'Blau: die Bindepose, also das Modell ohne Animation. Wo beide Modelle gleich stehen, verdeckt das Hauptmodell das blaue.',
      held: held ? `Blau: die gemerkte Pose (${ANIM_LABEL[held.clip]}, ${held.time.toFixed(3)} s).` : '',
      idle: `Blau: die Animation «${ANIM_LABEL.idle}», sie läuft gleichzeitig mit.`, walk: `Blau: die Animation «${ANIM_LABEL.walk}», sie läuft gleichzeitig mit.`, attack: `Blau: die Animation «${ANIM_LABEL.attack}», sie läuft gleichzeitig mit.`
    }[c];
    refreshBone();
  }
  function step(frames: number) { if (real) { real.step(frames); syncTimeline(); refreshLive(); } }

  // ---------- Geführte Erklärung: Jeder Schritt stellt den Inspektor so ein, dass man sieht, wovon der Text spricht ----------
  const boneIndex = (name: string) => real?.bones.findIndex((b) => b.name === name) ?? -1;
  /** Zeitpunkt im laufenden Clip, an dem ein Knochen am weitesten von seiner Ruhelage weggedreht ist */
  const widestFrame = (bone: number): number => {
    const r = real!;
    const clip = r.current ? r.info(r.current) : null;
    if (!clip || bone < 0) return 0;
    let best = 0, bestAt = 0;
    for (let t = 0; t <= clip.length + 1e-6; t += clip.step) {
      r.seek(t);
      const a = r.pose(bone).rotation;
      const size = Math.hypot(a[0], a[1], a[2]);
      if (size > best) { best = size; bestAt = t; }
    }
    return bestAt;
  };
  const TOUR: { key: string; title: string; text: () => string; apply: () => void }[] = [
    {
      key: 'cubes', title: 'Würfel',
      text: () => `Das Modell besteht aus ${real!.cubeCount} Quadern. Jeder hat eine Grösse, eine Lage und für jede seiner sechs Flächen einen Ausschnitt aus der ${real!.textureSize[0]} × ${real!.textureSize[1]} Pixel grossen Textur. Die Explosionsansicht zieht die Teile auseinander: Körpersegmente, Kopf, Zangen und Beine werden als einzelne Baugruppen sichtbar. Der Regler «Explosionsansicht» steht weiter unten.`,
      apply: () => { setCompare('off'); setView('material'); setAnim('idle'); setPaused(true); real!.seek(0); selectBone(-1); setExplode(0.7); }
    },
    {
      key: 'bones', title: 'Knochen',
      text: () => `Die Quader hängen an ${real!.bones.length} Knochen. Ein Knochen ist nur ein benannter Punkt mit einem Elternknochen; hier erscheint er als Raute. Gewählt ist segment_2 in der Körpermitte: Seine eigenen Quader leuchten kräftig. Alles, was an ihm hängt (hinterer Körper, Schwanz, ein Beinpaar), leuchtet schwach, denn es bewegt sich mit ihm mit.`,
      apply: () => { setCompare('off'); setExplode(0); setAnim('idle'); setPaused(true); real!.seek(0); setView('bones'); selectBone(boneIndex('segment_2')); }
    },
    {
      key: 'pivot', title: 'Drehpunkt',
      text: () => 'Ein Knochen dreht sich um seinen Drehpunkt (Pivot). Die drei Achsen zeigen ihn am gewählten Oberschenkel leg_1_1: Rot X, Grün Y, Blau Z, wie in der Modelldatei. Zieh an der Zeitleiste: Der Unterschenkel tibia_1_1 geht mit, weil er die Drehung seines Elternknochens erbt und seine eigene obendrauf legt.',
      apply: () => { setCompare('off'); setExplode(0); setView('material'); setAnim('walk'); setPaused(true); real!.seek(0.2); selectBone(boneIndex('leg_1_1')); setSpin(false); }
    },
    {
      key: 'chain', title: 'Kette',
      text: () => 'Wo ein Knochen im Modell steht, ergibt sich aus der Kette seiner Vorfahren: Die Drehungen werden von der Wurzel her der Reihe nach angewendet. Gewählt ist der Unterschenkel tibia_1_1 in einem Bild aus «Laufen»; die orange Linie zeigt seinen Weg von der Wurzel. Unter «Transformationskette» steht, um wie viel Grad jeder Knochen auf diesem Weg gerade von seiner Ruhelage abweicht und was daraus für den Unterschenkel folgt: wie viel er erbt und was seine eigene Drehung daran ändert.',
      apply: () => { setCompare('off'); setExplode(0); setAnim('walk'); setPaused(true); real!.seek(widestFrame(boneIndex('leg_1_1'))); setView('bones'); selectBone(boneIndex('tibia_1_1')); setSpin(false); }
    },
    {
      key: 'keys', title: 'Schlüsselbilder',
      text: () => {
        const c = real!.info('walk')!;
        const per = Math.round(c.rotationKeys / Math.max(1, c.animated.length));
        return `Eine Animation ist eine Liste von Schlüsselbildern: Zeitpunkt und Drehung je Knochen. «Laufen» dauert ${c.length} s und enthält für ${c.animated.length} Knochen je ${per} Schlüsselbilder im Abstand von ${c.step} s. Dazwischen rechnet dieser Betrachter linear. «Bild vor» geht von Schlüsselbild zu Schlüsselbild; unter «Gewählter Knochen» stehen die Werte, die gerade gelten.`;
      },
      apply: () => { setCompare('off'); setExplode(0); setView('material'); setAnim('walk'); setPaused(true); real!.seek(0); selectBone(boneIndex('head')); }
    },
    {
      key: 'compare', title: 'Vergleichen',
      text: () => 'Das blaue zweite Modell zeigt die Bindepose: das Modell ohne Animation. Davor steht ein Bild aus «Laufen», gewählt ist das Bein leg_0_1. Wo beide Modelle gleich stehen, verdeckt das Hauptmodell das blaue; sichtbar bleibt es dort, wo die Animation etwas bewegt hat. Die Zeile «Abweichung zum Vergleich» nennt den Unterschied in Grad. Unter «Vergleich» kannst du stattdessen eine gemerkte Pose oder eine zweite Animation einblenden.',
      apply: () => { setExplode(0); setView('material'); setAnim('walk'); setPaused(true); real!.seek(widestFrame(boneIndex('leg_0_1'))); selectBone(boneIndex('leg_0_1')); setCompare('bind'); setSpin(false); }
    }
  ];
  function setTour(i: number) {
    // Die Erklärung spricht von Knochen des Silberfischs
    if (i >= 0 && mob !== MOBS[0]) { pendingPoint = i; choose(MOBS[0].id); return; }
    tour = i;
    if (real && i >= 0) { TOUR[i].apply(); syncTimeline(); refreshLive(); }
    if (real && i < 0) { setCompare('off'); setExplode(0); setPaused(false); }
    refreshTour();
  }
  function refreshTour() {
    const u = live();
    if (!u?.tourTitle || !real) return;
    const on = tour >= 0;
    u.tourTitle.textContent = on ? `Schritt ${tour + 1} von ${TOUR.length}: ${TOUR[tour].title}` : 'In sechs Schritten durch das Modell';
    u.tourText!.textContent = on ? TOUR[tour].text() : 'Würfel, Knochen, Drehpunkt, Kette, Schlüsselbilder, Vergleich: Jeder Schritt stellt den Inspektor so ein, dass du siehst, wovon der Text spricht. Du kannst jederzeit selbst weiterdrehen.';
    u.tourPrev!.hidden = !on;
    u.tourPrev!.disabled = tour <= 0;
    u.tourNext!.textContent = !on ? 'Erklärung starten' : tour === TOUR.length - 1 ? 'Beenden' : 'Weiter';
  }

  // ---------- Anzeigen auffrischen ----------
  const vec = (v: readonly number[], digits = 1) => v.map((n) => (Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n).toFixed(digits)).join(' · ');
  /** Schaltfläche und Zeitleiste an den Zustand des Modells angleichen */
  function syncTimeline(moveSlider = true) {
    const u = live();
    if (!real || !u) return;
    const clip = real.current ? real.info(real.current) : null;
    if (u.play) { u.play.textContent = real.paused ? 'Abspielen' : 'Pause'; u.play.setAttribute('aria-pressed', String(!real.paused)); }
    if (u.timeline && clip) {
      u.timeline.max = String(clip.length);
      if (moveSlider) u.timeline.value = String(real.time);
      const frames = Math.round(clip.length / clip.step);
      if (u.timelineOut) u.timelineOut.textContent = `Bild ${Math.round(real.time / clip.step)} von ${frames} · ${real.time.toFixed(3)} s${clip.loop ? ' · Schleife' : ''}`;
    }
  }
  /** Marken unter der Zeitleiste: Schlüsselbilder des gewählten Knochens, sonst das Bildraster des Clips */
  function refreshMarks() {
    const u = live();
    if (!real || !u?.marks || !real.current) return;
    const clip = real.info(real.current)!;
    const b = selectedBone >= 0 ? real.bones[selectedBone] : null;
    let times: number[];
    if (b) { const k = real.keyTimes(real.current, b.name); times = [...new Set([...k.rotation, ...k.position])]; }
    else times = Array.from({ length: Math.round(clip.length / clip.step) + 1 }, (_, i) => i * clip.step);
    u.marks.replaceChildren(...times.map((t) => { const m = el('span', 'key-mark'); m.style.left = `${(t / clip.length) * 100}%`; return m; }));
    u.marksNote!.textContent = b
      ? times.length ? `Marken: ${times.length} Schlüsselbilder von ${b.name} in «${ANIM_LABEL[anim]}».` : `${b.name} hat in «${ANIM_LABEL[anim]}» keine Schlüsselbilder; er bewegt sich höchstens mit seinem Elternknochen mit.`
      : `Marken: Bildraster von «${ANIM_LABEL[anim]}», ${times.length - 1} Bilder zu ${clip.step} s.`;
  }
  function refreshTree() {
    const u = live();
    if (!real || !u?.rows) return;
    const animated = new Set(real.current ? real.info(real.current)!.animated : []);
    const sub = selectedBone >= 0 ? under(selectedBone) : null;
    real.bones.forEach((b, i) => {
      const row = u.rows![i];
      let hidden = false;
      for (let p = b.parent; p; p = p.parent) if (collapsed.has(p.index)) hidden = true;
      row.hidden = hidden;
      row.setAttribute('aria-selected', String(i === selectedBone));
      if (b.children.length) row.setAttribute('aria-expanded', String(!collapsed.has(i)));
      row.classList.toggle('is-under', !!sub?.has(i));
      row.classList.toggle('is-animated', animated.has(b.name));
      row.tabIndex = i === (selectedBone >= 0 ? selectedBone : 0) ? 0 : -1;
    });
  }
  function refreshBone() {
    const u = live();
    if (!real || !u?.bone) return;
    const b = selectedBone >= 0 ? real.bones[selectedBone] : null;
    u.boneTitle!.textContent = b ? b.name : 'Kein Knochen gewählt';
    if (!b) { for (const k of ['parent', 'kids', 'cubes', 'depth', 'pivot', 'rest', 'keys', 'rot', 'pos', 'diff']) u.bone(k, '–'); return; }
    const sub = under(b.index);
    const moved = [...sub].reduce((s, i) => s + real!.bones[i].meshes.length, b.meshes.length);
    u.bone('parent', b.parent ? b.parent.name : 'keiner (Wurzel)');
    u.bone('kids', b.children.length ? b.children.map((i) => real!.bones[i].name).join(', ') : 'keine');
    u.bone('cubes', `${b.meshes.length} eigene · ${moved} mitbewegt`);
    u.bone('depth', `${b.depth} (Wurzel = 0)`);
    u.bone('pivot', vec(b.pivot));
    u.bone('rest', vec(b.rotation));
    const k = real.current ? real.keyTimes(real.current, b.name) : { rotation: [], position: [] };
    u.bone('keys', `${k.rotation.length} Drehung · ${k.position.length} Verschiebung`);
    refreshLive();
  }
  /** Werte, die sich mit jedem Bild ändern */
  function refreshLive() {
    const u = live();
    if (!real || !u?.bone || selectedBone < 0) return;
    const p = real.pose(selectedBone);
    u.bone('rot', vec(p.rotation));
    u.bone('pos', vec(p.position, 2));
    if (ghost && compare !== 'off') { const g = ghost.pose(selectedBone); u.bone('diff', vec(p.rotation.map((v, i) => v - g.rotation[i]))); }
    else u.bone('diff', 'kein Vergleich');
    refreshChainLive();
  }
  /** Glieder der Kette neu aufbauen (nach einer Auswahl) */
  function refreshChain() {
    const u = live();
    if (!real || !u?.chainList) return;
    u.chainVals = [];
    u.chainList.replaceChildren(...chain.map((i, n) => {
      const li = el('li', 'chain-row');
      li.style.setProperty('--n', String(n));
      const name = el('button', 'link-btn chain-name', real!.bones[i].name);
      name.type = 'button';
      if (n === chain.length - 1) name.setAttribute('aria-current', 'true');
      else name.addEventListener('click', () => { selectBone(i); live()?.chainList?.querySelector<HTMLElement>('[aria-current]')?.focus(); });
      const val = el('span', 'chain-val');
      li.append(name, val);
      u.chainVals!.push(val);
      return li;
    }));
    u.chainList.hidden = !chain.length;
    refreshChainLive();
  }
  /** Winkel der Kette für das aktuelle Bild */
  function refreshChainLive() {
    const u = live();
    if (!real || !u?.chainSum || !u.chainVals) return;
    if (!chain.length) { u.chainSum.textContent = 'Wähle einen Knochen: Dann steht hier sein Weg von der Wurzel und um wie viel Grad jeder Knochen auf diesem Weg gerade von seiner Ruhelage abweicht.'; return; }
    const r = chainRotation(chain.map((i) => ({ rest: restQ[i], now: real!.bones[i].group.quaternion })));
    r.own.forEach((a, n) => { const v = u.chainVals![n]; if (v) v.textContent = `${a.toFixed(1)}°`; });
    const name = real.bones[selectedBone].name;
    u.chainSum.textContent = chain.length === 1
      ? `${name} ist eine Wurzel: Er hat keinen Elternknochen und erbt nichts. Er steht ${r.total.toFixed(1)}° anders als in der Bindepose.`
      : `${name} steht ${r.total.toFixed(1)}° anders im Modell als in der Bindepose. Bliebe er selbst in Ruhe, wären es ${r.inherited.toFixed(1)}°: So viel erbt er von den ${chain.length - 1} Knochen über ihm. ${chainVerdict(r.total, r.inherited, r.own[r.own.length - 1])}`;
  }

  const exhibit: Exhibit = {
    project,
    root,
    accent: '#bff5e4',
    // Blickpunkt etwas über dem Modell: So bleibt die Wandziffer ganz im Bild
    focus: new THREE.Vector3(0, 1.75, -5.4),
    view: new THREE.Vector3(1.4, 2.3, 1.2),
    light: light([2.5, 6.8, -2.0], [0, 0.8, -5.4], 0xfff3e6, 160, 0.42),
    update(dt, _t, active) {
      if (!active && !root.visible) return;
      if (spin) turntable.rotation.y += dt * 0.25;
      phase += dt * speed;
      const p = phase;
      if (real) {
        real.update(dt * speed);
        if (ghost && compare !== 'off') {
          ghost.explode = real.explode;
          ghost.paused = real.paused || compare === 'held';
          ghost.update(dt * speed);
        }
        if (bones.visible) syncBones();
        // Zeitleiste und Messwerte mitführen, solange das Panel offen ist und die Animation läuft
        if (active && !real.paused && live()) { syncTimeline(); refreshLive(); }
        return;
      }
      // Grundhaltung zurücksetzen
      body.position.y = 0.78; body.rotation.set(0, 0, 0); neck.rotation.set(0, 0, 0);
      if (anim === 'idle') {
        body.position.y += Math.sin(p * 2) * 0.015;
        torso.scale.set(1 + Math.sin(p * 2) * 0.015, 1, 1);
        legs.forEach((l) => (l.rotation.x = 0));
        tail.rotation.y = Math.sin(p * 1.3) * 0.25;
        // Kopf folgt der Kamera (begrenzt)
        tmp.copy(env.camera.position);
        neck.worldToLocal(tmp);
        const target = THREE.MathUtils.clamp(Math.atan2(tmp.x, tmp.z), -0.7, 0.7);
        headYaw = damp(headYaw, target, 4, dt);
        neck.rotation.y = headYaw;
        neck.rotation.x = Math.sin(p * 0.7) * 0.05;
      } else if (anim === 'walk') {
        const w = p * 6;
        legs[0].rotation.x = Math.sin(w) * 0.55;
        legs[3].rotation.x = Math.sin(w) * 0.55;
        legs[1].rotation.x = -Math.sin(w) * 0.55;
        legs[2].rotation.x = -Math.sin(w) * 0.55;
        body.position.y += Math.abs(Math.cos(w)) * 0.05;
        body.rotation.z = Math.sin(w) * 0.04;
        neck.rotation.x = Math.sin(w * 2) * 0.05;
        tail.rotation.y = Math.sin(w) * 0.35;
        headYaw = 0;
      } else {
        const cyc = (p * 0.9) % 1;
        const lunge = cyc < 0.25 ? cyc / 0.25 : cyc < 0.4 ? 1 : Math.max(0, 1 - (cyc - 0.4) / 0.4);
        const e = lunge * lunge * (3 - 2 * lunge);
        body.rotation.x = -e * 0.22;
        neck.rotation.x = -e * 0.45;
        neck.position.z = 0.68 + e * 0.18;
        legs[0].rotation.x = legs[1].rotation.x = -e * 0.5;
        legs[2].rotation.x = legs[3].rotation.x = e * 0.3;
        tail.rotation.x = e * 0.4;
        spines.forEach((s, i) => (s.scale.y = 1 + e * (0.4 + i * 0.1)));
      }
      if (anim !== 'attack') { neck.position.z = 0.68; tail.rotation.x = 0; spines.forEach((s) => (s.scale.y = 1)); }

      if (bones.visible) syncBones();
    },
    buildControls(host) {
      buildMob(host);
      const wrap = el('div', 'insp-wrap');
      host.append(wrap);
      build(wrap);
    },
    showPoint(key) {
      const i = TOUR.findIndex((s) => s.key === key);
      if (i < 0) return;
      if (real) setTour(i); else pendingPoint = i;
    },
    key(e, down) {
      if (!down || !real || e.ctrlKey || e.metaKey || e.altKey) return false;
      if (e.key === ',') { step(-1); return true; }
      if (e.key === '.') { step(1); return true; }
      if (e.key === 'k' || e.key === 'K') { setPaused(!real.paused); return true; }
      return false;
    }
  };

  /** Ein Abschnitt des Inspektors mit Überschrift */
  function section(host: HTMLElement, title: string, tag?: string): HTMLElement {
    const s = el('section', 'insp');
    const h = el('div', 'insp-head');
    h.append(el('h4', 'insp-title', title));
    if (tag) h.append(el('span', 'insp-tag', tag));
    s.append(h);
    host.append(s);
    return s;
  }

  /** Auswahl der Kreatur; bleibt beim Wechsel stehen, nur der Inspektor darunter wird neu aufgebaut */
  function buildMob(host: HTMLElement) {
    const s = section(host, 'Kreatur', `${MOBS.length} aus dem Mod UMR`);
    const sel = el('select', 'select insp-select');
    sel.setAttribute('aria-label', 'Kreatur wählen');
    for (const m of MOBS) { const o = el('option', '', m.name); o.value = m.id; sel.append(o); }
    sel.addEventListener('change', () => choose(sel.value as MobId));
    s.append(sel);
    const go = (d: number) => choose(MOBS[(MOBS.indexOf(wanted) + d + MOBS.length) % MOBS.length].id);
    const nav = row(s);
    button(nav, 'Vorige', () => go(-1));
    button(nav, 'Nächste', () => go(1), 'primary');
    const text = el('p', 'guide-text');
    text.setAttribute('aria-live', 'polite');
    s.append(text);
    const facts = readouts(s, [{ key: 'kind', label: 'Gruppe' }, { key: 'hp', label: 'Lebenspunkte' }, { key: 'box', label: 'Trefferkasten (Blöcke)' }]);
    const can = el('p', 'tiny');
    s.append(can);
    segmented<'game' | 'big'>(s, 'Grösse', [{ value: 'game', label: 'Wie im Spiel' }, { value: 'big', label: 'Vergrössert' }], big ? 'big' : 'game', (v) => { big = v === 'big'; fit(); });
    segmented<'game' | 'hall'>(s, 'Licht', [{ value: 'game', label: 'Wie im Spiel' }, { value: 'hall', label: 'Ausstellung' }], gameLight.value ? 'game' : 'hall', (v) => { gameLight.value = v === 'game' ? 1 : 0; });
    s.append(el('p', 'tiny', 'Ein Block ist einen Meter breit. Die graue Figur ist so gross wie eine Spielfigur (1,8 Blöcke). Die Blöcke sind eigene Zeichnungen.'));
    refreshMob = () => {
      sel.value = wanted.id;
      text.textContent = wanted.text;
      facts('kind', wanted.kind);
      facts('hp', String(wanted.hp));
      facts('box', wanted.box.map((v) => String(v).replace('.', ',')).join(' × '));
      can.textContent = `Fähigkeiten: ${wanted.can}.`;
    };
    refreshMob();
  }

  function build(wrap: HTMLElement) {
    ui = { wrap };
    const u = ui;
    const r = real;
    if (!r) {
      // Solange das Modell lädt (oder falls es fehlt): der Würfel-Nachbau mit einfacher Steuerung
      segmented<Anim>(wrap, 'Animation', [{ value: 'idle', label: 'Ruhe' }, { value: 'walk', label: 'Laufen' }, { value: 'attack', label: 'Angriff' }], anim, (v) => { anim = v; phase = 0; });
      u.viewSeg = segmented<View>(wrap, 'Ansicht', [{ value: 'material', label: 'Textur' }, { value: 'wire', label: 'Drahtgitter' }, { value: 'bones', label: 'Knochen' }], view, (v) => { view = v; applyView(); });
      u.spinSeg = segmented<'on' | 'off'>(wrap, 'Drehteller', [{ value: 'on', label: 'Dreht' }, { value: 'off', label: 'Steht' }], spin ? 'on' : 'off', (v) => { spin = v === 'on'; });
      slider(wrap, 'Tempo', 0.2, 2, 0.05, speed, (v) => { speed = v; }, (v) => `${v.toFixed(2)}×`);
      note(wrap, 'Das UMR-Modell lädt noch oder ist nicht verfügbar; zu sehen ist ein Würfel-Nachbau.');
      return;
    }

    // --- Geführte Erklärung
    const guide = section(wrap, 'Erklärung', 'stellt den Inspektor ein');
    guide.classList.add('insp-guide');
    u.tourTitle = el('p', 'guide-title');
    u.tourText = el('p', 'guide-text');
    u.tourText.setAttribute('aria-live', 'polite');
    const gr = el('div', 'ctl-row');
    u.tourPrev = button(gr, 'Zurück', () => setTour(tour - 1));
    u.tourNext = button(gr, '', () => setTour(tour >= TOUR.length - 1 ? -1 : tour + 1), 'primary');
    guide.append(u.tourTitle, u.tourText, gr);

    // --- Wiedergabe
    const pb = section(wrap, 'Wiedergabe');
    u.animSeg = segmented<Anim>(pb, 'Animation', (['idle', 'walk', 'attack'] as Anim[]).map((value) => ({ value, label: ANIM_LABEL[value] })), anim, (v) => setAnim(v));
    const tr = el('div', 'ctl-row transport');
    pb.append(tr);
    const back = button(tr, '◀ Bild', () => step(-1));
    back.setAttribute('aria-label', 'Ein Bild zurück');
    u.play = button(tr, '', () => setPaused(!r.paused));
    const fwd = button(tr, 'Bild ▶', () => step(1));
    fwd.setAttribute('aria-label', 'Ein Bild vor');
    u.timeline = slider(pb, 'Zeitleiste', 0, 1, 0.001, 0, (v) => { r.paused = true; r.seek(v); syncTimeline(false); refreshLive(); }, (v) => `${v.toFixed(3)} s`);
    u.timelineOut = u.timeline.parentElement?.querySelector('output') ?? null;
    u.marks = el('div', 'key-marks');
    u.marks.setAttribute('aria-hidden', 'true');
    u.marksNote = el('p', 'tiny');
    u.timeline.after(u.marks, u.marksNote);
    slider(pb, 'Tempo', 0.1, 2, 0.05, speed, (v) => { speed = v; }, (v) => `${v.toFixed(2)}×`);
    pb.append(el('p', 'tiny', 'Tasten im Raum: Komma und Punkt für Einzelbilder, K für Pause.'));

    // --- Ansicht
    const vw = section(wrap, 'Ansicht');
    u.viewSeg = segmented<View>(vw, 'Darstellung', [{ value: 'material', label: 'Textur' }, { value: 'wire', label: 'Drahtgitter' }, { value: 'bones', label: 'Knochen' }], view, (v) => setView(v));
    u.explode = slider(vw, 'Explosionsansicht', 0, 1, 0.01, r.explode, (v) => { r.explode = v; }, (v) => `${Math.round(v * 100)} %`);
    segmented<'front' | 'side' | 'back'>(vw, 'Referenzansicht', [{ value: 'front', label: 'Vorne' }, { value: 'side', label: 'Seite' }, { value: 'back', label: 'Hinten' }], 'front', (v) => {
      // Der Drehteller stellt das Modell in eine feste Lage; die Kamera bleibt, wo sie ist
      setSpin(false);
      turntable.rotation.y = { front: 0, side: Math.PI / 2, back: Math.PI }[v];
    });
    u.spinSeg = segmented<'on' | 'off'>(vw, 'Drehteller', [{ value: 'on', label: 'Dreht' }, { value: 'off', label: 'Steht' }], spin ? 'on' : 'off', (v) => { spin = v === 'on'; });
    button(row(vw), 'Ansicht zurücksetzen', () => { turntable.rotation.y = 0; setSpin(false); setExplode(0); env.resetView(); });

    // --- Vergleich
    const cp = section(wrap, 'Vergleich', 'zweites Modell in Blau');
    const sel = el('select', 'select insp-select');
    sel.setAttribute('aria-label', 'Vergleich wählen');
    const opt = (value: Compare, label: string) => { const o = el('option', '', label); o.value = value; sel.append(o); return o; };
    opt('off', 'Aus');
    opt('bind', 'Bindepose (ohne Animation)');
    const heldOpt = opt('held', 'Gemerkte Pose');
    heldOpt.disabled = !held;
    (['idle', 'walk', 'attack'] as Anim[]).forEach((a) => opt(a, `Animation «${ANIM_LABEL[a]}»`));
    sel.addEventListener('change', () => setCompare(sel.value as Compare));
    u.compareSel = sel;
    u.compareNote = el('p', 'tiny');
    const cr = el('div', 'ctl-row');
    button(cr, 'Diese Pose merken und vergleichen', () => {
      held = { clip: anim, time: r.time };
      heldOpt.disabled = false;
      setCompare('held');
    });
    cp.append(sel, cr, u.compareNote);

    // --- Knochenbaum
    const tb = section(wrap, 'Knochenbaum', `${r.bones.length} Knochen`);
    const tree = el('div', 'tree');
    tree.setAttribute('role', 'tree');
    tree.setAttribute('aria-label', 'Knochenhierarchie');
    // Reihenfolge wie im Baum: Eltern vor Kindern, Geschwister in Dateireihenfolge
    const order: number[] = [];
    const visit = (i: number) => { order.push(i); r.bones[i].children.forEach(visit); };
    r.bones.filter((b) => !b.parent).forEach((b) => visit(b.index));
    const rows: HTMLElement[] = [];
    for (const i of order) {
      const b = r.bones[i];
      const item = el('div', 'tree-row');
      item.setAttribute('role', 'treeitem');
      item.setAttribute('aria-level', String(b.depth + 1));
      item.dataset.i = String(i);
      item.style.setProperty('--depth', String(b.depth));
      const twist = el('span', 'tree-twist');
      twist.setAttribute('aria-hidden', 'true');
      const meta = el('span', 'tree-meta', b.meshes.length ? `${b.meshes.length} W` : '');
      const dot = el('span', 'tree-dot');
      dot.title = 'im gewählten Clip animiert';
      item.append(twist, el('span', 'tree-name', b.name), dot, meta);
      item.setAttribute('aria-label', `${b.name}, ${b.meshes.length} Würfel${b.children.length ? `, ${b.children.length} Kindknochen` : ''}`);
      rows[i] = item;
      tree.append(item);
    }
    u.rows = rows;
    const visible = () => order.filter((i) => !rows[i].hidden);
    const toggle = (i: number, open?: boolean) => {
      if (!r.bones[i].children.length) return;
      if (open ?? collapsed.has(i)) collapsed.delete(i); else collapsed.add(i);
      refreshTree();
    };
    tree.addEventListener('click', (e) => {
      const item = (e.target as HTMLElement).closest<HTMLElement>('.tree-row');
      if (!item) return;
      const i = Number(item.dataset.i);
      if ((e.target as HTMLElement).classList.contains('tree-twist')) { toggle(i); return; }
      selectBone(i === selectedBone ? -1 : i);
      item.focus();
    });
    tree.addEventListener('keydown', (e) => {
      const item = (e.target as HTMLElement).closest<HTMLElement>('.tree-row');
      if (!item) return;
      const i = Number(item.dataset.i);
      const vis = visible();
      const at = vis.indexOf(i);
      const go = (to: number | undefined) => { if (to === undefined) return; rows.forEach((x, k) => (x.tabIndex = k === to ? 0 : -1)); rows[to].focus(); };
      let used = true;
      if (e.key === 'ArrowDown') go(vis[at + 1]);
      else if (e.key === 'ArrowUp') go(vis[at - 1]);
      else if (e.key === 'Home') go(vis[0]);
      else if (e.key === 'End') go(vis[vis.length - 1]);
      else if (e.key === 'ArrowRight') { if (collapsed.has(i)) toggle(i, true); else go(r.bones[i].children[0]); }
      else if (e.key === 'ArrowLeft') { if (r.bones[i].children.length && !collapsed.has(i)) toggle(i, false); else go(r.bones[i].parent?.index); }
      else if (e.key === 'Enter' || e.key === ' ') { selectBone(i === selectedBone ? -1 : i); rows[i].focus(); }
      else used = false;
      // Die Pfeiltasten gehören hier dem Baum, nicht dem Raumwechsel
      if (used) { e.preventDefault(); e.stopPropagation(); }
    });
    tb.append(tree, el('p', 'tiny', 'Punkt: im gewählten Clip animiert. W: eigene Würfel. Pfeiltasten bewegen, Eingabe wählt.'));

    // --- Gewählter Knochen
    const bi = section(wrap, 'Gewählter Knochen');
    u.boneTitle = el('p', 'insp-name');
    bi.append(u.boneTitle);
    u.bone = readouts(bi, [
      { key: 'parent', label: 'Elternknochen' }, { key: 'depth', label: 'Stufe' },
      { key: 'kids', label: 'Kindknochen' }, { key: 'cubes', label: 'Würfel' },
      { key: 'pivot', label: 'Drehpunkt x · y · z (px)' }, { key: 'rest', label: 'Ruhedrehung (°)' },
      { key: 'rot', label: 'Drehung jetzt (°)' }, { key: 'pos', label: 'Verschiebung jetzt (px)' },
      { key: 'keys', label: 'Schlüsselbilder im Clip' }, { key: 'diff', label: 'Abweichung zum Vergleich (°)' }
    ]);
    bi.append(el('p', 'tiny', 'Drehpunkt und Ruhedrehung stehen so in der Geometriedatei. «Jetzt» ist, was die Animation in diesem Bild dazugibt.'));

    // --- Transformationskette
    const ch = section(wrap, 'Transformationskette', 'Wurzel zuerst');
    u.chainList = el('ol', 'chain');
    u.chainList.setAttribute('aria-label', 'Knochen von der Wurzel bis zum gewählten Knochen, mit dem Winkel zur eigenen Ruhelage');
    u.chainSum = el('p', 'tiny');
    ch.append(u.chainList, u.chainSum, el('p', 'tiny', 'Je Knochen: Winkel zwischen seiner Ruhedrehung und seiner Drehung in diesem Bild. Die Winkel lassen sich nicht einfach zusammenzählen, weil die Achsen verschieden sind; die Angabe darüber ist aus den Drehungen selbst gerechnet.'));

    // --- Modell
    const mi = section(wrap, 'Modell', 'beim Laden gezählt');
    const levels = Math.max(...r.bones.map((b) => b.depth)) + 1;
    readouts(mi, [
      { key: 'b', label: 'Knochen', value: String(r.bones.length) }, { key: 'c', label: 'Würfel', value: String(r.cubeCount) },
      { key: 't', label: 'Textur', value: `${r.textureSize[0]} × ${r.textureSize[1]} px` }, { key: 'l', label: 'Hierarchiestufen', value: String(levels) }
    ]);
    const clips = el('table', 'insp-table');
    const head = el('tr');
    ['Clip', 'Länge', 'Bilder', 'Knochen', 'Schlüssel'].forEach((h) => { const th = el('th', '', h); th.scope = 'col'; head.append(th); });
    clips.append(head);
    for (const name of r.clips) {
      const c = r.info(name)!;
      const rowEl = el('tr');
      const th = el('th', '', `${ANIM_LABEL[name as Anim] ?? name}${c.loop ? ' ↻' : ''}`);
      th.scope = 'row';
      rowEl.append(th, el('td', '', `${c.length} s`), el('td', '', String(Math.round(c.length / c.step))), el('td', '', String(c.animated.length)), el('td', '', String(c.rotationKeys + c.positionKeys)));
      clips.append(rowEl);
    }
    mi.append(clips, el('p', 'tiny', '↻ = Schleife. Bilder: Länge geteilt durch den kleinsten Abstand zweier Schlüsselbilder.'));
    note(mi, 'Modell, Textur und Animationen aus dem Mod UMR (Stand 17. Dezember 2026), gerendert mit einem eigenen Bedrock-Loader für Three.js.');
    note(mi, r.unsupported.length
      ? `Der Loader stellt nicht alles dar. Übersprungen: ${r.unsupported.join(', ')}.`
      : 'Loader: Knochen mit Pivots, Würfel mit UV je Fläche, Schlüssel für Drehung, Verschiebung und Grösse, lineare Interpolation. Diese Dateien enthalten nichts, was er überspringen müsste. Molang-Ausdrücke würde er melden und nie ausführen.');

    building = true;
    setCompare(compare);
    refreshTour(); refreshTree(); refreshBone(); refreshMarks(); refreshChain(); syncTimeline();
    building = false;
  }

  const va = new THREE.Vector3();
  function syncBones() {
    turntable.updateMatrixWorld(true);
    joints.forEach((j, i) => {
      j.getWorldPosition(tmp);
      turntable.worldToLocal(tmp);
      jointMeshes[i].position.copy(tmp);
    });
    const arr = lineGeo.attributes.position.array as Float32Array;
    const sel = selGeo.attributes.position.array as Float32Array;
    const chosen = real && selectedBone >= 0 ? joints[selectedBone] : null;
    let n = 0;
    pairs.forEach(([a, b], i) => {
      a.getWorldPosition(tmp); turntable.worldToLocal(tmp);
      b.getWorldPosition(va); turntable.worldToLocal(va);
      arr.set([tmp.x, tmp.y, tmp.z, va.x, va.y, va.z], i * 6);
      // Verbindungen des gewählten Knochens zu Eltern und Kindern in der Akzentfarbe
      // und der ganze Weg von der Wurzel bis zu ihm
      if (chosen && (a === chosen || chainJoints.has(b))) { sel.set([tmp.x, tmp.y, tmp.z, va.x, va.y, va.z], n * 6); n++; }
    });
    lineGeo.attributes.position.needsUpdate = true;
    selGeo.attributes.position.needsUpdate = true;
    selGeo.setDrawRange(0, n * 2);
  }
  return exhibit;
}
