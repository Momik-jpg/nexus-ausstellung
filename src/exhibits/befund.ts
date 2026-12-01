import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, contactShadow, damp, emissive, light, mesh, box } from './kit';
import { button, el, group, list, note, row } from '../ui/controls';
import { readJSON, STORAGE_FAILED, write } from '../core/storage';

interface Version { id: string; at: number; hash: string; content: string; }
const KEY = 'nexus.befund.versions';
const MAX = 16;

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function createBefund(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();
  let versions: Version[] = [];
  versions = readJSON<Version[]>(KEY, []);
  if (!Array.isArray(versions)) versions = [];

  // Archivregal: Stahlrahmen mit Glasschubladen
  const RX = 0, RZ = -6.6;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const post = mesh(box(0.06, 3.6, 0.06), mats.blackMetal);
    post.position.set(RX + sx * 1.0, 1.8, RZ + sz * 0.7);
    root.add(post);
  }
  const top = mesh(box(2.1, 0.05, 1.5), mats.blackMetal);
  top.position.set(RX, 3.6, RZ);
  root.add(top);
  const plates: { mesh: THREE.Group; out: number }[] = [];
  const edgeOn = emissive(0xbfe6ff, 2.6);
  const edgeOff = new THREE.MeshStandardMaterial({ color: 0x3a4650, metalness: 0.6, roughness: 0.35, emissive: 0x16222c });
  for (let i = 0; i < MAX; i++) {
    const g = new THREE.Group();
    const glass = mesh(box(1.8, 0.03, 1.3), mats.frostedGlass, false);
    const edge = new THREE.Mesh(box(1.8, 0.035, 0.02), edgeOff);
    edge.position.z = 0.66;
    edge.name = 'edge';
    g.add(glass, edge);
    g.position.set(RX, 0.35 + i * 0.2, RZ);
    g.visible = false;
    root.add(g);
    plates.push({ mesh: g, out: 0 });
  }
  // Archivwand: Schubladenfronten aus dunklem Beton mit Messinggriffen
  {
    const cols = 8, rows = 5;
    const fronts = new THREE.InstancedMesh(box(0.9, 0.5, 0.08), mats.concreteDark, cols * rows);
    const pulls = new THREE.InstancedMesh(box(0.22, 0.03, 0.04), mats.brass, cols * rows);
    const m4 = new THREE.Matrix4();
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const i = c * rows + r;
      const x = -4.2 + c * 0.96 + (c >= 4 ? 0.6 : 0), y = 0.45 + r * 0.56;
      if (c >= 4 && r >= 3) { m4.makeScale(0, 0, 0); fronts.setMatrixAt(i, m4); pulls.setMatrixAt(i, m4); continue; } // Platz fürs Schild
      m4.makeTranslation(x, y, -10.0);
      fronts.setMatrixAt(i, m4);
      m4.makeTranslation(x, y + 0.12, -9.94);
      pulls.setMatrixAt(i, m4);
    }
    fronts.castShadow = true; fronts.receiveShadow = true;
    root.add(fronts, pulls);
  }

  // Streiflicht von oben auf die Archivwand, damit Fronten und Griffe plastisch werden
  void import('three/addons/lights/RectAreaLightUniformsLib.js').then(({ RectAreaLightUniformsLib }) => {
    RectAreaLightUniformsLib.init();
    const wash = new THREE.RectAreaLight(0xe4ecff, 4, 9.4, 0.35);
    wash.position.set(-0.6, 4.3, -9.2);
    wash.lookAt(-0.6, 1.2, -10);
    root.add(wash);
  });
  // Bodenplatte unter dem Regal: Schatten und eine schmale Lichtfuge
  const shelfShadow = contactShadow(3.4, 2.6, 0.65);
  shelfShadow.position.set(RX, 0.003, RZ);
  root.add(shelfShadow);
  const seam = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.01, 0.02), emissive(0xbfe6ff, 2.2));
  seam.position.set(RX, 0.006, RZ + 0.95);
  root.add(seam);

  // Messingschild mit Hash der gewählten Version
  const plaque = canvasScreen(1024, 256);
  const plaqueMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshStandardMaterial({ map: plaque.tex, metalness: 1, roughness: 0.3, color: 0xd9b77a }));
  plaqueMesh.position.set(2.85, 2.55, -9.95);
  root.add(plaqueMesh);
  const drawPlaque = (v: Version | null) => {
    const g = plaque.ctx;
    g.fillStyle = '#c8a46a'; g.fillRect(0, 0, 1024, 256);
    g.fillStyle = '#2a1e0e';
    g.font = '500 30px "IBM Plex Mono"';
    g.fillText(v ? `VERSION ${versions.indexOf(v) + 1} · ${new Date(v.at).toLocaleString('de-CH')}` : 'NOCH KEINE VERSION', 40, 80);
    g.font = '500 28px "IBM Plex Mono"';
    if (v) { g.fillText(`SHA-256 ${v.hash.slice(0, 32)}`, 40, 150); g.fillText(`        ${v.hash.slice(32)}`, 40, 196); }
    plaque.tex.needsUpdate = true;
  };

  let selected: string | null = versions.at(-1)?.id ?? null;
  let area: HTMLTextAreaElement | null = null;
  let listEl: HTMLOListElement | null = null;

  const persist = () => { if (!write(KEY, versions)) env.toast(STORAGE_FAILED); };
  const sync = () => {
    plates.forEach((p, i) => {
      p.mesh.visible = i < versions.length;
      const edge = p.mesh.getObjectByName('edge') as THREE.Mesh;
      edge.material = versions[i]?.id === selected ? edgeOn : edgeOff;
    });
    drawPlaque(versions.find((v) => v.id === selected) ?? null);
    if (!listEl) return;
    listEl.replaceChildren();
    [...versions].reverse().forEach((v) => {
      const idx = versions.indexOf(v) + 1;
      const li = el('li', 'item' + (v.id === selected ? ' is-active' : ''));
      const info = el('span', '', `v${idx} · ${new Date(v.at).toLocaleTimeString('de-CH')} · ${v.hash.slice(0, 8)} · ${v.content.length} Zeichen`);
      const restore = el('button', 'link-btn', 'Wiederherstellen');
      restore.type = 'button';
      restore.addEventListener('click', () => {
        selected = v.id;
        if (area) area.value = v.content;
        env.toast(`Version ${idx} wiederhergestellt`);
        sync();
      });
      li.append(info, restore);
      listEl!.append(li);
    });
  };
  sync();

  const saveVersion = async () => {
    const content = area?.value ?? '';
    const hash = await sha256(content);
    if (versions.at(-1)?.hash === hash) { env.toast('Keine Änderung seit der letzten Version'); return; }
    versions.push({ id: crypto.randomUUID(), at: Date.now(), hash, content });
    if (versions.length > MAX) versions.shift();
    selected = versions.at(-1)!.id;
    persist();
    sync();
  };

  return {
    project,
    root,
    accent: '#bfe6ff',
    focus: new THREE.Vector3(0, 1.5, -6.8),
    view: new THREE.Vector3(2.6, 2.4, 1.8),
    light: light([0.6, 6.9, -3.8], [0, 1.4, -6.6], 0xf1f6ff, 300, 0.62),
    update(dt) {
      plates.forEach((p, i) => {
        const on = versions[i]?.id === selected;
        p.out = damp(p.out, on ? 1 : 0, 5, dt);
        p.mesh.position.z = RZ + p.out * 0.9;
      });
    },
    buildControls(host) {
      const g = group(host, 'Projektinhalt');
      area = el('textarea', 'field area');
      area.rows = 5;
      area.setAttribute('aria-label', 'Projektinhalt');
      area.value = versions.find((v) => v.id === selected)?.content ?? 'Projektnotizen …';
      g.append(area);
      const r = row(host);
      button(r, 'Version sichern', () => { void saveVersion(); }, 'primary');
      button(r, 'Alle löschen', () => {
        if (!confirm('Alle lokal gespeicherten Versionen löschen? Das kann nicht rückgängig gemacht werden.')) return;
        versions = []; selected = null; persist(); sync();
      });
      const io = row(host);
      button(io, 'Exportieren', () => {
        if (!versions.length) { env.toast('Noch keine Version zum Exportieren'); return; }
        const url = URL.createObjectURL(new Blob([JSON.stringify(versions, null, 2)], { type: 'application/json' }));
        const a = el('a'); a.href = url; a.download = 'nexus-befund-versionen.json'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      const file = el('input'); file.type = 'file'; file.accept = 'application/json,.json'; file.hidden = true;
      file.addEventListener('change', async () => {
        const f = file.files?.[0];
        file.value = '';
        if (!f) return;
        try {
          const data = JSON.parse(await f.text()) as Version[];
          const ok = Array.isArray(data) && data.every((v) => typeof v.content === 'string' && typeof v.at === 'number');
          if (!ok) throw new Error();
          // Hash beim Import neu berechnen, statt der Datei zu glauben
          const checked: Version[] = [];
          for (const v of data.slice(-MAX)) checked.push({ id: crypto.randomUUID(), at: v.at, content: v.content, hash: await sha256(v.content) });
          versions = checked;
          selected = versions.at(-1)?.id ?? null;
          if (area) area.value = versions.at(-1)?.content ?? '';
          persist(); sync();
          env.toast(`${versions.length} Versionen importiert`);
        } catch { env.toast('Die Datei ist kein gültiger Versionsexport'); }
      });
      button(io, 'Importieren', () => file.click());
      io.append(file);
      listEl = list(host, 'ctl-items');
      note(host, 'Jede Version bekommt einen SHA-256-Hash und wird lokal in deinem Browser gespeichert (höchstens 16). Befund selbst nutzt Firebase, mit dem diese Demo nicht verbunden ist.');
      sync();
    }
  };
}
