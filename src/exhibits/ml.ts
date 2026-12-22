import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { hitPlaneY, light, mesh, box } from './kit';
import { button, note, readouts, row, segmented } from '../ui/controls';
import { model } from '../world/models';

// Logistische Regression mit optional quadratischen Merkmalen, trainiert per Gradientenabstieg.
// Merkmale: [x, y, x², y², xy, 1]

const TW = 4.2, TD = 2.4, TABLE_Y = 0.96;
const CENTER = new THREE.Vector3(0, 0, -5.8);
const MAX_POINTS = 240;

function boundaryMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: new Float32Array(6) }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uW[6];
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float z = uW[0]*p.x + uW[1]*p.y + uW[2]*p.x*p.x + uW[3]*p.y*p.y + uW[4]*p.x*p.y + uW[5];
        float prob = 1.0 / (1.0 + exp(-z));
        vec3 a = vec3(0.30, 0.55, 1.0);
        vec3 b = vec3(1.0, 0.62, 0.25);
        vec3 col = mix(a, b, prob) * (0.10 + 0.25 * abs(prob - 0.5) * 2.0);
        float line = 1.0 - smoothstep(0.0, fwidth(z) * 1.8, abs(z));
        col += vec3(1.0) * line * 0.9;
        vec2 g = abs(fract(vUv * vec2(21.0, 12.0)) - 0.5);
        col += vec3(0.03) * step(0.47, max(g.x, g.y));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

