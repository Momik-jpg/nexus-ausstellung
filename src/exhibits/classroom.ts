import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { box, canvasScreen, hitPlaneY, light, mesh, grain } from './kit';
import { el, group, list, note, readouts, segmented, slider } from '../ui/controls';
import { model } from '../world/models';
import { createPaperPlanes } from '../world/life';
import { clockText, drawControl, MANUAL, nextBoundary, SCHEDULE, SH, SW, type Entry, type Hit, type Page, type Zone } from './control';

// Nachbau von «Classroom Internet Control»: Lehrpersonen schalten das Internet je Schulzimmer, von Hand oder nach
// Zeitplan, und jede Änderung steht im Audit-Log. Oberfläche und Farben folgen dem Dashboard des Projekts, neu gezeichnet.

export function createClassroom(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();

  // Beispieldaten: drei Zimmer mit je einer Sperrzeit
  const zones: Zone[] = [
    { name: 'Zimmer A1', subnet: '10.10.110.0/24', vlan: 110, use: 'Informatikraum', online: true, source: 'Initialisierung', changed: 420, manualUntil: null, from: 8 * 60, to: 9 * 60 + 30, x: -3.85 },
    { name: 'Zimmer A2', subnet: '10.10.111.0/24', vlan: 111, use: 'Mathematik', online: true, source: 'Initialisierung', changed: 420, manualUntil: null, from: 10 * 60, to: 11 * 60 + 30, x: 0 },
    { name: 'Zimmer A3', subnet: '10.10.112.0/24', vlan: 112, use: 'Sprachen', online: true, source: 'Initialisierung', changed: 420, manualUntil: null, from: 13 * 60 + 30, to: 15 * 60, x: 3.85 }
  ];
  const audit: Entry[] = [];
  let time = 7 * 60 + 30;

  // ---------- Wandbildschirm mit dem Dashboard ----------
  const sw = 6.2, sh = sw * SH / SW;
  const screen = canvasScreen(SW, SH);
  const frame = mesh(box(sw + 0.16, sh + 0.16, 0.1), mats.blackMetal);
  frame.position.set(1.3, 4.3, -10.9);
  // Ändert sich selten und trägt kleine Schrift: hier lohnen sich Mipmaps
  screen.tex.generateMipmaps = true;
  screen.tex.minFilter = THREE.LinearMipmapLinearFilter;
  screen.tex.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: screen.tex, color: new THREE.Color(0.62, 0.62, 0.62) }));
  face.position.set(1.3, 4.3, -10.84);
  root.add(frame, face);

  let page: Page = 'dashboard', openRoom = 0, hitAt: (x: number, y: number) => Hit | null = () => null;
  const drawScreen = () => { hitAt = drawControl(screen.ctx, page, zones, openRoom, audit, time); screen.tex.needsUpdate = true; };

  // ---------- Drei Schulzimmer ----------
  const seats: { x: number; z: number; zone: number }[] = [];
  const desks: THREE.Vector3[] = [];
  zones.forEach((z, k) => {
    for (let r = 0; r < 3; r++) {
      desks.push(new THREE.Vector3(z.x, 0, -3.3 - r * 2.1));
      for (const s of [-0.4, 0.4]) seats.push({ x: z.x + s, z: -3.3 - r * 2.1, zone: k });
    }
  });
  const at = (x: number, y: number, z: number, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  const parts = [
    model('klasse/pult', mats, {}, desks.map((d) => at(d.x, 0, d.z))),
    model('klasse/stuhl', mats, {}, seats.map((s, i) => at(s.x + Math.sin(i * 12.9) * 0.03, 0, s.z + 0.44 + Math.cos(i * 7.7) * 0.04, Math.sin(i * 12.9) * 0.2))),
    model('klasse/laptop', mats, {}, seats.map((s) => at(s.x, 0.751, s.z + 0.06)))
  ];
  if (parts.every((g) => g)) root.add(...parts as THREE.Group[]);
  else {
    const tops = new THREE.InstancedMesh(grain(box(1.6, 0.05, 0.7)), mats.concreteDark, desks.length);
    const bases = new THREE.InstancedMesh(box(0.34, 0.015, 0.25), mats.metal, seats.length);
    desks.forEach((d, i) => tops.setMatrixAt(i, at(d.x, 0.725, d.z)));
    seats.forEach((s, i) => bases.setMatrixAt(i, at(s.x, 0.76, s.z + 0.06)));
    tops.castShadow = true;
    root.add(tops, bases);
  }

  // Laptop-Bildschirme: links im Bild die geladene Seite, rechts «Kein Internet». Die Instanz wählt über uv-Versatz.
  const pages = canvasScreen(512, 160);
  {
    const g = pages.ctx;
    g.fillStyle = '#dfe8ea'; g.fillRect(0, 0, 256, 160);
    g.fillStyle = '#2f6f8f'; g.fillRect(0, 0, 256, 26);
    g.fillStyle = '#8fb3a5'; g.fillRect(16, 40, 96, 64);
    g.fillStyle = '#7e8f96'; for (let i = 0; i < 5; i++) g.fillRect(126, 42 + i * 13, i === 4 ? 70 : 112, 5);
    g.fillStyle = '#b3bfc3'; for (let i = 0; i < 3; i++) g.fillRect(16, 116 + i * 12, 222 - i * 30, 5);
    g.fillStyle = '#1b2024'; g.fillRect(256, 0, 256, 160);
    g.strokeStyle = '#d4604f'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.arc(384, 64, 26, 0, Math.PI * 2); g.moveTo(366, 82); g.lineTo(402, 46); g.stroke();
    g.fillStyle = '#c8ced1'; g.font = '600 20px "IBM Plex Sans"'; g.textAlign = 'center'; g.fillText('Kein Internet', 384, 124);
  }
  const lid = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(-14));
  const laptopPage = (offline: number) => {
    const geo = new THREE.PlaneGeometry(0.335, 0.21), uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / 2 + offline / 2);
    const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: pages.tex, color: new THREE.Color(0.8, 0.8, 0.8) }), seats.length);
    m.frustumCulled = false;
    root.add(m);
    return m;
  };
  const online = laptopPage(0), offline = laptopPage(1);

  // Netzwerk: Leitung vom Wandbildschirm in jedes Zimmer; laufende Pakete nur bei freigegebenem Internet
  const Y = 0.02, BACK = -10.55;
  const linkMats = zones.map(() => new THREE.MeshBasicMaterial({ color: 0x1c9a86 }));
  const rugMats = zones.map(() => new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const packets = new THREE.InstancedMesh(box(0.05, 0.03, 0.16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fe6d6) }), zones.length * 5);
  packets.frustumCulled = false;
  const strip = (w: number, d: number, x: number, z: number, m: THREE.Material) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), m);
    s.position.set(x, Y, z);
    root.add(s);
  };
  zones.forEach((z, k) => {
    const x = z.x + 1.25;
    strip(0.05, 8.2, x, -6.45, linkMats[k]);
    // Teppich des Zimmers: grün mit Internet, rot ohne
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.45, 7.2), rugMats[k]);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(z.x, 0.008, -5.6);
    rug.receiveShadow = true;
    root.add(rug);
    // Zimmerschild am Eingang
    const c = canvasScreen(256, 96);
    c.ctx.fillStyle = '#0e2433'; c.ctx.fillRect(0, 0, 256, 96);
    c.ctx.fillStyle = '#ffffff'; c.ctx.font = '600 44px "IBM Plex Sans"'; c.ctx.textAlign = 'center'; c.ctx.fillText(z.name, 128, 63);
    c.tex.needsUpdate = true;
    const post = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.05, 12), mats.blackMetal);
    post.position.set(z.x - 1.4, 0.525, -2.1);
    const sign = mesh(box(0.66, 0.26, 0.03), mats.blackMetal);
    sign.position.set(z.x - 1.4, 1.15, -2.1);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.232), new THREE.MeshBasicMaterial({ map: c.tex, color: new THREE.Color(0.85, 0.85, 0.85) }));
    label.position.set(z.x - 1.4, 1.15, -2.083);
    root.add(post, sign, label);
  });
  strip(8, 0.05, 1.15, BACK, new THREE.MeshBasicMaterial({ color: 0x2b5668 }));
  root.add(packets);

  const m4 = new THREE.Matrix4(), hidden = new THREE.Matrix4().makeScale(0, 0, 0), one = new THREE.Vector3(1, 1, 1);
  let out: (k: string, v: string) => void = () => {};
  let logEl: HTMLOListElement | null = null;
  let sync: () => void = () => {};
  const show = () => {
    seats.forEach((s, i) => {
      m4.compose(new THREE.Vector3(s.x, 0.8785, s.z + 0.0585 - 0.142), lid, one);
      online.setMatrixAt(i, zones[s.zone].online ? m4 : hidden);
      offline.setMatrixAt(i, zones[s.zone].online ? hidden : m4);
    });
    online.instanceMatrix.needsUpdate = offline.instanceMatrix.needsUpdate = true;
    zones.forEach((z, k) => { linkMats[k].color.set(z.online ? 0x1c9a86 : 0xa23a2c); rugMats[k].color.set(z.online ? 0x22443d : 0x55291f); });
    drawScreen();
    sync();
    out('open', `${zones.filter((z) => z.online).length} von ${zones.length}`);
    out('devices', `${seats.filter((s) => zones[s.zone].online).length} von ${seats.length}`);
    logEl?.replaceChildren(...audit.slice(-6).reverse().map((a) => el('li', 'item', `${clockText(a.at)} · ${zones[a.zone].name} · ${a.online ? 'freigegeben' : 'gesperrt'} · ${a.source}`)));
  };
  const set = (k: number, on: boolean, source: string, when = time) => {
    const z = zones[k];
    if (z.online === on) return;
    z.online = on; z.source = source; z.changed = when;
    // Eine manuelle Schaltung gilt bis zum nächsten Zeitplanpunkt, wie im Projekt
    z.manualUntil = source === MANUAL ? nextBoundary(z, when) : null;
    audit.push({ at: when, zone: k, online: on, source });
    if (audit.length > 50) audit.shift();
  };
  /** Uhr vorstellen: jeder Zeitplanpunkt dazwischen schaltet. Zurückstellen ändert nur die Uhr. */
  const moveTo = (to: number) => {
    const events = zones.flatMap((z, k) => [{ at: z.from, k, on: false }, { at: z.to, k, on: true }]).filter((e) => e.at > time && e.at <= to).sort((a, b) => a.at - b.at);
    time = to;
    for (const e of events) { set(e.k, e.on, SCHEDULE, e.at); zones[e.k].manualUntil = null; }
    show();
  };
  // Beim Eintreten ist es 08:30: Der Zeitplan hat Zimmer A1 gerade gesperrt
  moveTo(8 * 60 + 30);

  // Mobile aus Papierfliegern rechts unter der Decke, neben dem Wandbildschirm
  const planes = createPaperPlanes(7.6);
  planes.root.position.set(4.5, 0, -8.3);
  root.add(planes.root);

  return {
    project,
    root,
    accent: '#7fd6c4',
    tap: 'Klick auf ein Schulzimmer schaltet das Internet',
    focus: new THREE.Vector3(0, 2.2, -6.6),
    view: new THREE.Vector3(0, 4.3, 2.2),
    light: light([0, 6.9, -3.6], [0, 0, -6], 0xfff3e4, 70, 0.72),
    update(_dt, t) {
      if (!env.reducedMotion()) planes.update(t);
      zones.forEach((z, k) => {
        for (let i = 0; i < 5; i++) {
          const p = (t * 0.16 + i / 5) % 1;
          packets.setMatrixAt(k * 5 + i, z.online ? m4.makeTranslation(z.x + 1.25, Y + 0.012, BACK + p * 8.1) : hidden);
        }
      });
      packets.instanceMatrix.needsUpdate = true;
    },
    buildControls(host) {
      const views = segmented<Page>(host, 'Ansicht am Wandbildschirm', [{ value: 'dashboard', label: 'Übersicht' }, { value: 'room', label: 'Zimmer' }, { value: 'audit', label: 'Audit-Log' }], page, (v) => { page = v; show(); });
      const switches = zones.map((z, k) => segmented<'on' | 'off'>(host, z.name, [{ value: 'on', label: 'Internet ein' }, { value: 'off', label: 'Internet aus' }], z.online ? 'on' : 'off', (v) => { set(k, v === 'on', MANUAL); openRoom = k; show(); }));
      sync = () => { views.set(page); switches.forEach((s, k) => s.set(zones[k].online ? 'on' : 'off')); };
      slider(host, 'Uhrzeit (Zeitplan schaltet mit)', 7 * 60, 17 * 60, 5, time, moveTo, clockText);
      out = readouts(host, [{ key: 'open', label: 'Zimmer mit Internet' }, { key: 'devices', label: 'Laptops online' }]);
      logEl = list(group(host, 'Audit-Log'), 'ctl-items');
      note(host, 'Ein Klick auf ein Zimmer im Raum schaltet ebenfalls um, und die Knöpfe auf dem Wandbildschirm funktionieren auch. Zimmer, Zeiten und Geräte sind Beispieldaten; hier wird kein echtes Netzwerk gesteuert. Auch der Hackathon-Prototyp läuft im Normalfall nur als Trockenlauf.');
      show();
    },
    pointer(ray, type) {
      if (type !== 'down') return false;
      const uv = ray.intersectObject(face)[0]?.uv;
      if (uv) {
        const hit = hitAt(uv.x * SW, (1 - uv.y) * SH);
        if (!hit) return false;
        if (hit.type === 'set') set(hit.zone, hit.on, MANUAL);
        else if (hit.type === 'room') { page = 'room'; openRoom = hit.zone; } else page = hit.page;
        show();
        return true;
      }
      const p = hitPlaneY(ray, root, 0.4);
      if (!p || p.z > -2.1 || p.z < -9.1) return false;
      const k = zones.findIndex((z) => Math.abs(p.x - z.x) < 1.65);
      if (k < 0) return false;
      set(k, !zones[k].online, MANUAL);
      show();
      return true;
    }
  };
}
