import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { light, mesh, box } from './kit';
import { el, group, note, readouts } from '../ui/controls';

interface Service { id: string; name: string; units: number; color: THREE.Color; on: boolean; }

const RACKS = 3, UNITS = 14;

export function createServer(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();

  // Doppelboden aus gelochten Metallplatten
  {
    const tileGeo = box(0.97, 0.04, 0.97);
    const cells: [number, number][] = [];
    for (let x = -5; x <= 5; x++) for (let z = -10; z <= -1; z++) cells.push([x, z]);
    // Ruhiger Doppelboden: matte Platten, nur vereinzelte Lüftungsplatten etwas heller
    const vent = (x: number, z: number) => ((x * 7 + z * 3) % 11 + 11) % 11 === 0;
    const plateMat = new THREE.MeshStandardMaterial({ color: 0x26282c, metalness: 0.55, roughness: 0.58 });
    const ventMat = new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.7, roughness: 0.45 });
    const vents = cells.filter(([x, z]) => vent(x, z));
    const plates = cells.filter(([x, z]) => !vent(x, z));
    for (const [list, mat] of [[vents, ventMat], [plates, plateMat]] as const) {
      const inst = new THREE.InstancedMesh(tileGeo, mat, list.length);
      const tm = new THREE.Matrix4();
      list.forEach(([x, z], i) => { tm.makeTranslation(x, 0.02, z + 0.1); inst.setMatrixAt(i, tm); });
      inst.receiveShadow = true;
      root.add(inst);
    }
  }

  // Racks
  const unitGeo = box(0.5, 0.11, 0.05);
  const units = new THREE.InstancedMesh(unitGeo, mats.metal, RACKS * UNITS);
  const ledGeo = box(0.03, 0.018, 0.01);
  const leds = new THREE.InstancedMesh(ledGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), RACKS * UNITS * 2);
  const m = new THREE.Matrix4();
  const off = new THREE.Color(0.06, 0.06, 0.07);
  const rackX = [-2.2, 0, 2.2];
  rackX.forEach((x, r) => {
    const cab = mesh(box(0.72, 2.2, 1.1), mats.blackMetal);
    cab.position.set(x, 1.14, -7.2);
    root.add(cab);
    const door = mesh(box(0.66, 2.1, 0.02), mats.glass, false);
    door.position.set(x, 1.14, -6.63);
    root.add(door);
    const handle = mesh(box(0.02, 0.4, 0.03), mats.metal);
    handle.position.set(x + 0.28, 1.2, -6.6);
    root.add(handle);
    for (let u = 0; u < UNITS; u++) {
      const y = 0.25 + u * 0.135;
      m.makeTranslation(x, y, -6.68);
      units.setMatrixAt(r * UNITS + u, m);
      for (let k = 0; k < 2; k++) {
        m.makeTranslation(x - 0.2 + k * 0.05, y, -6.65);
        leds.setMatrixAt((r * UNITS + u) * 2 + k, m);
        leds.setColorAt((r * UNITS + u) * 2 + k, off);
      }
    }
  });
  units.castShadow = true;
  root.add(units, leds);

  // Kabeltrasse über den Racks
  for (const s of [-1, 1]) {
    const rail = mesh(box(6.4, 0.04, 0.04), mats.metal);
    rail.position.set(0, 3.0, -7.2 + s * 0.25);
    root.add(rail);
  }
  for (let i = 0; i < 17; i++) {
    const rung = mesh(box(0.03, 0.03, 0.5), mats.metal);
    rung.position.set(-3.2 + i * 0.4, 3.0, -7.2);
    root.add(rung);
  }
  for (const x of rackX) {
    const drop = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 8), mats.blackMetal);
    drop.position.set(x, 2.62, -7.2);
    root.add(drop);
  }
  // Konsole
  const console_ = mesh(box(1.6, 0.05, 0.6), mats.concreteDark);
  console_.position.set(3.8, 0.95, -4.2);
  root.add(console_);
  const leg = mesh(box(0.06, 0.92, 0.5), mats.metal);
  leg.position.set(3.8, 0.46, -4.2);
  root.add(leg);

  const services: Service[] = [
    { id: 'asa', name: 'Gameserver (ASA)', units: 4, color: new THREE.Color(0.55, 1, 0.75), on: true },
    { id: 'ai', name: 'Lokale KI-Modelle', units: 4, color: new THREE.Color(0.78, 0.72, 1), on: false },
    { id: 'db', name: 'Datenbanken', units: 2, color: new THREE.Color(1, 0.8, 0.45), on: true },
    { id: 'ct', name: 'Container', units: 3, color: new THREE.Color(0.5, 0.78, 1), on: true },
    { id: 'net', name: 'Netzwerkdienste', units: 1, color: new THREE.Color(1, 0.55, 0.55), on: true },
    { id: 'bak', name: 'Backups', units: 2, color: new THREE.Color(0.85, 0.85, 0.85), on: false }
  ];
  /** Belegung: Index = Einschub, Wert = Dienst oder null. First-Fit über alle Racks. */
  let slots: (Service | null)[] = [];
  let unplaced: string[] = [];
  const allocate = () => {
    slots = new Array(RACKS * UNITS).fill(null);
    unplaced = [];
    for (const s of services) {
      if (!s.on) continue;
      let placed = false;
      for (let r = 0; r < RACKS && !placed; r++) {
        for (let u = 0; u + s.units <= UNITS && !placed; u++) {
          let free = true;
          for (let k = 0; k < s.units; k++) if (slots[r * UNITS + u + k]) free = false;
          if (free) { for (let k = 0; k < s.units; k++) slots[r * UNITS + u + k] = s; placed = true; }
        }
      }
      if (!placed) unplaced.push(s.name);
    }
  };
  allocate();

  let out: (k: string, v: string) => void = () => {};
  let acc = 0, clock = 0;
  const c = new THREE.Color();

  return {
    project,
    root,
    accent: '#9fc4ff',
    // Weiter hinten und waagrechter: So bleibt die Wandziffer ganz im Bild
    focus: new THREE.Vector3(0, 1.9, -7),
    view: new THREE.Vector3(1.6, 2.0, 0.4),
    light: light([0, 6.9, -4.8], [0, 0, -7], 0xdde8ff, 160, 0.55),
    update(dt) {
      acc += dt;
      clock += dt;
      if (acc < 0.1) return;
      acc = 0;
      for (let i = 0; i < RACKS * UNITS; i++) {
        const s = slots[i];
        for (let k = 0; k < 2; k++) {
          if (!s) { leds.setColorAt(i * 2 + k, off); continue; }
          // Zweite LED zeigt Aktivität: ruhiges, versetztes Pulsieren statt zufälligem Blitzen
          const blink = k === 0 ? 1 : 0.75 + 0.45 * Math.sin(clock * (1.1 + (i % 5) * 0.23) + i * 1.7);
          c.copy(s.color).multiplyScalar(2.2 * blink);
          leds.setColorAt(i * 2 + k, c);
        }
      }
      if (leds.instanceColor) leds.instanceColor.needsUpdate = true;
      const used = slots.filter(Boolean).length;
      out('used', `${used} / ${RACKS * UNITS}`);
      out('services', String(services.filter((s) => s.on).length));
      out('unplaced', unplaced.length ? unplaced.join(', ') : 'keine');
    },
    buildControls(host) {
      const g = group(host, 'Geplante Dienste');
      const wrap = el('div', 'checks');
      for (const s of services) {
        const lab = el('label', 'check');
        const box = el('input');
        box.type = 'checkbox';
        box.checked = s.on;
        box.addEventListener('change', () => { s.on = box.checked; allocate(); });
        const sw = el('span', 'swatch');
        sw.style.background = `#${s.color.getHexString()}`;
        lab.append(box, sw, el('span', '', `${s.name} · ${s.units} Einschübe`));
        wrap.append(lab);
      }
      g.append(wrap);
      out = readouts(host, [
        { key: 'used', label: 'Belegt' },
        { key: 'services', label: 'Aktive Dienste' },
        { key: 'unplaced', label: 'Passt nicht' }
      ]);
      note(host, 'Ein Planungsbrett: Die Dienste werden per First-Fit auf drei Racks verteilt. Die Einschub-Grössen sind Annahmen der Demo, keine Hardwaredaten.');
    }
  };
}
