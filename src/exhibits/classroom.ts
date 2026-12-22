import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { hitPlaneY, light, mesh, box } from './kit';
import { button, note, readouts, row, slider } from '../ui/controls';
import { model } from '../world/models';

const MAX_AP = 4;

/** Eigener Shader: Feldstärke mehrerer Sender als Höhenlinien auf dem Boden */
function fieldMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAP: { value: Array.from({ length: MAX_AP }, () => new THREE.Vector3(0, 0, 0)) },
      uCount: { value: 1 },
      uPower: { value: 1 },
      uTime: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() {
        vPos = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uAP[${MAX_AP}];
      uniform int uCount;
      uniform float uPower;
      uniform float uTime;
      varying vec2 vPos;
      void main() {
        // Plane liegt gedreht: lokale (x, y) = Raum (x, -z)
        vec2 p = vec2(vPos.x, -vPos.y - 5.6);
        float f = 0.0;
        for (int i = 0; i < ${MAX_AP}; i++) {
          if (i >= uCount) break;
          vec2 d = p - uAP[i].xz;
          float r2 = dot(d, d);
          f += uPower / (1.0 + r2 * 0.18);
        }
        float lvl = log2(max(f, 1e-3)) * 4.0;
        float contour = 1.0 - smoothstep(0.0, 0.08, abs(fract(lvl - uTime * 0.3) - 0.5) * 2.0 - 0.9);
        float good = smoothstep(0.35, 0.6, f);
        vec3 weak = vec3(0.55, 0.35, 0.15);
        vec3 strong = vec3(0.55, 0.85, 1.0);
        // Die Fläche liegt additiv auf hellem Holz: Die Füllung bleibt schwach, sonst überstrahlt die Raummitte zu Weiss.
        // Die Höhenlinien tragen die Aussage.
        vec3 col = mix(weak, strong, good) * (0.02 + 0.09 * clamp(f, 0.0, 1.5)) + contour * mix(weak, strong, good) * 0.55;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
}

export function createClassroom(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();
  const field = fieldMaterial();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 10), field);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.012, -5.6);
  root.add(floor);

  // Pulte und Laptops
  const desks: THREE.Vector3[] = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) desks.push(new THREE.Vector3(-3.2 + c * 3.2, 0, -2.8 - r * 1.9));
  const tops = new THREE.InstancedMesh(box(1.6, 0.05, 0.7), mats.concreteDark, desks.length);
  const legs = new THREE.InstancedMesh(box(0.04, 0.72, 0.6), mats.metal, desks.length * 2);
  const screens = new THREE.InstancedMesh(box(0.42, 0.28, 0.01), new THREE.MeshBasicMaterial({ color: 0xffffff }), desks.length);
  const bases = new THREE.InstancedMesh(box(0.42, 0.015, 0.3), mats.metal, desks.length);
  tops.castShadow = legs.castShadow = true;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.25);
  desks.forEach((d, i) => {
    m.makeTranslation(d.x, 0.75, d.z); tops.setMatrixAt(i, m);
    m.makeTranslation(d.x - 0.74, 0.37, d.z); legs.setMatrixAt(i * 2, m);
    m.makeTranslation(d.x + 0.74, 0.37, d.z); legs.setMatrixAt(i * 2 + 1, m);
    m.makeTranslation(d.x, 0.785, d.z + 0.05); bases.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(d.x, 0.93, d.z - 0.12), q, new THREE.Vector3(1, 1, 1)); screens.setMatrixAt(i, m);
  });
  // Modelle: Pult, Stuhl und Laptop; die Bildschirme behalten ihre Farbe nach Empfang und liegen im Deckel
  const SCHOOL: [string, number, number][] = [['klasse/pult', 0, 0], ['klasse/stuhl', 0, 0.42], ['klasse/laptop', 0.751, 0.06]];
  const school = SCHOOL.map(([name, y, dz], k) => model(name, mats, {}, desks.map((d, i) => {
    // Stühle stehen nicht wie abgemessen, sondern leicht verschoben und verdreht
    const loose = k === 1 ? Math.sin(i * 12.9) : 0;
    return new THREE.Matrix4().makeRotationY(loose * 0.22).setPosition(d.x + loose * 0.06, y, d.z + dz + Math.cos(i * 7.7) * loose * 0.05);
  })));
  if (school.every((g) => g)) {
    root.add(...school as THREE.Group[], screens);
    const lid = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(-14));
    const fit = new THREE.Vector3(0.335 / 0.42, 0.21 / 0.28, 0.2);
    desks.forEach((d, i) => screens.setMatrixAt(i, m.compose(new THREE.Vector3(d.x, 0.751 + 0.1275, d.z + 0.06 - 0.146), lid, fit)));
  } else root.add(tops, legs, screens, bases);

  // Access Points auf Ständern
  const aps: { pos: THREE.Vector3; group: THREE.Group }[] = [];
  const apMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.92, 1).multiplyScalar(2.5) });
  const makeAP = (x: number, z: number) => {
    const g = new THREE.Group();
    const pole = mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.2, 8), mats.blackMetal);
    pole.position.y = 1.1;
    const foot = mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 32), mats.metal);
    foot.position.y = 0.015;
    const head = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 32), mats.metal);
    head.position.y = 2.22;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.006, 6, 48), apMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 2.2;
    const stand = model('klasse/ap', mats);
    if (stand) { g.add(stand, ring); ring.scale.setScalar(1.19); ring.position.y = 2.185; } else g.add(pole, foot, head, ring);
    g.position.set(x, 0, z);
    root.add(g);
    aps.push({ pos: g.position, group: g });
  };
  makeAP(0, -5.5);
  let selected = 0;
  let power = 1;
  let dragging = false;
  let out: (k: string, v: string) => void = () => {};
  const c = new THREE.Color();

  const strength = (p: THREE.Vector3) => {
    let f = 0;
    for (const a of aps) { const dx = p.x - a.pos.x, dz = p.z - a.pos.z; f += power / (1 + (dx * dx + dz * dz) * 0.18); }
    return f;
  };

  return {
    project,
    root,
    accent: '#a8dcff',
    focus: new THREE.Vector3(0, 0.6, -5.6),
    view: new THREE.Vector3(0, 6.2, -2.2),
    light: light([0, 6.9, -4.5], [0, 0, -5.6], 0xeaf4ff, 52, 0.7),
    update(_dt, t) {
      field.uniforms.uTime.value = t;
      field.uniforms.uCount.value = aps.length;
      field.uniforms.uPower.value = power;
      aps.forEach((a, i) => (field.uniforms.uAP.value[i] as THREE.Vector3).copy(a.pos));
      let ok = 0, worst = Infinity;
      desks.forEach((d, i) => {
        const s = strength(d);
        if (s >= 0.45) ok++;
        worst = Math.min(worst, s);
        const k = THREE.MathUtils.clamp((s - 0.2) / 0.6, 0, 1);
        c.setRGB(0.25 + 0.6 * k, 0.25 + 0.75 * k, 0.3 + 0.9 * k).multiplyScalar(0.35 + 0.85 * k);
        screens.setColorAt(i, c);
      });
      if (screens.instanceColor) screens.instanceColor.needsUpdate = true;
      out('cover', `${ok} / ${desks.length} Plätze`);
      out('worst', worst.toFixed(2));
      out('aps', String(aps.length));
    },
    buildControls(host) {
      const r = row(host);
      button(r, 'Sender hinzufügen', () => {
        if (aps.length >= MAX_AP) { env.toast(`Höchstens ${MAX_AP} Sender`); return; }
        makeAP(-4 + aps.length * 2.6, -8.5);
        selected = aps.length - 1;
      }, 'primary');
      button(r, 'Entfernen', () => {
        if (aps.length <= 1) return;
        const a = aps.pop()!;
        root.remove(a.group);
        selected = Math.min(selected, aps.length - 1);
      });
      slider(host, 'Sendeleistung', 0.3, 2, 0.05, power, (v) => { power = v; }, (v) => `${Math.round(v * 100)} %`);
      out = readouts(host, [
        { key: 'cover', label: 'Gute Verbindung' },
        { key: 'worst', label: 'Schwächster Platz' },
        { key: 'aps', label: 'Sender' }
      ]);
      note(host, 'Auf den Boden klicken und ziehen, um den nächstgelegenen Sender zu verschieben. Das Feld ist ein einfaches Abstandsmodell und keine echte Funkplanung.');
    },
    pointer(ray, type) {
      if (type === 'up') { const was = dragging; dragging = false; return was; }
      const p = hitPlaneY(ray, root, 0);
      if (!p || p.x < -5.8 || p.x > 5.8 || p.z > -0.8 || p.z < -10.4) return false;
      if (type === 'down') {
        let best = 0, bd = Infinity;
        aps.forEach((a, i) => { const d = a.pos.distanceTo(p); if (d < bd) { bd = d; best = i; } });
        selected = best;
        dragging = true;
      }
      if (dragging) { aps[selected].pos.set(p.x, 0, p.z); return true; }
      return false;
    }
  };
}
