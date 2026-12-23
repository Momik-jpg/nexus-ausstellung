import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, damp, light, mesh, box, touchSpots } from './kit';
import { button, el, group, note, readouts, row } from '../ui/controls';
import { model, place } from '../world/models';
import { apply, BASE, check, OLD, STEPS, tokens } from './ini';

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
    { id: 'asa', name: 'ARK-Server (ASA)', units: 4, color: new THREE.Color(0.55, 1, 0.75), on: true },
    { id: 'mc', name: 'Minecraft mit Modpack', units: 3, color: new THREE.Color(0.95, 0.9, 0.4), on: true },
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

  // ---------- Wandbildschirm: Konfiguration des ARK-Servers in kleinen, geprüften Schritten ----------
  const W = 1600, H = 900, sw = 4.4, sh = sw * H / W;
  const wall = canvasScreen(W, H);
  wall.tex.generateMipmaps = true;
  wall.tex.minFilter = THREE.LinearMipmapLinearFilter;
  wall.tex.anisotropy = 8;
  const frame = mesh(box(sw + 0.14, sh + 0.14, 0.12), mats.blackMetal);
  frame.position.set(1.95, 5.75, -10.6);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: wall.tex, color: new THREE.Color(1.1, 1.1, 1.1) }));
  face.position.set(1.95, 5.75, -10.535);
  root.add(frame, face);
  for (const x of [0.4, 3.5]) { const arm = mesh(box(0.12, 0.5, 0.36), mats.metal, false); arm.position.set(x, 5.75, -10.82); root.add(arm); }

  const PHASES = ['Sichern', 'Ändern', 'Prüfen', 'Neustart'];
  /** Laufender Vorgang: Schritt und Zeit in Sekunden, null = Ruhe */
  let config = [...BASE], fresh = new Set<string>(), doneSteps = 0, run: { t: number; shown: number } | null = null, refused: string[] | null = null, power = 1;
  let backups: string[][] = [], stepBtn: HTMLButtonElement | null = null;
  const drawWall = () => {
    const g = wall.ctx, mono = '"IBM Plex Mono"', sans = '"IBM Plex Sans"';
    const text = (s: string, x: number, y: number, size: number, color: string, weight = 400, font = sans) => { g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.fillText(s, x, y); };
    g.fillStyle = '#1a232e'; g.fillRect(0, 0, W, H);
    text('ARK-Server: GameUserSettings.ini', 48, 72, 42, '#eaf1f8', 600);
    text(`${tokens(config).filter((x) => x && !x.startsWith('[')).length} Schlüssel · ${backups.length} ${backups.length === 1 ? 'Sicherung' : 'Sicherungen'}`, 1130, 70, 28, '#8fa3b5');
    // Links die Datei mit den neuen Zeilen, rechts die Schritte
    g.fillStyle = '#26323f'; g.fillRect(48, 104, 860, 748);
    const ids = tokens(config), first = Math.max(0, config.length - 19);
    config.slice(first).forEach((l, i) => {
      const id = ids[first + i], y = 142 + i * 38, neu = id !== null && fresh.has(id);
      if (neu) { g.fillStyle = '#225243'; g.fillRect(48, y - 28, 860, 38); text('+', 62, y, 27, '#7fe0b4', 500, mono); }
      text(l, 92, y, 27, l.startsWith('[') ? '#9fc4ff' : neu ? '#d6f5e6' : '#aebccb', l.startsWith('[') ? 500 : 400, mono);
    });
    STEPS.forEach((s, i) => {
      const y = 104 + i * 74, on = i === doneSteps - 1 || (run !== null && i === doneSteps);
      g.fillStyle = on ? '#38506a' : '#26323f'; g.fillRect(940, y, 612, 64);
      text(i < doneSteps ? '✓' : String(i + 1), 964, y + 43, 30, i < doneSteps ? '#7fe0b4' : '#8fa3b5', 600);
      text(s.name, 1012, y + 43, 30, i < doneSteps || on ? '#eaf1f8' : '#8fa3b5', on ? 600 : 400);
    });
    PHASES.forEach((p, i) => {
      const x = 940 + i * 155, ok = run ? i < run.shown : doneSteps > 0 && !refused;
      g.fillStyle = ok ? '#7fe0b4' : '#445568'; g.fillRect(x, 506, 147, 10);
      text(p, x, 552, 27, ok ? '#d6f5e6' : '#8fa3b5', 600);
    });
    if (refused) {
      g.fillStyle = '#5c2f2c'; g.fillRect(940, 590, 612, 262);
      text('Alte Datei abgelehnt', 966, 640, 34, '#ffb4a8', 600);
      text(`${refused.length} Zeilen würden verschwinden, etwa:`, 966, 684, 27, '#f0d2cc');
      refused.slice(0, 4).forEach((k, i) => text(`− ${k.replace(/^.*\./, '')}`, 966, 726 + i * 36, 25, '#f0d2cc', 400, mono));
    } else {
      g.fillStyle = '#26323f'; g.fillRect(940, 590, 612, 262);
      ['Nur die neue Serverdatei gilt.', 'Eine Änderung nach der anderen,', 'jede mit Sicherung, Prüfung', 'und eigenem Startversuch.'].forEach((s, i) => text(s, 966, 644 + i * 52, 32, '#c9d6e3', i ? 400 : 600));
    }
    wall.tex.needsUpdate = true;
  };
  const nextStep = () => {
    if (run) return;
    refused = null;
    fresh = new Set();
    if (doneSteps === STEPS.length) { doneSteps = 0; config = [...BASE]; backups = []; if (stepBtn) stepBtn.textContent = 'Nächste Änderung'; drawWall(); return; }
    run = { t: 0, shown: 0 };
    drawWall();
  };
  const tryOld = () => {
    if (run) return;
    const c = check(config, OLD);
    refused = c.missing;
    fresh = new Set();
    drawWall();
    env.toast(`Abgelehnt: ${c.missing.length} Zeilen würden fehlen`);
  };
  /** Ein Schritt läuft durch die vier Phasen; geändert und geprüft wird wirklich */
  const advance = (dt: number) => {
    if (!run) return;
    run.t += dt;
    const shown = Math.min(PHASES.length, Math.floor(run.t / 0.9));
    if (shown === run.shown) return;
    run.shown = shown;
    if (shown === 1) backups.push([...config]);
    if (shown === 2) { const had = new Set(tokens(config)); config = apply(config, STEPS[doneSteps]); fresh = new Set([...tokens(config).filter((x): x is string => x !== null && !had.has(x)), ...Object.keys(STEPS[doneSteps].set ?? {})]); }
    if (shown === 3 && !check(backups[backups.length - 1], config).ok) { config = backups.pop()!; run = null; env.toast('Prüfung fehlgeschlagen, Sicherung zurückgespielt'); drawWall(); return; }
    if (shown === 4) { run = null; doneSteps++; if (stepBtn && doneSteps === STEPS.length) stepBtn.textContent = 'Von vorn'; }
    drawWall();
  };
  drawWall();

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
  const spots = touchSpots(root, [{ at: [1.95, 5.75, -10.5], size: [sw, sh, 0.3], act: nextStep }, ...rackX.map((x, r) => ({
    at: [x, 1.2, -7.1] as [number, number, number], size: [0.8, 2.3, 1.2] as [number, number, number],
    act: (p: THREE.Vector3) => {
      const u = THREE.MathUtils.clamp(Math.round((p.y - 0.25) / 0.135), 0, UNITS - 1);
      const s = slots[r * UNITS + u] ?? services.find((o) => !o.on);
      if (!s) { env.toast('Alle Dienste laufen schon'); return; }
      setService(s, !s.on);
      env.toast(`${s.name}: ${s.on ? 'eingeschaltet' : 'ausgeschaltet'}`);
    }
  }))]);

  return {
    project,
    root,
    accent: '#9fc4ff',
    tap: 'Klick auf Bildschirm oder Einschub',
    hover: spots.hover,
    pointer: spots.pointer,
    // Weiter hinten und waagrechter: So bleibt die Wandziffer ganz im Bild
    focus: new THREE.Vector3(0.3, 2.9, -7),
    view: new THREE.Vector3(1.6, 1.9, 0.9),
    light: light([0, 6.9, -4.8], [0, 0, -7], 0xdde8ff, 160, 0.55),
    update(dt) {
      advance(dt);
      // Beim Neustart werden die Lämpchen des ARK-Servers ruhig dunkler und wieder hell
      power = damp(power, run && run.shown >= 3 ? 0.12 : 1, 5, dt);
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
          c.copy(s.color).multiplyScalar(2.2 * blink * (s.id === 'asa' ? power : 1));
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
      const c = group(host, 'Konfiguration des ARK-Servers');
      const r = row(c);
      stepBtn = button(r, doneSteps === STEPS.length ? 'Von vorn' : 'Nächste Änderung', nextStep, 'primary');
      button(r, 'Alte Datei hochladen', tryOld);
      note(c, 'Fünf Änderungen aus der echten Arbeit am ARK-Server, gekürzt. Das Prüfen läuft wirklich: Fehlt danach nur ein Schlüssel, wird die Änderung verworfen. Einmal gingen so 164 Einstellungen verloren, seither gilt diese Regel.');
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
