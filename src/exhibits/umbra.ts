import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { damp, emissive, light, mesh, box } from './kit';
import { note, segmented, slider } from '../ui/controls';
import { model } from '../world/models';

// Schattentheater: eine Lichtquelle folgt dem Zeiger und wirft Echtzeitschatten von Scherenschnitten.

// `model` ist die räumliche Figur (modelle/theater.pipe); ohne sie steht hier ein flacher Umriss aus `pts`.
const FIGURES: { name: string; model: string; w: number; pts: [number, number][]; x: number; z: number; s: number }[] = [
  { name: 'Baum', model: 'theater/baum', w: 1.1, x: -2.6, z: -7.4, s: 1.0, pts: [[0, 0], [0.08, 0], [0.08, 0.9], [0.45, 1.2], [0.4, 1.35], [0.1, 1.15], [0.35, 1.6], [0.25, 1.7], [0.06, 1.4], [0.06, 2.1], [-0.04, 2.1], [-0.04, 1.5], [-0.3, 1.8], [-0.38, 1.7], [-0.06, 1.3], [-0.06, 1.0], [-0.42, 1.25], [-0.46, 1.12], [0, 0.85]] },
  { name: 'Figur', model: 'theater/figur', w: 1, x: 0.2, z: -6.6, s: 1.0, pts: [[-0.18, 0], [-0.08, 0], [-0.04, 0.6], [0.04, 0.6], [0.08, 0], [0.18, 0], [0.12, 0.75], [0.14, 1.15], [0.42, 1.55], [0.36, 1.6], [0.1, 1.3], [0.08, 1.4], [0.14, 1.48], [0.12, 1.66], [0, 1.72], [-0.12, 1.66], [-0.14, 1.48], [-0.08, 1.4], [-0.12, 1.25], [-0.3, 0.95], [-0.24, 0.92], [-0.12, 1.1], [-0.12, 0.75]] },
  { name: 'Bogen', model: 'theater/bogen', w: 2, x: 2.8, z: -7.8, s: 1.2, pts: [[-0.6, 0], [-0.45, 0], [-0.45, 0.9], [-0.3, 1.15], [0, 1.25], [0.3, 1.15], [0.45, 0.9], [0.45, 0], [0.6, 0], [0.6, 1.0], [0.4, 1.32], [0, 1.45], [-0.4, 1.32], [-0.6, 1.0]] }
];

