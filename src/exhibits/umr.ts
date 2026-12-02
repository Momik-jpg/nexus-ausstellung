import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { damp, emissive, light, mesh, plinth, box } from './kit';
import { button, el, group, note, row, segmented, slider } from '../ui/controls';
import { loadBedrock, type BedrockRig } from './bedrock';

type Anim = 'idle' | 'walk' | 'attack';
type View = 'material' | 'wire' | 'bones';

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
  const disc = mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.06, 96), mats.metal);
  disc.position.y = 0.03;
  turntable.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.76, 0.008, 6, 128), emissive(0xbff5e4, 2.2));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.065;
  turntable.add(ring);
  for (let i = 0; i < 3; i++) {
    const pane = mesh(box(2.2, 4.2, 0.04), mats.frostedGlass, false);
    pane.position.set(-2.6 + i * 2.6, 2.1, -9.4 + Math.abs(i - 1) * 0.5);
    pane.rotation.y = (i - 1) * -0.25;
    root.add(pane);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 4.2, 0.05), emissive(0xd8fff2, 1.6));
    edge.position.set(pane.position.x + 1.1 * Math.cos(pane.rotation.y), 2.1, pane.position.z - 1.1 * Math.sin(pane.rotation.y));
    root.add(edge);
  }
  // Werkbank mit Messwerkzeugen
  const bench = mesh(box(2.6, 0.06, 0.8), mats.blackMetal);
  bench.position.set(4.3, 0.92, -7.6);
  root.add(bench);
  for (const x of [3.1, 5.5]) {
    const leg = mesh(box(0.05, 0.9, 0.7), mats.metal);
    leg.position.set(x, 0.45, -7.6);
    root.add(leg);
  }

  // ---------- Kreatur aus Würfeln mit Knochenhierarchie ----------
  const skin = new THREE.MeshStandardMaterial({ map: pixelTexture(7, ['#3a5a48', '#2f4d3d', '#466b55', '#29443a', '#527a62']), roughness: 0.9, envMapIntensity: 0.5 });
  const belly = new THREE.MeshStandardMaterial({ map: pixelTexture(3, ['#8f8467', '#7d7358', '#9a8f72']), roughness: 0.92, envMapIntensity: 0.5 });
  const allMats = [skin, belly];

  const rig = new THREE.Group(); // Wurzelknochen
  rig.position.y = 0.06;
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

  // Knochen-Overlay
  const bones = new THREE.Group();
  bones.visible = false;
  turntable.add(bones);
  const boneMat = new THREE.LineBasicMaterial({ color: 0xbfb3ff, depthTest: false, transparent: true });
  const jointMat = new THREE.MeshBasicMaterial({ color: 0xd9d2ff, depthTest: false, transparent: true });
  let joints: THREE.Object3D[] = [];
  let jointMeshes: THREE.Mesh[] = [];
  let pairs: [THREE.Object3D, THREE.Object3D][] = [];
  let lineGeo = new THREE.BufferGeometry();
  const lines = new THREE.LineSegments(lineGeo, boneMat);
  lines.renderOrder = 20;
  lines.frustumCulled = false;
  bones.add(lines);
  const setSkeleton = (j: THREE.Object3D[], pr: [THREE.Object3D, THREE.Object3D][], jointSize: number) => {
    // Die Materialien der alten Gelenke bleiben bestehen: Der Renderer bereitet beim Raumaufbau gerade Shader vor
    // (compileAsync) und stolpert, wenn eines davon in diesem Moment freigegeben wird.
    jointMeshes.forEach((m) => { bones.remove(m); m.geometry.dispose(); });
    joints = j;
    pairs = pr;
    jointMeshes = j.map(() => {
      // Eigenes Material je Gelenk, damit sich ein einzelner Knochen hervorheben lässt
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(jointSize), jointMat.clone());
      m.renderOrder = 20;
      bones.add(m);
      return m;
    });
    lineGeo.dispose();
    lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pr.length * 6), 3));
    lines.geometry = lineGeo;
  };
  setSkeleton([rig, body, neck, tail, ...legs], [[rig, body], [body, neck], [body, tail], ...legs.map((l) => [body, l] as [THREE.Object3D, THREE.Object3D])], 0.045);

  // ---------- Modell aus einem UMR-Arbeitsstand (Projektdateien) ----------
  // Corrupted Silverfish: Geometrie V07, Textur V06, Animationen V08 (aus dem aktiven UMR-Worktree kopiert)
  let real: BedrockRig | null = null;
  const animName: Record<Anim, string> = { idle: 'idle', walk: 'walk', attack: 'attack' };
  const modelDir = `${import.meta.env.BASE_URL}models/umr/`;
  loadBedrock(`${modelDir}silverfish_v07.geo.json`, `${modelDir}silverfish_v06.png`, `${modelDir}silverfish_v08.animation.json`)
    .then((r) => {
      real = r;
      // Auf den Drehteller einpassen: im Spiel knapp einen Block lang, hier vergrössert
      const holder = new THREE.Group();
      holder.add(r.root);
      const bb = new THREE.Box3().setFromObject(r.root);
      const size = bb.getSize(new THREE.Vector3());
      const k = 2.3 / Math.max(size.x, size.z);
      holder.scale.setScalar(k);
      holder.position.y = 0.065 - bb.min.y * k;
      turntable.add(holder);
      rig.visible = false;
      allMats.push(r.material);
      r.material.wireframe = view === 'wire';
      r.material.transparent = view === 'bones';
      r.material.opacity = view === 'bones' ? 0.35 : 1;
      setSkeleton(r.bones.map((b) => b.group), r.bones.filter((b) => b.parent).map((b) => [b.parent!.group, b.group] as [THREE.Object3D, THREE.Object3D]), 0.03);
      r.play(animName[anim]);
    })
    .catch((e) => console.warn('UMR-Modell nicht geladen, Würfel-Nachbau bleibt', e));

  let anim: Anim = 'idle';
  let view: View = 'material';
  let playBtn: HTMLButtonElement | null = null;
  let timeline: HTMLInputElement | null = null;
  let timelineOut: HTMLElement | null = null;
  let spinCtl: { set: (v: 'on' | 'off') => void } | null = null;
  let selectedBone = -1;
  let tinted: THREE.Mesh[] = [];
  let tintMat: THREE.MeshStandardMaterial | null = null;
  let spin = true;
  let speed = 1;
  let phase = 0;
  let headYaw = 0;
  const tmp = new THREE.Vector3();

  const exhibit: Exhibit = {
    project,
    root,
    accent: '#bff5e4',
    focus: new THREE.Vector3(0, 1.2, -5.4),
    view: new THREE.Vector3(1.4, 2.3, 1.2),
    light: light([2.5, 6.8, -2.0], [0, 0.8, -5.4], 0xfff3e6, 160, 0.42),
    update(dt, _t, active) {
      if (!active && !root.visible) return;
      if (spin) turntable.rotation.y += dt * 0.25;
      phase += dt * speed;
      const p = phase;
      if (real) {
        real.update(dt * speed);
        if (bones.visible) syncBones();
        // Zeitleiste mitführen, solange das Panel offen ist und die Animation läuft
        if (active && timeline?.isConnected && !real.paused) syncTimeline();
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
      const rigNow = real;
      segmented<Anim>(host, 'Animation', [
        { value: 'idle', label: 'Ruhe' }, { value: 'walk', label: 'Laufen' }, { value: 'attack', label: 'Angriff' }
      ], anim, (v) => { anim = v; phase = 0; real?.play(animName[v]); syncTimeline(); });
      // Abspielen, Pause und Zeitleiste: nur mit dem geladenen Modell, der Würfel-Nachbau hat keine Schlüsselbilder
      if (rigNow) {
        const r = row(host);
        playBtn = button(r, '', () => { rigNow.paused = !rigNow.paused; syncTimeline(); });
        button(r, 'Ansicht zurücksetzen', () => {
          turntable.rotation.y = 0; spin = false; spinCtl?.set('off');
          env.resetView();
        });
        timeline = slider(host, 'Zeitleiste', 0, 1, 0.005, 0, (v) => { rigNow.paused = true; rigNow.seek(v); syncTimeline(false); }, (v) => `${v.toFixed(2)} s`);
        timelineOut = timeline.parentElement?.querySelector('output') ?? null;
        syncTimeline();
        segmented<'front' | 'side' | 'back'>(host, 'Referenzansicht', [
          { value: 'front', label: 'Vorne' }, { value: 'side', label: 'Seite' }, { value: 'back', label: 'Hinten' }
        ], 'front', (v) => {
          // Der Drehteller stellt das Modell in eine feste Lage; die Kamera bleibt, wo sie ist
          spin = false; spinCtl?.set('off');
          turntable.rotation.y = { front: 0, side: Math.PI / 2, back: Math.PI }[v];
        });
      }
      segmented<View>(host, 'Ansicht', [
        { value: 'material', label: 'Textur' }, { value: 'wire', label: 'Drahtgitter' }, { value: 'bones', label: 'Knochen' }
      ], view, (v) => {
        view = v;
        for (const m of allMats) { m.wireframe = v === 'wire'; m.transparent = v === 'bones'; m.opacity = v === 'bones' ? 0.35 : 1; m.needsUpdate = true; }
        bones.visible = v === 'bones';
      });
      spinCtl = segmented<'on' | 'off'>(host, 'Drehteller', [{ value: 'on', label: 'Dreht' }, { value: 'off', label: 'Steht' }], spin ? 'on' : 'off', (v) => { spin = v === 'on'; });
      if (rigNow) {
        // Knochenhierarchie aus der Geometriedatei; der gewählte Knochen wird in der Knochenansicht hervorgehoben
        const g = group(host, 'Knochen');
        const sel = el('select', 'select');
        sel.setAttribute('aria-label', 'Knochen auswählen');
        const depth = (b: { parent: unknown | null }): number => { let d = 0, p = b.parent as { parent: unknown | null } | null; while (p) { d++; p = p.parent as { parent: unknown | null } | null; } return d; };
        const none = el('option', '', 'Kein Knochen gewählt'); none.value = ''; sel.append(none);
        rigNow.bones.forEach((b, i) => { const o = el('option', '', `${'\u00a0\u00a0'.repeat(depth(b))}${b.name}`); o.value = String(i); sel.append(o); });
        const info = el('p', 'tiny', 'Wähle einen Knochen: Seine Würfel leuchten in der Akzentfarbe, in der Ansicht «Knochen» auch sein Gelenk.');
        sel.addEventListener('change', () => {
          selectedBone = sel.value === '' ? -1 : Number(sel.value);
          highlightBone();
          const b = selectedBone >= 0 ? rigNow.bones[selectedBone] : null;
          info.textContent = b
            ? `${b.name}: Elternknochen ${b.parent ? b.parent.name : 'keiner (Wurzel)'}, ${rigNow.cubesOf(b.name)} Würfel, ${rigNow.bones.filter((x) => x.parent === b).length} Kindknochen.`
            : 'Wähle einen Knochen: Seine Würfel leuchten in der Akzentfarbe, in der Ansicht «Knochen» auch sein Gelenk.';
        });
        g.append(sel, info);
      }
      slider(host, 'Tempo', 0.2, 2, 0.05, speed, (v) => { speed = v; }, (v) => `${v.toFixed(2)}×`);
      note(host, real
        ? `Modell aus einem UMR-Arbeitsstand: ${real.bones.length} Knochen, ${real.cubeCount} Würfel, ${real.clips.length} Animationen aus der GeckoLib-Datei (gezählt beim Laden). Gerendert mit einem eigenen Bedrock-Loader für Three.js, grösser als im Spiel; kann vom aktuellen Mod-Stand abweichen.`
        : 'Das UMR-Modell lädt noch oder ist nicht verfügbar; zu sehen ist ein Würfel-Nachbau.');
      if (real) note(host, real.unsupported.length
        ? `Der Loader stellt nicht alles dar. Übersprungen: ${real.unsupported.join(', ')}.`
        : 'Loader: Knochen mit Pivots, Würfel mit UV je Fläche, Rotations- und Positionsschlüssel, lineare Interpolation. Diese Dateien enthalten nichts, was er überspringen müsste. Molang-Ausdrücke würde er melden und nie ausführen.');
    }
  };
  /** Schaltfläche und Zeitleiste an den Zustand des Modells angleichen */
  function syncTimeline(moveSlider = true) {
    if (!real) return;
    const clip = real.current ? real.info(real.current) : null;
    if (playBtn) { playBtn.textContent = real.paused ? 'Abspielen' : 'Pause'; playBtn.setAttribute('aria-pressed', String(!real.paused)); }
    if (timeline && clip) {
      timeline.max = String(clip.length);
      if (moveSlider) timeline.value = String(real.time);
      if (timelineOut) timelineOut.textContent = `${real.time.toFixed(2)} von ${clip.length.toFixed(2)} s${clip.loop ? ' · Schleife' : ''}`;
    }
  }
  /** Würfel, die direkt zu einem Knochen gehören (ohne die Würfel seiner Kindknochen) */
  function cubesOfBone(index: number): THREE.Mesh[] {
    if (!real) return [];
    const boneGroups = new Set<THREE.Object3D>(real.bones.map((b) => b.group));
    const out: THREE.Mesh[] = [];
    const walk = (o: THREE.Object3D) => {
      for (const c of o.children) {
        if (boneGroups.has(c)) continue;
        if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh);
        else walk(c);
      }
    };
    walk(real.bones[index].group);
    return out;
  }
  function highlightBone() {
    jointMeshes.forEach((m, i) => {
      const on = i === selectedBone;
      m.scale.setScalar(on ? 2.4 : 1);
      const mat = m.material as THREE.MeshBasicMaterial;
      if (on) mat.color.set(0xffb347).multiplyScalar(2.2); else mat.color.copy(jointMat.color);
    });
    // Auch die Würfel des Knochens färben: So sieht man in jeder Ansicht, welche Teile des Modells er bewegt
    if (!real) return;
    for (const m of tinted) m.material = real.material;
    tinted = selectedBone >= 0 ? cubesOfBone(selectedBone) : [];
    if (tinted.length) {
      if (!tintMat) {
        tintMat = real.material.clone();
        tintMat.emissive.set(0xff9f57);
        tintMat.emissiveIntensity = 0.55;
        allMats.push(tintMat);
      }
      // Ansichtszustand (Drahtgitter, halbtransparent) vom Hauptmaterial übernehmen
      tintMat.wireframe = real.material.wireframe; tintMat.transparent = real.material.transparent; tintMat.opacity = real.material.opacity;
      for (const m of tinted) m.material = tintMat;
    }
  }
  function syncBones() {
        turntable.updateMatrixWorld(true);
        joints.forEach((j, i) => {
          j.getWorldPosition(tmp);
          turntable.worldToLocal(tmp);
          jointMeshes[i].position.copy(tmp);
        });
        const arr = lineGeo.attributes.position.array as Float32Array;
        pairs.forEach(([a, b], i) => {
          a.getWorldPosition(tmp); turntable.worldToLocal(tmp); arr.set([tmp.x, tmp.y, tmp.z], i * 6);
          b.getWorldPosition(tmp); turntable.worldToLocal(tmp); arr.set([tmp.x, tmp.y, tmp.z], i * 6 + 3);
        });
        lineGeo.attributes.position.needsUpdate = true;
  }
  return exhibit;
}
