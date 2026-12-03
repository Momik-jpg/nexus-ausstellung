import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { damp, emissive, light, mesh, box } from './kit';
import { note, segmented, slider } from '../ui/controls';

// Schattentheater: eine Lichtquelle folgt dem Zeiger und wirft Echtzeitschatten von Scherenschnitten.

const FIGURES: { name: string; pts: [number, number][]; x: number; z: number; s: number }[] = [
  { name: 'Baum', x: -2.6, z: -7.4, s: 1.0, pts: [[0, 0], [0.08, 0], [0.08, 0.9], [0.45, 1.2], [0.4, 1.35], [0.1, 1.15], [0.35, 1.6], [0.25, 1.7], [0.06, 1.4], [0.06, 2.1], [-0.04, 2.1], [-0.04, 1.5], [-0.3, 1.8], [-0.38, 1.7], [-0.06, 1.3], [-0.06, 1.0], [-0.42, 1.25], [-0.46, 1.12], [0, 0.85]] },
  { name: 'Figur', x: 0.2, z: -6.6, s: 1.0, pts: [[-0.18, 0], [-0.08, 0], [-0.04, 0.6], [0.04, 0.6], [0.08, 0], [0.18, 0], [0.12, 0.75], [0.14, 1.15], [0.42, 1.55], [0.36, 1.6], [0.1, 1.3], [0.08, 1.4], [0.14, 1.48], [0.12, 1.66], [0, 1.72], [-0.12, 1.66], [-0.14, 1.48], [-0.08, 1.4], [-0.12, 1.25], [-0.3, 0.95], [-0.24, 0.92], [-0.12, 1.1], [-0.12, 0.75]] },
  { name: 'Bogen', x: 2.8, z: -7.8, s: 1.2, pts: [[-0.6, 0], [-0.45, 0], [-0.45, 0.9], [-0.3, 1.15], [0, 1.25], [0.3, 1.15], [0.45, 0.9], [0.45, 0], [0.6, 0], [0.6, 1.0], [0.4, 1.32], [0, 1.45], [-0.4, 1.32], [-0.6, 1.0]] }
];

export function createUmbra(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();

  // Projektionswand aus hellem Kalkputz
  const plaster = new THREE.MeshStandardMaterial({ color: 0xa9a49b, roughness: 0.95 });
  const screen = mesh(box(11.8, 6.2, 0.1), plaster, false);
  screen.position.set(0, 3.1, -10.42);
  screen.receiveShadow = true;
  root.add(screen);

  // Scherenschnitte auf Stäben
  const figureMat = new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.8 });
  const figures = FIGURES.map((f) => {
    const shape = new THREE.Shape(f.pts.map(([x, y]) => new THREE.Vector2(x * f.s, y * f.s)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
    const m = mesh(geo, figureMat);
    m.position.set(f.x, 0.9, f.z);
    root.add(m);
    const rod = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.9, 6), mats.metal);
    rod.position.set(f.x, 0.45, f.z + 0.01);
    root.add(rod);
    const foot = mesh(box(0.3, 0.03, 0.3), mats.blackMetal);
    foot.position.set(f.x, 0.015, f.z);
    root.add(foot);
    return { mesh: m, rod, foot, name: f.name };
  });

  // Lichtquelle
  // Der Spot des festen Lichtsatzes: Er hängt in der Szene und rechnet in Weltkoordinaten.
  // Ob er Schatten wirft, bestimmt allein die Qualitätsstufe (kein Umschalten beim Betreten).
  const spot = env.stage.spot;
  env.stage.claim(spot, root);
  spot.color.set(0xffd9a8);
  const spotLocal = new THREE.Vector3(0, 1.6, -3.0);
  const aimLocal = new THREE.Vector3(0, 1.8, -10.4);
  const aimWorld = new THREE.Vector3();
  const lamp = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.26, 24), mats.blackMetal, false);
  body.rotation.x = Math.PI / 2;
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.085, 24), emissive(0xffd9a8, 6));
  lens.position.z = -0.131;
  lens.rotation.y = Math.PI;
  lamp.add(body, lens);
  root.add(lamp);

  const target = new THREE.Vector3(0, 1.6, -3.0);
  let flicker = false, power = 1, active = false;
  let lightLevel = 0;

  return {
    project,
    root,
    dark: true,
    accent: '#ffd9a8',
    focus: new THREE.Vector3(0, 2.0, -7.5),
    view: new THREE.Vector3(0, 1.9, -0.8),
    light: light([0, 6.9, -4], [0, 0, -6], 0xffffff, 8, 0.6),
    update(dt, t) {
      lightLevel = damp(lightLevel, active ? 1 : 0.35, 2, dt);
      spotLocal.lerp(target, 1 - Math.exp(-10 * dt));
      root.localToWorld(aimWorld.copy(aimLocal));
      root.localToWorld(spot.position.copy(spotLocal));
      spot.target.position.copy(aimWorld);
      // Schattenkarte dieses Spots neu anfordern; ob in diesem Bild gerechnet wird, entscheidet die Engine
      spot.shadow.needsUpdate = true;
      lamp.position.copy(spotLocal);
      lamp.lookAt(aimWorld);
      lamp.rotateY(Math.PI);
      // Kerze: langsames, schwaches Schwanken (höchstens ±6 %), kein schnelles Flimmern
      const fl = flicker ? 0.95 + 0.04 * Math.sin(t * 2.3) + 0.02 * Math.sin(t * 5.1 + 1.3) : 1;
      spot.intensity = 32 * power * fl * lightLevel;
      figures.forEach((f, i) => { f.mesh.rotation.y = Math.sin(t * 0.3 + i) * 0.25; });
    },
    buildControls(host) {
      slider(host, 'Helligkeit', 0.2, 1.6, 0.05, power, (v) => { power = v; }, (v) => `${Math.round(v * 100)} %`);
      slider(host, 'Weichheit', 0, 1, 0.05, 0.35, (v) => { spot.penumbra = v; }, (v) => v.toFixed(2));
      segmented<'on' | 'off'>(host, 'Flackern', [{ value: 'off', label: 'Ruhig' }, { value: 'on', label: 'Kerze' }], 'off', (v) => { flicker = v === 'on'; });
      note(host, 'Bewege den Zeiger durch den Raum: Die Lampe folgt ihm, die Schatten werden jedes Bild neu berechnet. Das ist eine Demo für NEXUS, kein Spiel von Umbra.');
    },
    onEnter() { active = true; },
    onLeave() { active = false; },
    pointer(ray, type) {
      if (type === 'up') return false;
      // Zeiger auf eine senkrechte Ebene vor den Figuren projizieren
      const n = new THREE.Vector3(0, 0, 1).transformDirection(root.matrixWorld);
      const p = root.localToWorld(new THREE.Vector3(0, 0, -3.0));
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, p);
      const hit = new THREE.Vector3();
      if (!ray.ray.intersectPlane(plane, hit)) return false;
      root.worldToLocal(hit);
      target.set(THREE.MathUtils.clamp(hit.x, -4.5, 4.5), THREE.MathUtils.clamp(hit.y, 0.4, 4.2), -3.0);
      return false; // Kamera darf trotzdem drehen
    }
  };
}
