import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, light, mesh, box, touchSpots } from './kit';
import { el, group, note, readouts } from '../ui/controls';
import { model, place } from '../world/models';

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
  const fibre = new THREE.MeshStandardMaterial({ color: 0x6fb6ff, emissive: 0x1d5fb0, emissiveIntensity: 0.8, roughness: 0.4 });
  const m = new THREE.Matrix4();
  const off = new THREE.Color(0.06, 0.06, 0.07);
  const rackX = [-2.2, 0, 2.2];
  // Offene Gestelle mit Lochschienen, Lüftern und Kabelsträngen; die Einschübe sind Platten- und Rechnereinschübe
  const racks = model('server/rack', mats, { accent: fibre }, rackX.map((x) => new THREE.Matrix4().makeTranslation(x, 0.04, -7.2)));
  const isDisk = (u: number, r: number) => (u * 5 + r * 3) % 7 < 4;
  if (racks) {
    root.add(racks);
    const at: THREE.Matrix4[][] = [[], []];
    rackX.forEach((x, r) => { for (let u = 0; u < UNITS; u++) at[isDisk(u, r) ? 0 : 1].push(new THREE.Matrix4().makeTranslation(x, 0.25 + u * 0.135, -6.68)); });
    ['server/platten', 'server/rechner'].forEach((name, i) => { const g = model(name, mats, { accent: fibre }, at[i]); if (g) root.add(g); });
    units.visible = false;
  }
  rackX.forEach((x, r) => {
    if (!racks) {
    const cab = mesh(box(0.72, 2.2, 1.1), mats.blackMetal);
    cab.position.set(x, 1.14, -7.2);
    root.add(cab);
    const door = mesh(box(0.66, 2.1, 0.02), mats.glass, false);
    door.position.set(x, 1.14, -6.63);
    root.add(door);
    const handle = mesh(box(0.02, 0.4, 0.03), mats.metal);
    handle.position.set(x + 0.28, 1.2, -6.6);
    root.add(handle);
    }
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
  if (place(root, 'server/trasse', mats, { accent: fibre }, 0, 3.0, -7.2)) {
    root.add(model('server/abgang', mats, { accent: fibre }, rackX.map((x) => new THREE.Matrix4().makeTranslation(x, 3.0, -7.2)))!);
  } else {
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
  }
  // Arbeitsplatz: Der Bildschirm zeigt dieselbe Belegung wie die Racks
  const status = canvasScreen(512, 234);
  const desk = place(root, 'server/platz', mats, {}, 3.7, 0.04, -4.2, -0.35);
  if (desk) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.4), new THREE.MeshBasicMaterial({ map: status.tex, toneMapped: false }));
    face.position.set(0, 1.12, -0.151);
    desk.add(face);
  } else {
  const console_ = mesh(box(1.6, 0.05, 0.6), mats.concreteDark);
  console_.position.set(3.8, 0.95, -4.2);
  root.add(console_);
  const leg = mesh(box(0.06, 0.92, 0.5), mats.metal);
  leg.position.set(3.8, 0.46, -4.2);
  root.add(leg);
  }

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
  const drawStatus = () => {
    const g = status.ctx;
    g.fillStyle = '#0c1118'; g.fillRect(0, 0, 512, 234);
    g.font = '500 17px "IBM Plex Mono"';
    for (let r = 0; r < RACKS; r++) {
      const x = 24 + r * 160;
      g.fillStyle = '#9fc4ff'; g.fillText(`RACK ${r + 1}`, x, 32);
      for (let u = 0; u < UNITS; u++) {
        const s = slots[r * UNITS + u];
        g.fillStyle = s ? `#${s.color.getHexString()}` : '#1c2530';
        g.fillRect(x, 212 - u * 12.4, 140, 9);
      }
    }
    status.tex.needsUpdate = true;
  };
  allocate();
  drawStatus();

  let out: (k: string, v: string) => void = () => {};
  let acc = 0, clock = 0;
  const c = new THREE.Color();

  const boxes = new Map<Service, HTMLInputElement>();
  const setService = (s: Service, on: boolean) => {
    s.on = on;
    const b = boxes.get(s);
    if (b) b.checked = on;
    allocate();
    drawStatus();
  };
  // Am Gestell: Ein belegter Einschub schaltet seinen Dienst aus, ein leerer den nächsten ausgeschalteten ein
  const spots = touchSpots(root, rackX.map((x, r) => ({
    at: [x, 1.2, -7.1] as [number, number, number], size: [0.8, 2.3, 1.2] as [number, number, number],
    act: (p: THREE.Vector3) => {
      const u = THREE.MathUtils.clamp(Math.round((p.y - 0.25) / 0.135), 0, UNITS - 1);
      const s = slots[r * UNITS + u] ?? services.find((o) => !o.on);
      if (!s) { env.toast('Alle Dienste laufen schon'); return; }
      setService(s, !s.on);
      env.toast(`${s.name}: ${s.on ? 'eingeschaltet' : 'ausgeschaltet'}`);
    }
  })));

  return {
    project,
    root,
    accent: '#9fc4ff',
    tap: 'Klick auf einen Einschub schaltet den Dienst',
    hover: spots.hover,
    pointer: spots.pointer,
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
        box.addEventListener('change', () => setService(s, box.checked));
        boxes.set(s, box);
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
