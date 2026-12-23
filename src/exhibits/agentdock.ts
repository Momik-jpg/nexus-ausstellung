import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, damp, light, mesh, plinth, box, touchSpots } from './kit';
import { model } from '../world/models';
import { button, list, note, readouts, row, segmented } from '../ui/controls';
import { allowed, DH, drawDock, DW, newGrant, TALK, type Msg } from './dock';

const MAX_PULSES = 6;
const WHITE = new THREE.Color(1, 1, 1);
/** Leitfarben der fünf Agenten, gleich wie AGENTEN in modelle/raeume/feinschliff.mjs */
const AGENT_TON = ['#e08a4a', '#4fae8a', '#d9b34a', '#c9669a', '#5b9bd6'].map((c) => new THREE.Color(c));
/** Massstab der Roboter: rund 1,7 m hoch */
const BOT = 1.35;

function cableMaterial(ton: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPulses: { value: new Float32Array(MAX_PULSES).fill(-1) },
      uDir: { value: new Float32Array(MAX_PULSES).fill(1) },
      uTime: { value: 0 },
      uTon: { value: ton }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uPulses[${MAX_PULSES}];
      uniform float uDir[${MAX_PULSES}];
      uniform float uTime;
      uniform vec3 uTon;
      varying vec2 vUv;
      void main() {
        float base = 0.05 + 0.03 * sin(vUv.x * 60.0 - uTime * 2.0);
        vec3 col = vec3(0.05) + uTon * (0.12 + base);
        for (int i = 0; i < ${MAX_PULSES}; i++) {
          float p = uPulses[i];
          if (p < 0.0) continue;
          float d = vUv.x - p;
          float tailSide = d * uDir[i];
          float glow = exp(-abs(d) * 90.0) + (tailSide < 0.0 ? exp(tailSide * 18.0) * 0.35 : 0.0);
          vec3 c = uDir[i] > 0.0 ? mix(uTon, vec3(1.0), 0.35) : vec3(0.75, 1.0, 0.88);
          col += c * glow * 3.0;
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

interface Task { id: number; agent: number; phase: 'out' | 'work' | 'back'; t: number; dur: number; }

export function createAgentDock(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();
  const core = new THREE.Vector3(0, 0, -3.8);

  // Koordinator: Säule aus schwarzem Metall mit Messingband
  const coreLight = new THREE.MeshBasicMaterial();
  const hub = model('agenten/nabe', mats, { glow: coreLight });
  const simple = new THREE.Group();
  if (hub) { hub.position.copy(core); root.add(hub); } else root.add(simple);
  const coreBase = plinth(mats, 1.4, 0.2, 1.4);
  coreBase.position.copy(core);
  simple.add(coreBase);
  const column = mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.9, 48), mats.blackMetal);
  column.position.set(core.x, 1.15, core.z);
  simple.add(column);
  const band = mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.08, 48), mats.brass);
  band.position.set(core.x, 1.85, core.z);
  simple.add(band);
  const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.5, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0x9c8cff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }));
  coreGlow.position.set(core.x, 0.6, core.z);
  simple.add(coreGlow);

  // Agenten: kleine Roboter auf Ladestationen im Bogen. Augen, Brustlicht und Standring zeigen die Last.
  // Ohne die Modelle stehen an ihrer Stelle Glasfinnen mit einer Lichtsäule.
  const N = 5;
  const standAt = Array.from({ length: N }, () => new THREE.Matrix4());
  const botGlow = new THREE.MeshBasicMaterial({ color: 0xffffff }), dockGlow = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const bots = model('agenten/bot', mats, { glow: botGlow, accent: new THREE.MeshStandardMaterial({ roughness: 0.35 }) }, standAt);
  const docks = model('agenten/dock', mats, { accent: dockGlow }, standAt);
  const agents = Array.from({ length: N }, (_, i) => {
    const a = (-0.95 + (i / (N - 1)) * 1.9);
    const pos = new THREE.Vector3(Math.sin(a) * 4.4, 0, core.z - Math.cos(a) * 4.2 + 0.4);
    const g = new THREE.Group();
    g.position.copy(pos);
    g.lookAt(core.x, 0, core.z);
    const foot = mesh(box(1.1, 0.12, 0.5), mats.concreteDark);
    foot.position.y = 0.06;
    const fin = mesh(box(0.9, 3.4, 0.12), mats.frostedGlass, false);
    // Metallkanten machen die Glasfinne auch ohne Transmission lesbar
    for (const sx of [-1, 1]) {
      const edge = mesh(box(0.03, 3.4, 0.14), mats.metal);
      edge.position.set(sx * 0.465, 1.82, 0);
      g.add(edge);
    }
    fin.position.y = 1.82;
    const barMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.66, 1.0) });
    const bar = new THREE.Mesh(box(0.05, 1, 0.05), barMat);
    bar.geometry.translate(0, 0.5, 0);
    bar.position.y = 0.2;
    bar.scale.y = 0.02;
    const cap = mesh(box(0.92, 0.04, 0.14), mats.metal);
    cap.position.y = 3.53;
    g.add(foot, fin, bar, cap);
    if (!bots) root.add(g);
    // Kabel vom Koordinator zum Agenten
    const start = new THREE.Vector3(core.x, 0.03, core.z);
    const end = new THREE.Vector3(pos.x, 0.03, pos.z);
    const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0, 0.6 * Math.sign(-pos.x || 1)));
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const cm = cableMaterial(AGENT_TON[i]);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.025, 6, false), cm);
    root.add(cable);
    return { group: g, bar, barMat, cable: cm, base: g.matrix, load: 0, shown: 0, name: `Agent ${String.fromCharCode(65 + i)}` };
  });

  const pose = new THREE.Matrix4(), lift = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(BOT, BOT, BOT);
  const upAxis = new THREE.Vector3(0, 1, 0), tint = new THREE.Color();
  const each = (g: THREE.Group, fn: (m: THREE.InstancedMesh) => void) => g.children.forEach((o) => fn(o as THREE.InstancedMesh));
  agents.forEach((a) => a.group.updateMatrix());
  if (bots && docks) {
    root.add(bots, docks);
    agents.forEach((a, i) => each(docks, (m) => m.setMatrixAt(i, pose.copy(a.base).scale(size))));
  }
  /** Beschäftigte Roboter wippen und schauen leicht hin und her; wer nichts zu tun hat, steht still */
  const moveBots = (t: number) => {
    if (!bots || !docks) return;
    agents.forEach((a, i) => {
      lift.set(0, 0.05 * BOT + a.shown * 0.03 * (1 + Math.sin(t * 2.6 + i * 1.9)), 0);
      turn.setFromAxisAngle(upAxis, a.shown * 0.22 * Math.sin(t * 0.9 + i * 2.3));
      pose.compose(lift, turn, size).premultiply(a.base);
      each(bots, (m) => { m.setMatrixAt(i, pose); m.instanceMatrix.needsUpdate = true; });
      // Augen hell mit einem Hauch der Leitfarbe, der Standring ganz in der Leitfarbe
      for (const [g, slot] of [[bots, 'glow'], [docks, 'accent']] as const) {
        tint.copy(AGENT_TON[i]);
        if (g === bots) tint.lerp(WHITE, 0.7);
        tint.multiplyScalar(0.8 + a.shown * 2.4);
        const m = g.getObjectByName(slot) as THREE.InstancedMesh;
        m.setColorAt(i, tint);
        m.instanceColor!.needsUpdate = true;
      }
    });
  };
  moveBots(0);
  // Brustring in der Leitfarbe; sie bleibt fest
  const chest = bots?.getObjectByName('accent') as THREE.InstancedMesh | undefined;
  if (chest) AGENT_TON.forEach((c, i) => chest.setColorAt(i, c));

  // ---------- Wandbildschirm mit der Oberfläche der App ----------
  const sw = 5.2, sh = sw * DH / DW;
  const screen = canvasScreen(DW, DH);
  // Ändert sich nur bei neuen Nachrichten und trägt kleine Schrift: hier lohnen sich Mipmaps
  screen.tex.generateMipmaps = true;
  screen.tex.minFilter = THREE.LinearMipmapLinearFilter;
  screen.tex.anisotropy = 8;
  const frame = mesh(box(sw + 0.14, sh + 0.14, 0.14), mats.blackMetal);
  frame.position.set(2.75, 4.9, -10.9);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: screen.tex, color: new THREE.Color(1.1, 1.1, 1.1) }));
  face.position.set(2.75, 4.9, -10.825);
  root.add(frame, face);
  const msgs: Msg[] = [];
  let grant = newGrant(Date.now());
  const clock = () => new Date().toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
  const say = (m: Omit<Msg, 'at'>) => { msgs.push({ ...m, at: clock() }); if (msgs.length > 5) msgs.shift(); draw(); };
  const draw = () => { drawDock(screen.ctx, { msgs, waiting: queue.length, grant, now: Date.now() }); screen.tex.needsUpdate = true; };

  // ---------- Scheduler (echte Logik, simulierte Arbeit) ----------
  const queue: number[] = [];
  const tasks: Task[] = [];
  let nextId = 1, done = 0, rr = 0;
  let strategy: 'least' | 'rr' = 'least';
  const CAP = 2;
  let out: (k: string, v: string) => void = () => {};
  let log: HTMLOListElement | null = null;

  const addLog = (text: string) => {
    if (!log) return;
    const li = document.createElement('li');
    li.textContent = text;
    log.prepend(li);
    while (log.children.length > 6) log.lastElementChild?.remove();
  };

  const pick = (): number => {
    const free = agents.map((a, i) => ({ i, load: a.load })).filter((a) => a.load < CAP);
    if (!free.length) return -1;
    if (strategy === 'rr') {
      for (let k = 0; k < N; k++) {
        const i = (rr + k) % N;
        if (agents[i].load < CAP) { rr = (i + 1) % N; return i; }
      }
      return -1;
    }
    free.sort((a, b) => a.load - b.load || a.i - b.i);
    return free[0].i;
  };

  const dispatch = () => {
    // Ohne gültige Freigabe antwortet kein Agent: Die Fragen bleiben liegen
    while (queue.length && allowed(grant, Date.now(), tasks.length) > 0) {
      const i = pick();
      if (i < 0) break;
      const id = queue.shift()!;
      agents[i].load++;
      tasks.push({ id, agent: i, phase: 'out', t: 0, dur: 2 + Math.random() * 4 });
      addLog(`#${id} → ${agents[i].name}`);
    }
  };

  const enqueue = (n: number) => {
    for (let k = 0; k < n; k++) queue.push(nextId++);
    say({ who: 'Du', mine: true, text: n === 1 ? TALK[(nextId - 2) % TALK.length][0] : `${n} Fragen an die Agenten` });
    dispatch();
    if (!allowed(grant, Date.now())) env.toast('Keine gültige Freigabe: Die Fragen warten');
    draw();
  };
  const renew = () => { grant = newGrant(Date.now()); addLog('Freigabe erteilt'); dispatch(); draw(); };
  const revoke = () => { grant.revoked = true; addLog('Freigabe widerrufen'); draw(); };
  draw();

  let pulseTime = 0;

  const spots = touchSpots(root, [{ at: [core.x, 1.3, core.z], size: [1.2, 2.6, 1.2], act: () => enqueue(1) }]);

  return {
    project,
    root,
    accent: '#c9c2ff',
    tap: 'Klick auf die Säule stellt den Agenten eine Frage',
    hover: spots.hover,
    pointer: spots.pointer,
    focus: new THREE.Vector3(0.7, 2.5, -6.8),
    view: new THREE.Vector3(1.9, 2.3, 0.2),
    light: light([0, 6.9, -3], [0, 0.5, -5.5], 0xe6e2ff, 180, 0.62),
    update(dt, t) {
      pulseTime = t;
      // Aufgaben fortschreiben
      for (let k = tasks.length - 1; k >= 0; k--) {
        const task = tasks[k];
        task.t += dt;
        if (task.phase === 'out' && task.t > 0.9) { task.phase = 'work'; task.t = 0; }
        else if (task.phase === 'work' && task.t > task.dur) { task.phase = 'back'; task.t = 0; }
        else if (task.phase === 'back' && task.t > 0.9) {
          tasks.splice(k, 1);
          agents[task.agent].load--;
          done++;
          grant.used++;
          addLog(`#${task.id} beantwortet von ${agents[task.agent].name}`);
          say({ who: agents[task.agent].name, mine: false, text: TALK[(task.id - 1) % TALK.length][1], tone: `#${AGENT_TON[task.agent].getHexString()}` });
          dispatch();
          draw();
        }
      }
      agents.forEach((a, i) => {
        const pulses = a.cable.uniforms.uPulses.value as Float32Array;
        const dirs = a.cable.uniforms.uDir.value as Float32Array;
        pulses.fill(-1);
        let slot = 0;
        for (const task of tasks) {
          if (task.agent !== i || slot >= MAX_PULSES) continue;
          if (task.phase === 'out') { pulses[slot] = task.t / 0.9; dirs[slot] = 1; slot++; }
          if (task.phase === 'back') { pulses[slot] = 1 - task.t / 0.9; dirs[slot] = -1; slot++; }
        }
        a.cable.uniforms.uTime.value = pulseTime;
        a.shown = damp(a.shown, a.load / CAP, 4, dt);
        a.bar.scale.y = 0.15 + a.shown * 2.9;
        a.barMat.color.setRGB(0.7, 0.66, 1).multiplyScalar(0.6 + a.shown * 3);
      });
      moveBots(t);
      const busy = tasks.length;
      const cg = coreGlow.material as THREE.MeshBasicMaterial;
      cg.opacity = damp(cg.opacity, Math.min(0.6, queue.length * 0.08 + busy * 0.04), 3, dt);
      coreLight.color.setRGB(0.61, 0.55, 1).multiplyScalar(0.9 + cg.opacity * 4);
      out('queue', String(queue.length));
      out('active', String(busy));
      out('done', String(done));
      out('grant', allowed(grant, Date.now()) ? `${grant.used} / ${grant.max}` : 'pausiert');
    },
    buildControls(host) {
      const r = row(host);
      button(r, 'Frage stellen', () => enqueue(1), 'primary');
      button(r, '+8 Fragen', () => enqueue(8));
      const f = row(host);
      button(f, 'Freigabe erteilen', renew);
      button(f, 'Widerrufen', revoke);
      segmented<'least' | 'rr'>(host, 'Verteilung', [
        { value: 'least', label: 'Geringste Last' }, { value: 'rr', label: 'Reihum' }
      ], strategy, (v) => { strategy = v; });
      out = readouts(host, [
        { key: 'grant', label: 'Freigabe' },
        { key: 'queue', label: 'Wartet', value: '0' },
        { key: 'active', label: 'In Arbeit', value: '0' },
        { key: 'done', label: 'Beantwortet', value: '0' }
      ]);
      log = list(host, 'ctl-log');
      note(host, 'Wie in der App antworten Agenten nur mit einer Freigabe: 12 Antworten in 30 Minuten, ohne Werkzeugrechte und jederzeit widerrufbar. Jeder Agent nimmt höchstens zwei Fragen gleichzeitig. Verteilung und Freigabe rechnen echt, Antworten und Arbeitsdauer sind erfunden.');
    }
  };
}
