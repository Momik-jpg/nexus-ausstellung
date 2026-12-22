import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, light, mesh, box } from './kit';
import { button, el, group, list, note, segmented } from '../ui/controls';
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

  // Übergrosses Handy mit der Oberfläche der App
  const PW = 1.9, PH = 4.12, R = 0.24;
  const outline = new THREE.Shape();
  outline.moveTo(-PW / 2 + R, -PH / 2).lineTo(PW / 2 - R, -PH / 2).absarc(PW / 2 - R, -PH / 2 + R, R, -Math.PI / 2, 0, false)
    .lineTo(PW / 2, PH / 2 - R).absarc(PW / 2 - R, PH / 2 - R, R, 0, Math.PI / 2, false)
    .lineTo(-PW / 2 + R, PH / 2).absarc(-PW / 2 + R, PH / 2 - R, R, Math.PI / 2, Math.PI, false)
    .lineTo(-PW / 2, -PH / 2 + R).absarc(-PW / 2 + R, -PH / 2 + R, R, Math.PI, Math.PI * 1.5, false);
  const phone = mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.12, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 10 }), mats.blackMetal);
  phone.position.set(0, 2.42, -5.6);
  root.add(phone);
  const keys = mesh(box(0.03, 0.5, 0.06), mats.metal);
  keys.position.set(PW / 2 + 0.03, 3.1, -5.54);
  root.add(keys);
  const disp = canvasScreen(720, 1600);
  disp.tex.generateMipmaps = true;
  disp.tex.minFilter = THREE.LinearMipmapLinearFilter;
  disp.tex.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 4), new THREE.MeshBasicMaterial({ map: disp.tex, color: new THREE.Color(0.85, 0.85, 0.85), toneMapped: false, transparent: true }));
  face.position.set(0, 2.42, -5.45);
  root.add(face);
  const foot = mesh(box(2.4, 0.08, 1.0), mats.metal);
  foot.position.set(0, 0.04, -5.6);
  const holder = mesh(box(1.3, 0.42, 0.3), mats.blackMetal);
  holder.position.set(0, 0.26, -5.62);
  root.add(foot, holder);

  // Links die Standuhr mit offenem Räderwerk: zeigt die Uhrzeit dieses Geräts
  const clock = createClock(mats);
  if (clock) { clock.root.position.set(-3.5, 0, -8.3); clock.root.rotation.y = 0.3; root.add(clock.root); }

  // Kalenderrelief an der Rückwand, rechts neben Raumnummer und Handy: 7 × 6 Tafeln mit Tageszahl.
  // Auch die sechste Woche endet über der Holzverkleidung (Oberkante 1,55 m)
  const tileGeo = box(0.5, 0.36, 0.1);
  const tiles = new THREE.InstancedMesh(tileGeo, mats.concreteDark, 42);
  const inlayMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.92, 0.75).multiplyScalar(1.3) });
  const inlays = new THREE.InstancedMesh(box(0.36, 0.025, 0.01), inlayMat, 42);
  tiles.castShadow = true; tiles.receiveShadow = true;
  root.add(tiles, inlays);
  const m4 = new THREE.Matrix4();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const calLabel = canvasScreen(1024, 128);
  const calPlane = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.5), new THREE.MeshBasicMaterial({ map: calLabel.tex, transparent: true }));
  calPlane.position.set(CAL_X + 1.75, 4.45, -10.97);
  root.add(calPlane);
  // Tageszahlen: eine Fläche dicht vor den Tafeln
  const DAY_W = 0.56, DAY_H = 0.41, CAL_Y = 3.95;
  const dayNumbers = canvasScreen(1120, 704);
  const dayPlane = new THREE.Mesh(new THREE.PlaneGeometry(7 * DAY_W, 6 * DAY_H), new THREE.MeshBasicMaterial({ map: dayNumbers.tex, transparent: true, depthWrite: false }));
  dayPlane.position.set(CAL_X + 3 * DAY_W, CAL_Y - 2.5 * DAY_H, -10.88);
  root.add(dayPlane);

  const layoutCalendar = (ref: Date) => {
    const y = ref.getFullYear(), mo = ref.getMonth();
    const first = (new Date(y, mo, 1).getDay() + 6) % 7; // Montag zuerst
    const days = new Date(y, mo + 1, 0).getDate();
    const dg = dayNumbers.ctx, cw = 1120 / 7, ch = 704 / 6, today = new Date();
    dg.clearRect(0, 0, 1120, 704);
    dg.font = '500 52px "IBM Plex Mono"';
    dg.textAlign = 'center';
    for (let i = 0; i < 42; i++) {
      const day = i - first + 1;
      const cx = CAL_X + (i % 7) * DAY_W, cy = CAL_Y - Math.floor(i / 7) * DAY_H;
      if (day < 1 || day > days) { tiles.setMatrixAt(i, hidden); inlays.setMatrixAt(i, hidden); continue; }
      const has = exams.some((e) => { const d = new Date(e.at); return d.getFullYear() === y && d.getMonth() === mo && d.getDate() === day; });
      m4.makeTranslation(cx, cy, -10.94);
      tiles.setMatrixAt(i, m4);
      const isToday = today.getFullYear() === y && today.getMonth() === mo && today.getDate() === day;
      dg.fillStyle = has ? '#ffdf9e' : isToday ? '#ffffff' : 'rgba(238,226,200,0.72)';
      dg.fillText(String(day), (i % 7 + 0.5) * cw, (Math.floor(i / 7) + 0.5) * ch + 16);
      if (isToday) { dg.strokeStyle = 'rgba(255,255,255,0.85)'; dg.lineWidth = 3; dg.strokeRect((i % 7 + 0.5) * cw - 58, (Math.floor(i / 7) + 0.5) * ch - 38, 116, 76); }
      if (has) { m4.makeTranslation(cx, cy - 0.14, -10.885); inlays.setMatrixAt(i, m4); } else inlays.setMatrixAt(i, hidden);
    }
    dayNumbers.tex.needsUpdate = true;
    tiles.instanceMatrix.needsUpdate = true;
    inlays.instanceMatrix.needsUpdate = true;
    const g = calLabel.ctx;
    g.clearRect(0, 0, 1024, 128);
    g.fillStyle = 'rgba(238,228,205,0.9)';
    g.font = '500 54px "IBM Plex Mono"';
    g.fillText(ref.toLocaleDateString('de-CH', { month: 'long', year: 'numeric' }).toUpperCase(), 0, 80);
    calLabel.tex.needsUpdate = true;
  };

  const save = () => { if (!write(KEY, exams)) env.toast(STORAGE_FAILED); };
  const next = () => exams.filter((e) => e.at > Date.now()).sort((a, b) => a.at - b.at)[0] ?? null;

  // Farben der App (helles und dunkles Schema)
  const SCHEMES = {
    dark: { bg: '#171b20', card: '#22272e', text: '#e9edf2', soft: '#a9b3bf', accent: '#b6cbe2', chip: '#33404e', button: '#465566', onButton: '#ffffff', line: '#3b444e' },
    light: { bg: '#f3f5f7', card: '#ffffff', text: '#20252b', soft: '#5b6570', accent: '#405a78', chip: '#e8edf3', button: '#405a78', onButton: '#ffffff', line: '#c5ced8' }
  };
  let scheme: keyof typeof SCHEMES = 'dark';
  /** «in 23 Std 59 Min» wie in der App */
  const until = (at: number) => {
    const min = Math.max(0, Math.floor((at - Date.now()) / 60000)), d = Math.floor(min / 1440), h = Math.floor(min / 60) % 24, m = min % 60;
    return d ? `in ${d} ${d === 1 ? 'Tag' : 'Tagen'} ${h} Std` : h ? `in ${h} Std ${m} Min` : `in ${m} Min`;
  };
  let drawn = '';
  const draw = (force = false) => {
    const n = next();
    const later = n ? exams.filter((e) => e.at > n.at).sort((a, b) => a.at - b.at) : [];
    // Nur neu zeichnen, wenn sich ein angezeigter Text ändert
    const key = JSON.stringify([scheme, n && [n.id, until(n.at)], later.slice(0, 2).map((e) => [e.id, until(e.at)])]);
    if (!force && key === drawn) return;
    drawn = key;
    const c = SCHEMES[scheme], g = disp.ctx;
    const text = (s: string, x: number, y: number, size: number, color: string, weight = 400, align: CanvasTextAlign = 'left') => { g.font = `${weight} ${size}px "IBM Plex Sans"`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); };
    const fill = (x: number, y: number, w: number, h: number, r: number, color: string, border?: string) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = color; g.fill(); if (border) { g.strokeStyle = border; g.lineWidth = 2; g.stroke(); } };
    const dial = (x: number, y: number, r: number, color: string) => { g.strokeStyle = color; g.lineWidth = 4; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.moveTo(x, y - r * 0.55); g.lineTo(x, y); g.lineTo(x + r * 0.4, y + r * 0.3); g.stroke(); };
    const short = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
    const when = (at: number) => new Date(at).toLocaleString('de-CH', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    g.clearRect(0, 0, 720, 1600);
    g.save();
    g.beginPath(); g.roundRect(0, 0, 720, 1600, 76); g.clip();
    g.fillStyle = c.bg; g.fillRect(0, 0, 720, 1600);
    g.fillStyle = c.card; g.fillRect(0, 0, 720, 130);
    text('Prüfungen', 40, 88, 40, c.text, 600);
    text('Deine Prüfungen', 32, 200, 39, c.text, 600);
    text('Termine finden und Lernen planen', 32, 244, 25, c.soft);
    fill(28, 270, 664, 330, 16, c.card);
    fill(50, 302, 620, 92, 10, c.bg, c.soft);
    g.strokeStyle = c.soft; g.lineWidth = 5; g.beginPath(); g.arc(90, 344, 12, 0, Math.PI * 2); g.moveTo(99, 353); g.lineTo(110, 364); g.stroke();
    text('Suchen', 142, 359, 29, c.soft);
    const total = (n ? 1 : 0) + later.length;
    text(`${total} ${total === 1 ? 'Prüfung' : 'Prüfungen'}`, 50, 452, 24, c.soft, 500);
    text('Filter', 670, 452, 26, c.accent, 600, 'right');
    ['Alle', '7 Tage', '30 Tage', '90 Tage'].forEach((s, i) => {
      const x = 50 + [0, 146, 296, 460][i], w = [130, 134, 148, 148][i];
      fill(x, 492, w, 80, 8, i ? c.card : c.chip, i ? c.soft : undefined);
      text(s, x + w / 2, 541, 25, c.text, 500, 'center');
    });
    fill(28, 626, 664, 486, 16, c.card, c.line);
    text('Nächste Prüfung', 56, 694, 26, c.accent, 600);
    if (n) {
      text(short(n.name, 22), 56, 800, 42, c.text, 600);
      dial(72, 852, 15, c.soft); text(when(n.at), 104, 861, 26, c.soft);
      fill(56, 918, 608, 76, 10, c.chip); dial(96, 956, 16, c.text); text(until(n.at), 134, 967, 32, c.text, 600);
      fill(56, 1012, 608, 80, 10, c.button); text('Lernen planen', 360, 1062, 28, c.onButton, 600, 'center');
    } else {
      text('Keine Prüfung', 56, 800, 42, c.text, 600);
      text('Im Panel eine Prüfung eintragen.', 56, 852, 27, c.soft);
    }
    later.slice(0, 2).forEach((e, i) => {
      const y = 1138 + i * 140;
      fill(28, y, 664, 124, 16, c.card, c.line);
      text(short(e.name, 24), 56, y + 54, 31, c.text, 600);
      text(`${when(e.at)}  ·  ${until(e.at)}`, 56, y + 96, 23, c.soft);
    });
    if (!later.length) { fill(28, 1138, 664, 72, 12, c.card); text('Keine weiteren Prüfungen im aktuellen Filter.', 50, 1183, 25, c.soft); }
    g.fillStyle = c.card; g.fillRect(0, 1452, 720, 148);
    g.fillStyle = c.accent; g.fillRect(0, 1450, 145, 4);
    ['Prüfungen', 'Plan', 'Agenda', 'Noten', 'Optionen'].forEach((s, i) => {
      const x = 72 + i * 144, col = i ? c.soft : c.accent;
      g.strokeStyle = col; g.lineWidth = 4; g.beginPath();
      if (i === 0) { g.moveTo(x - 20, 1494); g.lineTo(x, 1483); g.lineTo(x + 20, 1494); g.lineTo(x, 1505); g.closePath(); g.moveTo(x - 11, 1501); g.lineTo(x - 11, 1512); g.lineTo(x + 11, 1512); g.lineTo(x + 11, 1501); }
      else if (i === 1) { g.arc(x, 1497, 16, 0, Math.PI * 2); g.moveTo(x, 1487); g.lineTo(x, 1498); g.lineTo(x + 8, 1503); }
      else if (i === 2) { g.rect(x - 15, 1484, 30, 28); g.moveTo(x - 15, 1493); g.lineTo(x + 15, 1493); }
      else if (i === 3) { g.rect(x - 15, 1482, 30, 30); g.moveTo(x - 7, 1491); g.lineTo(x + 7, 1491); g.moveTo(x - 7, 1503); g.lineTo(x + 7, 1503); }
      else { g.arc(x, 1497, 6, 0, Math.PI * 2); g.moveTo(x + 15, 1497); g.arc(x, 1497, 15, 0, Math.PI * 2); }
      g.stroke();
      text(s, x, 1548, 21, col, i ? 400 : 600, 'center');
    });
    g.restore();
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
    light: light([-1, 6.9, -3], [0, 2, -5.6], 0xfff1e0, 110, 0.5),
    update(dt, t) {
      clock?.update(t);
      acc += dt;
      if (acc >= 0.25) { acc = 0; draw(); }
    },
    buildControls(host) {
      segmented<'dark' | 'light'>(host, 'Darstellung der App', [{ value: 'dark', label: 'Dunkel' }, { value: 'light', label: 'Hell' }], scheme, (v) => { scheme = v; draw(); });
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
      note(host, 'Gespeichert wird nur lokal in deinem Browser (localStorage). Das Handy zeigt die Startseite der Android-App, nachgebaut für den Browser; Suche, Stundenplan, Noten und Widgets gibt es nur in der App.');
      refresh();
    }
  };
}