export function createML(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();

  // Tisch: Glasplatte auf Stahlrahmen, darunter die Entscheidungsfläche
  const frame = mesh(box(TW + 0.12, 0.06, TD + 0.12), mats.blackMetal);
  frame.position.set(CENTER.x, TABLE_Y - 0.04, CENTER.z);
  root.add(frame);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(box(0.06, TABLE_Y - 0.07, 0.06), mats.metal);
    leg.position.set(CENTER.x + sx * (TW / 2 - 0.05), (TABLE_Y - 0.07) / 2, CENTER.z + sz * (TD / 2 - 0.05));
    root.add(leg);
  }
  const bmat = boundaryMaterial();
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(TW, TD), bmat);
  surface.rotation.x = -Math.PI / 2;
  surface.position.set(CENTER.x, TABLE_Y, CENTER.z);
  root.add(surface);
  const glassTop = mesh(box(TW, 0.02, TD), mats.glass, false);
  glassTop.position.set(CENTER.x, TABLE_Y + 0.012, CENTER.z);
  root.add(glassTop);

  // Hocker rund um den Tisch
  const stools = model('klasse/hocker', mats, {}, [[-1.25, 1.62, 0.2], [0.35, 1.7, 0.9], [2.72, 0.35, 0.4], [-2.7, -0.4, 1.1]].map(([x, z, ry]) => new THREE.Matrix4().makeRotationY(ry).setPosition(CENTER.x + x, 0, CENTER.z + z)));
  if (stools) root.add(stools);

  // Datenpunkte als Messing-/Stahl-Pucks
  const puckGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.03, 20);
  const pucks = new THREE.InstancedMesh(puckGeo, new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.3 }), MAX_POINTS);
  pucks.count = 0;
  pucks.castShadow = true;
  root.add(pucks);
  const colA = new THREE.Color(0.35, 0.6, 1.0), colB = new THREE.Color(1.0, 0.62, 0.25);

  const pts: { x: number; y: number; c: 0 | 1 }[] = [];
  const w = new Float32Array(6);
  let quadratic = true, training = true, cls: 0 | 1 = 0, epoch = 0, loss = 0, acc = 0;
  let out: (k: string, v: string) => void = () => {};
  let trainBtn: HTMLButtonElement | null = null;
  const m4 = new THREE.Matrix4();

  const feats = (x: number, y: number) => quadratic ? [x, y, x * x, y * y, x * y, 1] : [x, y, 0, 0, 0, 1];

  const syncPucks = () => {
    pucks.count = pts.length;
    pts.forEach((p, i) => {
      m4.makeTranslation(CENTER.x + p.x * TW / 2, TABLE_Y + 0.04, CENTER.z - p.y * TD / 2);
      pucks.setMatrixAt(i, m4);
      pucks.setColorAt(i, p.c ? colB : colA);
    });
    pucks.instanceMatrix.needsUpdate = true;
    if (pucks.instanceColor) pucks.instanceColor.needsUpdate = true;
  };

  const add = (x: number, y: number, c: 0 | 1) => { if (pts.length < MAX_POINTS) pts.push({ x, y, c }); };

  const sample = (kind: 'ring' | 'split') => {
    pts.length = 0; w.fill(0); epoch = 0;
    for (let i = 0; i < 110; i++) {
      const x = Math.random() * 2 - 1, y = Math.random() * 2 - 1;
      if (kind === 'ring') add(x, y, Math.hypot(x * 1.1, y) < 0.55 + (Math.random() - 0.5) * 0.15 ? 1 : 0);
      else add(x, y, y > x * 0.6 - 0.1 + (Math.random() - 0.5) * 0.25 ? 1 : 0);
    }
    syncPucks();
  };
  sample('ring');

  const trainStep = () => {
    if (pts.length < 2) return;
    const g = new Float64Array(6);
    let L = 0, correct = 0;
    for (const p of pts) {
      const f = feats(p.x, p.y);
      let z = 0;
      for (let k = 0; k < 6; k++) z += w[k] * f[k];
      const pr = 1 / (1 + Math.exp(-z));
      const e = pr - p.c;
      for (let k = 0; k < 6; k++) g[k] += e * f[k];
      L += -(p.c ? Math.log(pr + 1e-9) : Math.log(1 - pr + 1e-9));
      if ((pr > 0.5 ? 1 : 0) === p.c) correct++;
    }
    const lr = 1.2 / pts.length;
    for (let k = 0; k < 6; k++) w[k] -= lr * g[k] + 0.0005 * w[k];
    loss = L / pts.length;
    acc = correct / pts.length;
    epoch++;
  };

  return {
    project,
    root,
    accent: '#ffc08a',
    focus: new THREE.Vector3(0, 0.9, -5.8),
    view: new THREE.Vector3(0, 3.6, -2.0),
    light: light([0, 6.9, -4.7], [0, 0.9, -5.8], 0xfff4e8, 90, 0.52),
    update() {
      if (training) for (let i = 0; i < 4; i++) trainStep();
      bmat.uniforms.uW.value.set(w);
      out('epoch', String(epoch));
      out('loss', pts.length > 1 ? loss.toFixed(3) : '–');
      out('acc', pts.length > 1 ? `${Math.round(acc * 100)} %` : '–');
      out('n', String(pts.length));
    },
    buildControls(host) {
      segmented<'0' | '1'>(host, 'Neuer Punkt gehört zu', [{ value: '0', label: 'Klasse Blau' }, { value: '1', label: 'Klasse Orange' }], '0', (v) => { cls = v === '1' ? 1 : 0; });
      segmented<'q' | 'l'>(host, 'Merkmale', [{ value: 'q', label: 'Quadratisch' }, { value: 'l', label: 'Linear' }], 'q', (v) => { quadratic = v === 'q'; w.fill(0); epoch = 0; });
      const r = row(host);
      trainBtn = button(r, 'Pause', () => { training = !training; if (trainBtn) trainBtn.textContent = training ? 'Pause' : 'Trainieren'; }, 'primary');
      button(r, 'Ring', () => sample('ring'));
      button(r, 'Linie', () => sample('split'));
      button(r, 'Leeren', () => { pts.length = 0; w.fill(0); epoch = 0; syncPucks(); });
      out = readouts(host, [
        { key: 'n', label: 'Punkte' }, { key: 'epoch', label: 'Epoche' },
        { key: 'loss', label: 'Log-Loss' }, { key: 'acc', label: 'Trainingsgenauigkeit' }
      ]);
      note(host, 'Auf den Tisch klicken, um Punkte zu setzen. Die weisse Linie ist die gelernte Grenze bei p = 0.5. Gemessen wird auf den Trainingsdaten, ohne Testset.');
    },
    pointer(ray, type) {
      if (type !== 'down') return false;
      const p = hitPlaneY(ray, root, TABLE_Y);
      if (!p) return false;
      const x = (p.x - CENTER.x) / (TW / 2), y = -(p.z - CENTER.z) / (TD / 2);
      if (Math.abs(x) > 1 || Math.abs(y) > 1) return false;
      add(x, y, cls);
      syncPucks();
      return true;
    }
  };
}
