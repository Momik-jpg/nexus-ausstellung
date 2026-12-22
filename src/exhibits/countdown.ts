import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, light, mesh, box } from './kit';
import { button, el, group, list, note } from '../ui/controls';
import { createClock } from './clock';
import { readJSON, STORAGE_FAILED, write } from '../core/storage';

interface Exam { id: string; name: string; at: number; }
const KEY = 'nexus.countdown.exams';
/** Mitte der ersten Kalenderspalte */
const CAL_X = 1.9;

function load(): Exam[] {
  const v = readJSON<unknown>(KEY, []);
  if (!Array.isArray(v)) return [];
  // Nur bekannte Felder übernehmen; ungültige Einträge auslassen
  return v.slice(0, 50).flatMap((e: unknown) => {
    const x = e as Record<string, unknown> | null;
    if (!x || typeof x.name !== 'string' || typeof x.at !== 'number' || !Number.isFinite(x.at)) return [];
    return [{ id: typeof x.id === 'string' ? x.id.slice(0, 64) : crypto.randomUUID(), name: x.name.slice(0, 40), at: x.at }];
  });
}

export function createCountdown(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();
  let exams = load();

  // Monolith
  const mono = mesh(box(1.8, 4.4, 0.5), mats.blackMetal);
  mono.position.set(0, 2.2, -5.6);
  root.add(mono);
  const disp = canvasScreen(720, 1600);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 3.6), new THREE.MeshBasicMaterial({ map: disp.tex, color: new THREE.Color(0.92, 0.92, 0.92), toneMapped: false }));
  face.position.set(0, 2.35, -5.345);
  root.add(face);
  const foot = mesh(box(2.4, 0.08, 1.0), mats.metal);
  foot.position.set(0, 0.04, -5.6);
  root.add(foot);

  // Links die Standuhr mit offenem Räderwerk: zeigt die Uhrzeit dieses Geräts
  const clock = createClock(mats);
  if (clock) { clock.root.position.set(-3.5, 0, -8.3); clock.root.rotation.y = 0.3; root.add(clock.root); }

  // Kalenderrelief an der Rückwand, rechts neben Raumnummer und Stele: 7 × 6 Steine
  const tileGeo = box(0.5, 0.5, 0.12);
  const tiles = new THREE.InstancedMesh(tileGeo, mats.concreteDark, 42);
  const inlayMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.92, 0.75).multiplyScalar(2.5) });
  const inlays = new THREE.InstancedMesh(box(0.36, 0.04, 0.01), inlayMat, 42);
  tiles.castShadow = true; tiles.receiveShadow = true;
  root.add(tiles, inlays);
  const m4 = new THREE.Matrix4();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const calLabel = canvasScreen(1024, 128);
  const calPlane = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.5), new THREE.MeshBasicMaterial({ map: calLabel.tex, transparent: true }));
  calPlane.position.set(CAL_X + 1.75, 4.45, -10.97);
  root.add(calPlane);

  const layoutCalendar = (ref: Date) => {
    const y = ref.getFullYear(), mo = ref.getMonth();
    const first = (new Date(y, mo, 1).getDay() + 6) % 7; // Montag zuerst
    const days = new Date(y, mo + 1, 0).getDate();
    for (let i = 0; i < 42; i++) {
      const day = i - first + 1;
      const cx = CAL_X + (i % 7) * 0.56, cy = 3.9 - Math.floor(i / 7) * 0.56;
      if (day < 1 || day > days) { tiles.setMatrixAt(i, hidden); inlays.setMatrixAt(i, hidden); continue; }
      const has = exams.some((e) => { const d = new Date(e.at); return d.getFullYear() === y && d.getMonth() === mo && d.getDate() === day; });
      m4.makeTranslation(cx, cy, -10.93 + (has ? 0.1 : 0));
      tiles.setMatrixAt(i, m4);
      if (has) { m4.makeTranslation(cx, cy - 0.17, -10.80); inlays.setMatrixAt(i, m4); } else inlays.setMatrixAt(i, hidden);
    }
    tiles.instanceMatrix.needsUpdate = true;
    inlays.instanceMatrix.needsUpdate = true;
    const g = calLabel.ctx;
    g.clearRect(0, 0, 1024, 128);
    g.fillStyle = 'rgba(25,25,25,0.85)';
    g.font = '500 54px "IBM Plex Mono"';
    g.fillText(ref.toLocaleDateString('de-CH', { month: 'long', year: 'numeric' }).toUpperCase(), 0, 80);
    calLabel.tex.needsUpdate = true;
  };

  const save = () => { if (!write(KEY, exams)) env.toast(STORAGE_FAILED); };
  const next = () => exams.filter((e) => e.at > Date.now()).sort((a, b) => a.at - b.at)[0] ?? null;

  const draw = () => {
    const g = disp.ctx;
    g.fillStyle = '#0b0b0c';
    g.fillRect(0, 0, 720, 1600);
    const n = next();
    g.fillStyle = '#f2efe9';
    g.font = '500 34px "IBM Plex Mono"';
    g.fillText('NÄCHSTE PRÜFUNG', 60, 120);
    if (!n) {
      g.font = '600 110px "IBM Plex Sans"';
      g.fillText('Keine', 60, 330);
      g.fillText('Prüfung', 60, 440);
      g.font = '400 30px "IBM Plex Sans"';
      g.fillStyle = '#a8a39b';
      g.fillText('Im Panel eine Prüfung eintragen.', 60, 540);
    } else {
      const ms = n.at - Date.now();
      const d = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000) % 24, mi = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
      g.font = '600 76px "IBM Plex Sans"';
      const name = n.name.length > 16 ? n.name.slice(0, 15) + '…' : n.name;
      g.fillText(name, 60, 240);
      g.font = '300 470px "IBM Plex Sans"';
      g.fillText(String(d), 40, 780);
      g.font = '500 40px "IBM Plex Mono"';
      g.fillStyle = '#a8a39b';
      g.fillText(d === 1 ? 'TAG' : 'TAGE', 66, 860);
      g.fillStyle = '#f2efe9';
      g.font = '500 96px "IBM Plex Mono"';
      g.fillText(`${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}:${String(s).padStart(2, '0')}`, 60, 1060);
      g.font = '400 34px "IBM Plex Sans"';
      g.fillStyle = '#a8a39b';
      g.fillText(new Date(n.at).toLocaleString('de-CH', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }), 60, 1140);
      const later = exams.filter((e) => e.at > n.at).sort((a, b) => a.at - b.at).slice(0, 4);
      g.font = '500 28px "IBM Plex Mono"';
      later.forEach((e, i) => {
        const dd = Math.ceil((e.at - Date.now()) / 86400000);
        g.fillText(`${String(dd).padStart(3, ' ')} T  ${e.name.slice(0, 22)}`, 60, 1290 + i * 56);
      });
    }
    disp.tex.needsUpdate = true;
  };

  let listEl: HTMLOListElement | null = null;
  const refresh = () => {
    const n = next();
    layoutCalendar(n ? new Date(n.at) : new Date());
    draw();
    if (!listEl) return;
    listEl.replaceChildren();
    for (const e of [...exams].sort((a, b) => a.at - b.at)) {
      const li = el('li', 'item');
      const past = e.at < Date.now();
      li.append(el('span', past ? 'muted' : '', `${new Date(e.at).toLocaleString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })} · ${e.name}`));
      const del = el('button', 'icon-btn', '×');
      del.type = 'button';
      del.setAttribute('aria-label', `${e.name} löschen`);
      del.addEventListener('click', () => { exams = exams.filter((x) => x.id !== e.id); save(); refresh(); });
      li.append(del);
      listEl.append(li);
    }
  };
  refresh();

  let acc = 0;
  return {
    project,
    root,
    accent: '#f2efe9',
    focus: new THREE.Vector3(-1.2, 2.7, -7.0),
    view: new THREE.Vector3(1.4, 2.6, 2.2),
    light: light([-1, 6.9, -3], [0, 2, -5.6], 0xfff1e0, 200, 0.5),
    update(dt, t) {
      clock?.update(t);
      acc += dt;
      if (acc >= 0.25) { acc = 0; draw(); }
    },
    buildControls(host) {
      const g = group(host, 'Prüfung eintragen');
      const form = el('form', 'form');
      const nameId = `cd-name`, dateId = `cd-date`;
      const l1 = el('label', 'field-label', 'Fach'); l1.htmlFor = nameId;
      const name = el('input', 'field'); name.id = nameId; name.required = true; name.maxLength = 40; name.placeholder = 'z. B. Mathematik';
      const l2 = el('label', 'field-label', 'Datum und Zeit'); l2.htmlFor = dateId;
      const date = el('input', 'field'); date.id = dateId; date.type = 'datetime-local'; date.required = true;
      const submit = el('button', 'btn btn-primary', 'Hinzufügen'); submit.type = 'submit';
      // Eindeutig sagen, in welcher Zeitzone die Eingabe gilt: Gespeichert wird ein absoluter Zeitpunkt
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Ortszeit dieses Geräts';
      const zoneNote = el('p', 'tiny', `Datum und Zeit gelten in der Zeitzone dieses Geräts (${zone}). Gespeichert wird der genaue Zeitpunkt; auf einem Gerät in einer anderen Zeitzone erscheint er umgerechnet.`);
      zoneNote.id = 'cd-zone';
      date.setAttribute('aria-describedby', 'cd-zone');
      form.append(l1, name, l2, date, zoneNote, submit);
      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const at = new Date(date.value).getTime();
        if (!name.value.trim() || Number.isNaN(at)) return;
        exams.push({ id: crypto.randomUUID(), name: name.value.trim(), at });
        save();
        name.value = '';
        refresh();
        env.toast('Gespeichert, nur lokal in diesem Browser');
      });
      g.append(form);
      listEl = list(host, 'ctl-items');
      if (!exams.length) button(host, 'Beispiel in 3 Wochen eintragen', () => {
        exams.push({ id: crypto.randomUUID(), name: 'Beispielprüfung', at: Date.now() + 21 * 86400000 });
        save(); refresh();
      });
      note(host, 'Gespeichert wird nur lokal in deinem Browser (localStorage). Das ist ein Web-Nachbau der Idee, nicht die Android-App.');
      refresh();
    }
  };
}
