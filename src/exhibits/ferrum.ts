import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, damp, emissive, light, mesh, plinth, box, touchSpots } from './kit';
import { button, note, readouts, segmented } from '../ui/controls';
import { place } from '../world/models';

/** Eigener Shader: «geschmolzene» Leiterbahnen auf dem Die, Fluss und Hitze hängen von uHeat ab. */
function traceMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uHeat: { value: 0.15 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHeat;
      varying vec2 vUv;
      float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec2 g = vUv * 18.0;
        vec2 id = floor(g);
        vec2 f = fract(g) - 0.5;
        float r = h21(id);
        // Truchet-Kacheln: Viertelkreise ergeben durchgehende Bahnen
        if (r > 0.5) f.x = -f.x;
        vec2 c1 = f - vec2(0.5, 0.5), c2 = f + vec2(0.5, 0.5);
        float d1 = abs(length(c1) - 0.5), d2 = abs(length(c2) - 0.5);
        float d = min(d1, d2);
        float a = d1 < d2 ? atan(c1.y, c1.x) : atan(c2.y, c2.x);
        float line = smoothstep(0.075, 0.02, d);
        float along = a * 2.0 + (id.x + id.y) * 1.7;
        float flow = pow(max(0.5 + 0.5 * sin(along * 3.0 - uTime * (2.0 + uHeat * 10.0)), 0.0), 6.0);
        float edge = smoothstep(0.0, 0.08, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
        vec3 cool = vec3(0.12, 0.05, 0.02);
        vec3 hot = mix(vec3(1.0, 0.36, 0.08), vec3(1.0, 0.86, 0.62), flow);
        float intensity = line * (0.25 + uHeat * 2.6 * flow + 0.35 * uHeat);
        vec3 col = cool * (1.0 - line) + hot * intensity * 2.2;
        col *= edge;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

export function createFerrum(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();
  const C = new THREE.Vector3(0, 0, -5.6);

  const base = plinth(mats, 3.4, 0.7, 3.4);
  base.position.copy(C);
  root.add(base);

  // Hauptplatine mit Prozessorkühler; ohne das Modell ein einfacher Block aus Lamellen
  const board = place(root, 'ferrum/board', mats, { accent: emissive(0xff7a2e, 1.6) }, C.x, 0.73, C.z);
  const cooler = board && place(root, 'ferrum/kuehler', mats, {}, C.x, 0.73, C.z);
  if (!cooler) {
  const fins = new THREE.InstancedMesh(box(2.6, 0.5, 0.025), mats.metal, 26);
  fins.castShadow = true; fins.receiveShadow = true;
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 26; i++) {
    m4.makeTranslation(C.x, 0.98, C.z - 1.25 + i * 0.1);
    fins.setMatrixAt(i, m4);
  }
  root.add(fins);
  const spreader = mesh(box(2.7, 0.12, 2.7), mats.blackMetal);
  spreader.position.set(C.x, 1.29, C.z);
  root.add(spreader);
  const dieFrame = mesh(box(1.9, 0.08, 1.9), mats.brass);
  dieFrame.position.set(C.x, 1.39, C.z);
  root.add(dieFrame);
  }
  const trace = traceMaterial();
  const die = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), trace);
  die.rotation.x = -Math.PI / 2;
  die.position.set(C.x, 1.435, C.z);
  root.add(die);
  // Glutlicht über dem Chip: das Punktlicht des festen Lichtsatzes (Weltkoordinaten)
  const heatLight = env.stage.point;
  env.stage.claim(heatLight, root);
  heatLight.color.set(0xff7a2e);
  heatLight.distance = 6;
  heatLight.decay = 2;

  // Thread-Bahnen: acht Glasschienen am Boden mit Lichtimpulsen
  const lanes: THREE.Mesh[] = [];
  const pulseMat = emissive(0xff9a5c, 4);
  const pulses: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const x = -4.9 + (i % 4) * 0.36 + (i >= 4 ? 8.7 : 0);
    const lane = mesh(box(0.12, 0.03, 8.6), mats.glass, false);
    lane.position.set(x, 0.015, -5.3);
    root.add(lane);
    lanes.push(lane);
    const p = new THREE.Mesh(box(0.08, 0.035, 0.5), pulseMat);
    p.position.set(x, 0.03, -1.2);
    root.add(p);
    pulses.push(p);
  }

  // Ergebnis-Säulen mit Beschriftung
  const barGeo = box(0.42, 1, 0.42);
  barGeo.translate(0, 0.5, 0);
  const barA = mesh(barGeo, mats.concreteDark);
  const barB = mesh(barGeo, new THREE.MeshPhysicalMaterial({ color: 0xff8a4c, metalness: 1, roughness: 0.25, emissive: 0x2a0d00 }));
  barA.position.set(3.6, 0, -8.2); barB.position.set(4.4, 0, -8.2);
  barA.scale.y = barB.scale.y = 0.001;
  root.add(barA, barB);
  const screen = canvasScreen(1024, 512);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: screen.tex, transparent: true }));
  label.position.set(4.0, 4.4, -9.95);
  root.add(label);

  const drawLabel = (aos: number | null, soa: number | null, info: string) => {
    const g = screen.ctx;
    g.clearRect(0, 0, 1024, 512);
    g.fillStyle = 'rgba(15,10,8,0.82)';
    g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#ff9a5c';
    g.font = '500 30px "IBM Plex Mono"';
    g.fillText('BROWSER-BENCHMARK · DIESES GERÄT', 40, 64);
    g.fillStyle = '#f1e9e4';
    g.font = '300 120px "IBM Plex Sans"';
    g.fillText(aos === null ? '—' : `${aos.toFixed(1)} ms`, 40, 210);
    g.fillText(soa === null ? '—' : `${soa.toFixed(1)} ms`, 40, 350);
    g.font = '500 28px "IBM Plex Mono"';
    g.fillStyle = '#b8a89e';
    g.fillText('Objekte pro Entity (AoS)', 520, 200);
    g.fillText('Typed Arrays (SoA)', 520, 340);
    g.fillText(info, 40, 450);
    screen.tex.needsUpdate = true;
  };
  drawLabel(null, null, 'Noch nicht gemessen');

  let heat = 0.15, heatTarget = 0.15;
  let targetA = 0.001, targetB = 0.001;
  let running = false;
  let entityCount = 200000;
  let setOut: (k: string, v: string) => void = () => {};
  let runBtn: HTMLButtonElement | null = null;
  let countSeg: { set(v: string): void } | null = null;
  /** Direktlink, der vor dem Aufbau des Panels kam: Anzahl der Entities, mit der gemessen werden soll */
  let pendingRun = 0;
  let worker: Worker | null = null;

  const run = () => {
    if (running) return;
    running = true;
    heatTarget = 1;
    if (runBtn) { runBtn.disabled = true; runBtn.textContent = 'Misst …'; }
    setOut('state', 'läuft im Web Worker');
    worker ??= new Worker(new URL('../workers/bench.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<{ aos: number; soa: number; n: number; steps: number }>) => {
      const { aos, soa, n, steps } = ev.data;
      running = false;
      heatTarget = 0.35;
      const max = Math.max(aos, soa);
      targetA = 0.3 + 3.2 * (aos / max);
      targetB = 0.3 + 3.2 * (soa / max);
      const factor = aos / soa;
      setOut('aos', `${aos.toFixed(1)} ms`);
      setOut('soa', `${soa.toFixed(1)} ms`);
      setOut('factor', `${factor.toFixed(2)}×`);
      setOut('state', `${n.toLocaleString('de-CH')} Entities × ${steps} Ticks`);
      drawLabel(aos, soa, `${n.toLocaleString('de-CH')} Entities · ${steps} Ticks · Faktor ${factor.toFixed(2)}`);
      if (runBtn) { runBtn.disabled = false; runBtn.textContent = 'Erneut messen'; }
    };
    worker.onerror = () => {
      running = false;
      heatTarget = 0.15;
      setOut('state', 'Worker konnte nicht starten');
      // Einen gescheiterten Worker nicht weiterverwenden: Der nächste Versuch legt einen neuen an
      worker?.terminate();
      worker = null;
      if (runBtn) { runBtn.disabled = false; runBtn.textContent = 'Messen'; }
    };
    worker.postMessage({ n: entityCount, steps: 60 });
  };

  const spots = touchSpots(root, [{ at: [C.x, 1.6, C.z], size: [2.7, 1.9, 2.7], act: run }]);

  return {
    project,
    root,
    accent: '#ff9a5c',
    tap: 'Klick auf den Kühler misst',
    hover: spots.hover,
    pointer: spots.pointer,
    // Flacher Blick: So bleibt die Wandziffer auch in sehr breiten Fenstern ganz im Bild
    focus: new THREE.Vector3(0, 1.9, -5.6),
    view: new THREE.Vector3(-2.2, 2.4, 0.8),
    light: light([0, 6.9, -4.0], [0, 1.2, -5.6], 0xffe2c8, 200, 0.45),
    update(dt, t) {
      heat = damp(heat, heatTarget, 2.5, dt);
      trace.uniforms.uTime.value = t;
      trace.uniforms.uHeat.value = heat;
      heatLight.position.set(C.x, 2.0, C.z);
      root.localToWorld(heatLight.position);
      heatLight.intensity = heat * 6;
      barA.scale.y = damp(barA.scale.y, targetA, 3, dt);
      barB.scale.y = damp(barB.scale.y, targetB, 3, dt);
      const speed = 0.8 + heat * 9;
      pulses.forEach((p, i) => {
        p.position.z = -1.2 - ((t * speed * (0.6 + (i % 3) * 0.2) + i * 1.3) % 8.2);
        (p.material as THREE.MeshBasicMaterial).color.setRGB(1, 0.6, 0.36).multiplyScalar(1 + heat * 3);
      });
    },
    buildControls(host) {
      countSeg = segmented<string>(host, 'Entities', [
        { value: '50000', label: '50k' }, { value: '200000', label: '200k' }, { value: '500000', label: '500k' }
      ], String(entityCount), (v) => { entityCount = Number(v); });
      runBtn = button(host, 'Messen', run, 'primary');
      setOut = readouts(host, [
        { key: 'aos', label: 'Objekte (AoS)' },
        { key: 'soa', label: 'Arrays (SoA)' },
        { key: 'factor', label: 'AoS ÷ SoA' },
        { key: 'state', label: 'Status', value: 'bereit' }
      ]);
      if (pendingRun) { entityCount = pendingRun; pendingRun = 0; countSeg.set(String(entityCount)); run(); }
      note(host, 'Gemessen wird dieselbe Physik mit zwei Speicherlayouts. Ein Wert über 1 heisst: Die Arrays sind schneller. Je nach Browser-Engine kann es auch umgekehrt ausfallen, und genau solche Messungen sind der Kern von Performance-Arbeit. Es sind keine Ferrum-Ergebnisse.');
    },
    showPoint(key) {
      const n = key === 'run50k' ? 50000 : key === 'run500k' ? 500000 : 0;
      if (!n) return;
      // Erst messen, wenn die Anzeige steht: Sonst liefe das Ergebnis ins Leere
      if (runBtn?.isConnected) { entityCount = n; countSeg?.set(String(n)); run(); } else pendingRun = n;
    },
    onLeave() {
      heatTarget = running ? 1 : 0.15;
      // Ruhenden Worker beim Verlassen beenden; eine laufende Messung darf zu Ende rechnen (wenige Sekunden)
      if (!running && worker) { worker.terminate(); worker = null; }
    }
  };
}