/** Flamme als Tropfen: unten bläulich und dunkel, in der Mitte hell, zur Spitze orange */
function flameGeometry(): THREE.BufferGeometry {
  const profile = [[0, 0], [0.007, 0.004], [0.0125, 0.016], [0.0135, 0.026], [0.011, 0.042], [0.0065, 0.06], [0.0025, 0.076], [0, 0.086]];
  const g = new THREE.LatheGeometry(new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(20), 16);
  const stops: [number, THREE.Color][] = [[0, new THREE.Color(0.12, 0.2, 0.65)], [0.16, new THREE.Color(0.9, 0.36, 0.1)], [0.42, new THREE.Color(1.75, 0.95, 0.3)], [0.7, new THREE.Color(1.6, 0.62, 0.12)], [1, new THREE.Color(0.95, 0.22, 0.03)]];
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 0.086, k = Math.max(1, stops.findIndex(([s]) => y <= s + 1e-6));
    c.lerpColors(stops[k - 1][1], stops[k][1], THREE.MathUtils.clamp((y - stops[k - 1][0]) / (stops[k][0] - stops[k - 1][0]), 0, 1)).toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Ruhiges Flackern aus drei langsamen Schwingungen (alle unter 1,5 Hz, kein Blitzen); Werte etwa -1 bis 1 */
const waver = (t: number, seed: number) => 0.5 * Math.sin(t * 2.1 + seed) + 0.3 * Math.sin(t * 5.3 + seed * 2.7) + 0.2 * Math.sin(t * 8.9 + seed * 5.1);

/** Höhe der Drehteller, auf denen die Figuren stehen */
const STAND = 0.62;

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
    let m: THREE.Object3D | null = model(f.model, mats, { paper: figureMat });
    if (m) m.scale.setScalar(0.88);
    else {
      const shape = new THREE.Shape(f.pts.map(([x, y]) => new THREE.Vector2(x * f.s, y * f.s)));
      m = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false }), figureMat);
    }
    m.position.set(f.x, STAND + 0.02, f.z);
    root.add(m);
    const plate = mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.035, 48), mats.blackMetal);
    plate.position.set(f.x, STAND, f.z);
    plate.scale.x = f.w;
    const rod = mesh(new THREE.CylinderGeometry(0.02, 0.02, STAND, 12), mats.metal);
    rod.position.set(f.x, STAND / 2, f.z);
    const foot = mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.03, 40), mats.blackMetal);
    foot.position.set(f.x, 0.015, f.z);
    root.add(plate, rod, foot);
    return { mesh: m };
  });

  // Lichtquelle
  // Der Spot des festen Lichtsatzes: Er hängt in der Szene und rechnet in Weltkoordinaten.
  // Ob er Schatten wirft, bestimmt allein die Qualitätsstufe (kein Umschalten beim Betreten).
  const spot = env.stage.spot;
  env.stage.claim(spot, root);
  spot.color.set(0xffd9a8);
  // Anfangs rechts unten: So verdeckt der Scheinwerfer beim Betreten keine Figur
  const spotLocal = new THREE.Vector3(1.5, 1.05, -3.0);
  const aimLocal = new THREE.Vector3(0, 1.8, -10.4);
  const aimWorld = new THREE.Vector3(), sway = new THREE.Vector3();
  const lamp = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.26, 24), mats.blackMetal, false);
  body.rotation.x = Math.PI / 2;
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.085, 24), emissive(0xffd9a8, 6));
  lens.position.z = -0.131;
  lens.rotation.y = Math.PI;
  const housing = model('theater/scheinwerfer', mats);
  if (housing) {
    housing.rotation.y = Math.PI;
    // Das Licht sitzt mitten im Gehäuse: Es darf sich nicht selbst abschatten
    housing.traverse((o) => { o.castShadow = false; });
    lens.scale.setScalar(1.2);
    lens.position.z = -0.12;
    lamp.add(housing, lens);
  } else lamp.add(body, lens);
  root.add(lamp);

  // Kerze: ersetzt den Scheinwerfer, sobald im Bedienfeld «Kerze» gewählt ist. Die Flamme sitzt genau an der Lichtquelle.
  const wax = new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.55, emissive: 0xff8a3a, emissiveIntensity: 0.1 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb98f4e, roughness: 0.32, metalness: 0.9 });
  const wickMat = new THREE.MeshStandardMaterial({ color: 0x17120e, roughness: 1 });
  const flameGeo = flameGeometry(), flameMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const candle = new THREE.Group();
  const flame = new THREE.Mesh(flameGeo, flameMat);
  flame.scale.setScalar(1.7);
  flame.position.y = -0.05;
  const waxBody = mesh(new THREE.LatheGeometry([[0, -0.42], [0.044, -0.42], [0.043, -0.2], [0.042, -0.085], [0.038, -0.076], [0.03, -0.08], [0, -0.088]].map(([x, y]) => new THREE.Vector2(x, y)), 32), wax, false);
  const wick = mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.05, 8), wickMat, false);
  wick.position.y = -0.062;
  // Kerzenhalter aus Messing mit Tropfteller und Griff
  const holder = mesh(new THREE.LatheGeometry([[0, -0.46], [0.12, -0.46], [0.15, -0.435], [0.155, -0.425], [0.145, -0.428], [0.11, -0.448], [0.055, -0.448], [0.052, -0.38], [0.058, -0.372], [0.046, -0.372], [0.046, -0.42], [0, -0.42]].map(([x, y]) => new THREE.Vector2(x, y)), 48), brass, false);
  const grip = mesh(new THREE.TorusGeometry(0.036, 0.007, 10, 28), brass, false);
  grip.position.set(0.185, -0.425, 0);
  candle.add(waxBody, wick, holder, grip, flame);
  // Herabgelaufenes Wachs
  for (const [a, h] of [[0.4, 0.09], [1.5, 0.05], [2.7, 0.12], [4.4, 0.07]]) {
    const drip = mesh(new THREE.CapsuleGeometry(0.0065, h, 4, 8), wax, false);
    drip.position.set(Math.cos(a) * 0.0415, -0.09 - h / 2, Math.sin(a) * 0.0415);
    candle.add(drip);
  }
  candle.visible = false;
  root.add(candle);

  // Rampenlichter: vor jeder Messingmuschel an der Leinwand brennt ein Teelicht (vorher standen die Muscheln leer)
  const RAMP = 11;
  const stubs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.034, 0.036, 0.07, 20), wax, RAMP);
  const flames = new THREE.InstancedMesh(flameGeo, flameMat, RAMP);
  const place = new THREE.Object3D();
  const rampAt = (i: number) => place.position.set(-5 + i, 0.036, -9.49);
  for (let i = 0; i < RAMP; i++) { rampAt(i); place.updateMatrix(); stubs.setMatrixAt(i, place.matrix); }
  flames.frustumCulled = false;
  root.add(stubs, flames);
  const rampFlames = (t: number) => {
    for (let i = 0; i < RAMP; i++) {
      const w = waver(t, i * 1.9);
      rampAt(i).y += 0.036;
      place.rotation.set(0, 0, w * 0.07);
      place.scale.set(1, 1 + w * 0.09, 1);
      place.updateMatrix();
      flames.setMatrixAt(i, place.matrix);
    }
    flames.instanceMatrix.needsUpdate = true;
  };
  rampFlames(0);
  const LAMP_COLOR = new THREE.Color(0xffd9a8), CANDLE_COLOR = new THREE.Color(0xffa557);

  const target = spotLocal.clone();
  let flicker = false, power = 1, active = false;
  let lightLevel = 0;

  return {
    project,
    root,
    dark: true,
    accent: '#ffd9a8',
    tap: 'Der Zeiger führt die Lampe',
    focus: new THREE.Vector3(0, 2.0, -7.5),
    view: new THREE.Vector3(0, 1.9, -0.8),
    light: light([0, 6.9, -4], [0, 0, -6], 0xffffff, 8, 0.6),
    update(dt, t) {
      lightLevel = damp(lightLevel, active ? 1 : 0.35, 2, dt);
      spotLocal.lerp(target, 1 - Math.exp(-10 * dt));
      root.localToWorld(aimWorld.copy(aimLocal));
      const reduced = env.reducedMotion();
      // Kerze: Helligkeit schwankt langsam um höchstens 15 %, die Flamme wandert um 2 cm und mit ihr der Schatten.
      // Bei «Bewegung reduzieren» steht sie still.
      const w = flicker && !reduced ? waver(t, 0) : 0, side = flicker && !reduced ? waver(t * 0.8, 4) : 0;
      root.localToWorld(spot.position.copy(spotLocal).add(sway.set(side * 0.02, w * 0.012, 0)));
      spot.target.position.copy(aimWorld);
      // Schattenkarte dieses Spots neu anfordern; ob in diesem Bild gerechnet wird, entscheidet die Engine
      spot.shadow.needsUpdate = true;
      lamp.position.copy(spotLocal);
      lamp.lookAt(aimWorld);
      lamp.rotateY(Math.PI);
      candle.position.copy(spotLocal);
      flame.rotation.z = -side * 0.16;
      flame.scale.set(1.7 - w * 0.08, 1.7 + w * 0.22, 1.7 - w * 0.08);
      if (!reduced) rampFlames(t);
      spot.intensity = 58 * power * (flicker ? 0.85 + 0.15 * w : 1) * lightLevel;
      figures.forEach((f, i) => { f.mesh.rotation.y = Math.sin(t * 0.3 + i) * 0.25; });
    },
    buildControls(host) {
      slider(host, 'Helligkeit', 0.2, 1.6, 0.05, power, (v) => { power = v; }, (v) => `${Math.round(v * 100)} %`);
      slider(host, 'Weichheit', 0, 1, 0.05, 0.35, (v) => { spot.penumbra = v; }, (v) => v.toFixed(2));
      segmented<'on' | 'off'>(host, 'Lichtquelle', [{ value: 'off', label: 'Scheinwerfer' }, { value: 'on', label: 'Kerze' }], flicker ? 'on' : 'off', (v) => {
        flicker = v === 'on';
        candle.visible = flicker;
        // So hoch, dass Flamme und Halter von der Ausgangskamera aus im Bild stehen
        if (flicker) target.set(1.15, 1.62, -3.0);
        lamp.visible = !flicker;
        spot.color.copy(flicker ? CANDLE_COLOR : LAMP_COLOR);
      });
      note(host, 'Bewege den Zeiger durch den Raum: Lampe oder Kerze folgt ihm, die Schatten werden jedes Bild neu berechnet. Das ist eine Demo für NEXUS, kein Spiel von Umbra.');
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
