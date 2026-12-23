import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, light, mesh, box } from './kit';
import { el, group, list, note, segmented, slider } from '../ui/controls';
import { drawPhone, H, NAV_Y, phoneKey, sampleExams, TABS, W, type Exam, type Scheme, type Tab } from './phone';
import { createClock } from './clock';
import { createSteam } from '../world/life';
import { readJSON, STORAGE_FAILED, write } from '../core/storage';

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
  // Ohne eigene Prüfungen zeigt das Handy drei erfundene; gespeichert werden sie nicht
  const samples = sampleExams(Date.now());
  const shown = () => (exams.length ? exams : samples);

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
  const disp = canvasScreen(W, H);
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

  // Dampf über der Teetasse auf dem Beistelltisch (modelle/raeume/feinschliff.mjs)
  const steam = createSteam(0.42);
  steam.mesh.position.set(3.34, 0.626, -5.07);
  root.add(steam.mesh);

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
      const has = shown().some((e) => { const d = new Date(e.at); return d.getFullYear() === y && d.getMonth() === mo && d.getDate() === day; });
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
  const next = () => shown().filter((e) => e.at > Date.now()).sort((a, b) => a.at - b.at)[0] ?? null;

  let tab: Tab = 'exams', scheme: Scheme = 'dark', grade = 5, drawn = '';
  const draw = () => {
    const state = { tab, scheme, grade, exams: shown(), now: Date.now() }, key = phoneKey(state);
    if (key === drawn) return;
    drawn = key;
    drawPhone(disp.ctx, state);
    disp.tex.needsUpdate = true;
  };
  /** Ansicht wechseln, ob im Panel oder mit einem Klick auf die untere Leiste des Handys */
  let showTab: (t: Tab) => void = (t) => { tab = t; draw(); };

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
    tap: 'Leiste unten am Handy wechselt die Ansicht',
    hover: (ray) => { const uv = ray.intersectObject(face)[0]?.uv; return !!uv && (1 - uv.y) * H >= NAV_Y; },
    focus: new THREE.Vector3(-1.2, 2.7, -7.0),
    view: new THREE.Vector3(1.4, 2.6, 2.2),
    light: light([-1, 6.9, -3], [0, 2, -5.6], 0xfff1e0, 110, 0.5),
    update(dt, t) {
      clock?.update(t);
      if (!env.reducedMotion()) steam.update(t);
      acc += dt;
      if (acc >= 0.25) { acc = 0; draw(); }
    },
    buildControls(host) {
      const tabs = el('div'), gradeBox = el('div');
      host.append(tabs, gradeBox);
      showTab = (t) => {
        tab = t;
        tabs.replaceChildren();
        segmented<Tab>(tabs, 'Ansicht der App', TABS, tab, (v) => { tab = v; gradeBox.hidden = v !== 'grades'; draw(); });
        gradeBox.hidden = t !== 'grades';
        draw();
      };
      slider(gradeBox, 'Dritte Note', 1, 6, 0.25, grade, (v) => { grade = v; draw(); }, (v) => v.toFixed(2));
      showTab(tab);
      segmented<Scheme>(host, 'Darstellung der App', [{ value: 'dark', label: 'Dunkel' }, { value: 'light', label: 'Hell' }], scheme, (v) => { scheme = v; draw(); });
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
      note(host, 'Gespeichert wird nur lokal in deinem Browser (localStorage). Ohne eigene Prüfungen zeigt das Handy erfundene Beispiele; Stundenplan und Noten sind immer Beispiele. Die vier Ansichten sind nach der Android-App nachgebaut und lassen sich auch mit einem Klick auf die Leiste unten am Handy wechseln. Suche, Kalenderabgleich und Widgets gibt es nur in der App.');
      refresh();
    },
    pointer(ray, type) {
      if (type !== 'down') return false;
      const uv = ray.intersectObject(face)[0]?.uv;
      if (!uv || (1 - uv.y) * H < NAV_Y) return false;
      const t = TABS[Math.floor(uv.x * 5)];
      if (t) showTab(t.value); else env.toast('Die Optionen gibt es nur in der App.');
      return true;
    }
  };
}
