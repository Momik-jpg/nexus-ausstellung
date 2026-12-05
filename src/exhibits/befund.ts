import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, contactShadow, damp, emissive, light, mesh, box, glowPlane } from './kit';
import { button, el, group, list, note, row } from '../ui/controls';
import { readString, write } from '../core/storage';
import { checkVersions, commitRaw, diffLines, diffSummary, fitsExport, LIMITS, rescueRaw, serializeExport, serializeStore, utf8Bytes, verifyHashes, type Checked, type Version } from './befund-store';

const KEY = 'nexus.befund.versions';
const RESCUE_KEY = 'nexus.befund.versions.rescue';
/** Bestand vor dem letzten Import oder Löschen: ein Schritt zurück */
const UNDO_KEY = 'nexus.befund.versions.undo';
const MAX = LIMITS.versions;

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function createBefund(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();
  let versions: Version[] = [];
  let storageNote: string | null = null;
  /** Beschädigte Ausgangsfassung aus dem Speicher (für den Download) */
  let damagedRaw: string | null = null;
  /** Gesetzt, solange die beschädigte Fassung nirgends gesichert ist; Überschreiben braucht dann eine Bestätigung */
  let unrescued = false;
  /** Was im Speicher steht, soweit diese Seite es gelesen oder selbst geschrieben hat (für den Abgleich vor dem Schreiben) */
  let knownRaw: string | null = null;
  // Gespeicherte Daten mit demselben Validator prüfen wie Importe; Ungültiges zur Rettung aufbewahren statt löschen
  const loadStore = () => {
    const raw = readString(KEY);
    knownRaw = raw;
    versions = []; damagedRaw = null; unrescued = false; storageNote = null;
    if (raw === null) return;
    let parsed: unknown = null;
    try { parsed = JSON.parse(raw); } catch { /* unten als ungültig behandelt */ }
    const res = checkVersions(parsed);
    if (res.ok) {
      // Die Prüfsumme bleibt vorerst, wie sie gespeichert ist; verifyLoaded() rechnet nach und vergleicht
      versions = res.versions.map((v, i) => ({ id: res.ids[i] ?? crypto.randomUUID(), at: v.at, content: v.content, hash: res.hashes[i] ?? '' }));
      return;
    }
    damagedRaw = raw;
    const r = rescueRaw(raw, RESCUE_KEY, readString, write);
    if (r.status === 'failed') {
      unrescued = true;
      storageNote = `Gespeicherte Versionen waren ungültig (${res.error}). Eine Sicherungskopie im Browser war nicht möglich. Die Originaldaten bleiben unverändert, bis du sie herunterlädst oder beim Speichern ausdrücklich überschreibst.`;
    } else {
      storageNote = `Gespeicherte Versionen waren ungültig (${res.error}). Eine unveränderte Kopie ${r.status === 'saved' ? 'wurde' : 'liegt bereits'} unter «${r.key}» im Browser gesichert.`;
    }
  };
  loadStore();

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
  // (als additiver Schein an der Wand statt als Flächenlicht: siehe ExhibitEnv.stage)
  // Die helle Oberkante liegt an der Decke, damit kein Rand auf der Wand zu sehen ist
  const wash = glowPlane(11.5, 5.2, 0xe4ecff, 0.14);
  wash.position.set(0, 5.0, -10.46);
  root.add(wash);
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
  let warnEl: HTMLElement | null = null;
  let stateEl: HTMLElement | null = null;
  let diffEl: HTMLElement | null = null;
  let diffHead: HTMLElement | null = null;
  /** null = noch nichts gesichert, true = dauerhaft im Browser, false = nur in dieser Sitzung */
  let durable: boolean | null = versions.length ? true : null;
  const PLACEHOLDER = 'Projektnotizen …';
  /** Beispieltext, klar als Beispiel gekennzeichnet; wird nur in das Bearbeitungsfeld gelegt, nie automatisch gesichert */
  const EXAMPLE = ['Beispieltext (kein echter Projektinhalt)', '', 'Ziel: Abgabe bis Freitag', 'Offen: Einleitung kürzen', 'Erledigt: Quellen geprüft'].join('\n');

  /** Zeigt, welcher Stand bearbeitet wird, was gesichert ist und wo es liegt; dazu den Vergleich mit der gewählten Version */
  let pendingPoint: 'example' | 'versions' | null = null;
  /** Direktlink aus der Projektansicht. Ändert nie gesicherte Versionen und überschreibt keinen ungesicherten Entwurf. */
  const applyPoint = (key: 'example' | 'versions') => {
    if (!area) return;
    // Beim Aufbau hängt das Panel noch nicht im Dokument und fährt danach erst ein: darum verzögert scrollen
    const reveal = (target: HTMLElement | null) => window.setTimeout(() => target?.scrollIntoView({ block: 'center' }), 400);
    if (key === 'versions') { reveal(listEl); return; }
    const cur = versions.find((x) => x.id === selected);
    const dirty = area.value !== PLACEHOLDER && area.value !== '' && area.value !== (cur?.content ?? '') && area.value !== EXAMPLE;
    if (dirty) env.toast('Der Entwurf enthält ungesicherte Änderungen und bleibt unverändert.');
    else {
      area.value = EXAMPLE;
      area.dispatchEvent(new Event('input'));
      env.toast('Beispieltext im Entwurf. Gesichert wird erst mit «Version sichern».');
    }
    reveal(diffEl);
  };
  const updateState = () => {
    if (!area || !stateEl) return;
    const v = versions.find((x) => x.id === selected) ?? null;
    const idx = v ? versions.indexOf(v) + 1 : 0;
    const d = v ? diffLines(v.content, area.value) : [];
    const sum = diffSummary(d);
    const changed = sum.added + sum.removed > 0;
    const where = durable === null ? '' : durable ? ' Gesichert wird dauerhaft in diesem Browser.' : ' Der Browser erlaubt keinen dauerhaften Speicher: Versionen gelten nur für diese Sitzung.';
    stateEl.textContent = !v
      ? 'Noch keine Version gesichert. Du bearbeitest einen Entwurf, der nur in diesem Feld steht.' + where
      : changed
        ? `Entwurf mit ungesicherten Änderungen gegenüber Version ${idx}: ${sum.added} Zeilen neu, ${sum.removed} entfernt.` + where
        : `Der Entwurf entspricht Version ${idx}.` + where;
    if (!diffEl || !diffHead) return;
    diffHead.textContent = v ? `Vergleich: Version ${idx} → Entwurf` : 'Vergleich';
    diffEl.replaceChildren();
    if (!v) { diffEl.append(el('p', 'tiny', 'Sobald eine Version gesichert ist, erscheinen hier die Unterschiede zum Entwurf.')); return; }
    if (!changed) { diffEl.append(el('p', 'tiny', 'Keine Unterschiede.')); return; }
    // Nur geänderte Zeilen und je eine Zeile Umgebung zeigen; Zeichen vor der Zeile tragen die Bedeutung, nicht nur die Farbe
    const keep = d.map((x, i) => x.type !== 'same' || d[i - 1]?.type !== 'same' && i > 0 || d[i + 1]?.type !== 'same' && i < d.length - 1);
    let gap = false;
    d.forEach((x, i) => {
      if (!keep[i]) { if (!gap) { diffEl!.append(el('div', 'diff-gap', '…')); gap = true; } return; }
      gap = false;
      const line = el('div', `diff-line diff-${x.type}`);
      line.append(el('span', 'diff-mark', x.type === 'add' ? '+' : x.type === 'del' ? '−' : ' '), el('span', '', x.text === '' ? ' ' : x.text));
      if (x.type !== 'same') line.setAttribute('aria-label', `${x.type === 'add' ? 'Neu' : 'Entfernt'}: ${x.text}`);
      diffEl!.append(line);
    });
  };

  // Speicheroperationen dieser Seite laufen nacheinander; über Tabs hinweg sperrt Web Locks, wo der Browser es anbietet.
  // Ohne Sperre schützt der Abgleich in commitRaw: Er lässt nur ein sehr kurzes Fenster zwischen Lesen und Schreiben.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => { const p = queue.then(fn, fn); queue = p.catch(() => undefined); return p; };
  const locked = <T>(fn: () => T): Promise<T> => (navigator.locks ? navigator.locks.request(KEY, () => fn()) as Promise<T> : Promise.resolve(fn()));

  /** Ein anderer Tab hat gespeichert: dessen Stand übernehmen, nichts überschreiben. Der Entwurf im Textfeld bleibt. */
  const adoptForeign = () => {
    loadStore();
    selected = versions.at(-1)?.id ?? null;
    durable = versions.length ? true : null;
    sync();
    void verifyLoaded();
    env.toast('In einem anderen Tab wurden die Versionen geändert. Nichts wurde überschrieben; hier steht jetzt der gespeicherte Stand. Dein Entwurf ist unverändert.');
  };
  window.addEventListener('storage', (e) => { if ((e.key === KEY || e.key === null) && readString(KEY) !== knownRaw) adoptForeign(); });

  /**
   * @returns true gespeichert, false nur für diese Sitzung, null abgebrochen (beschädigte Daten nicht überschreiben),
   * 'conflict' ein anderer Tab war schneller (dessen Stand ist jetzt geladen, nichts wurde geschrieben)
   */
  const persist = async (next: Version[]): Promise<boolean | null | 'conflict'> => {
    if (unrescued) {
      if (!confirm('Die beschädigten Originaldaten sind noch nirgends gesichert und gehen beim Speichern verloren. Lade sie zuerst über «Beschädigte Daten herunterladen» herunter. Trotzdem überschreiben?')) return null;
      unrescued = false;
    }
    const raw = serializeStore(next);
    const res = await locked(() => commitRaw(KEY, knownRaw, raw, readString, write));
    if (res === 'conflict') { adoptForeign(); return 'conflict'; }
    if (res === 'saved') knownRaw = raw;
    return res === 'saved';
  };
  /** Bestand vor einem Import oder dem Löschen aufbewahren (ein Schritt zurück) */
  const keepUndo = () => { if (versions.length) write(UNDO_KEY, serializeStore(versions)); if (undoBtn) undoBtn.hidden = readString(UNDO_KEY) === null; };
  let undoBtn: HTMLButtonElement | null = null;

  /** Geprüfte Daten zu Versionen machen: Prüfsummen nachrechnen und mit denen aus den Daten vergleichen */
  const build = async (res: Extract<Checked, { ok: true }>) => {
    const actual = await Promise.all(res.versions.map((v) => sha256(v.content)));
    const { mismatched } = verifyHashes(res.hashes, actual);
    return { mismatched, actual, list: res.versions.map((v, i): Version => ({ id: res.ids[i] ?? crypto.randomUUID(), at: v.at, content: v.content, hash: actual[i] })) };
  };
  /**
   * Geladene Versionen nachrechnen. Fehlt eine Prüfsumme (alte Daten), wird sie ergänzt. Passt sie nicht zum Inhalt,
   * bleibt sie stehen und die Version wird markiert: Der Befund soll sichtbar bleiben, nicht still repariert werden.
   */
  const verifyLoaded = async () => {
    const list = versions;
    const actual = await Promise.all(list.map((v) => sha256(v.content)));
    const { mismatched } = verifyHashes(list.map((v) => v.hash || null), actual);
    list.forEach((v, i) => { if (mismatched.includes(i)) v.tampered = true; else v.hash = actual[i]; });
    if (list === versions) sync();
  };
  void verifyLoaded();
  const sync = () => {
    plates.forEach((p, i) => {
      p.mesh.visible = i < versions.length;
      const edge = p.mesh.getObjectByName('edge') as THREE.Mesh;
      edge.material = versions[i]?.id === selected ? edgeOn : edgeOff;
    });
    drawPlaque(versions.find((v) => v.id === selected) ?? null);
    updateState();
    if (warnEl) {
      const bad = versions.filter((v) => v.tampered).length;
      warnEl.hidden = bad === 0;
      warnEl.textContent = bad ? `Bei ${bad} von ${versions.length} Versionen passt die gespeicherte Prüfsumme nicht zum Inhalt. Der Speicher wurde ausserhalb dieser Seite verändert oder ist beschädigt. Der Inhalt steht hier so, wie er gespeichert ist.` : '';
    }
    if (!listEl) return;
    listEl.replaceChildren();
    if (!versions.length) {
      listEl.append(el('li', 'item', 'Noch keine Versionen. Schreibe etwas und wähle «Version sichern».'));
      return;
    }
    [...versions].reverse().forEach((v) => {
      const idx = versions.indexOf(v) + 1;
      const li = el('li', 'item' + (v.id === selected ? ' is-active' : ''));
      const info = el('span', '', `v${idx} · ${new Date(v.at).toLocaleTimeString('de-CH')} · ${v.hash.slice(0, 8)} · ${v.content.length} Zeichen`);
      if (v.tampered) { const w = el('strong', 'item-warn', ' · Prüfsumme passt nicht zum Inhalt'); info.append(w); }
      const compare = el('button', 'link-btn', 'Vergleichen');
      compare.type = 'button';
      compare.setAttribute('aria-label', `Entwurf mit Version ${idx} vergleichen`);
      compare.addEventListener('click', () => { selected = v.id; sync(); });
      const restore = el('button', 'link-btn', 'Wiederherstellen');
      restore.type = 'button';
      restore.setAttribute('aria-label', `Version ${idx} in den Entwurf laden`);
      restore.addEventListener('click', () => {
        // Ungesicherte Arbeit nicht stillschweigend überschreiben
        const cur = versions.find((x) => x.id === selected);
        const dirty = !!area && area.value !== PLACEHOLDER && area.value !== '' && area.value !== (cur?.content ?? '') && area.value !== v.content;
        if (dirty && !confirm(`Der Entwurf enthält ungesicherte Änderungen. Durch Version ${idx} ersetzen?`)) return;
        selected = v.id;
        if (area) { area.value = v.content; area.dispatchEvent(new Event('input')); }
        env.toast(`Version ${idx} in den Entwurf geladen. Die gesicherten Versionen bleiben unverändert.`);
        sync();
      });
      const actions = el('span', 'item-actions');
      actions.append(compare, restore);
      li.append(info, actions);
      listEl!.append(li);
    });
  };
  sync();

  const saveVersion = async () => {
    const content = area?.value ?? '';
    if (utf8Bytes(content) > LIMITS.contentBytes) { env.toast(`Zu gross: höchstens ${LIMITS.contentBytes / 1024} KiB pro Version.`); return; }
    const hash = await sha256(content);
    if (versions.at(-1)?.hash === hash) { env.toast('Keine Änderung seit der letzten Version'); return; }
    const next: Version[] = [...versions, { id: crypto.randomUUID(), at: Date.now(), hash, content }];
    if (next.length > MAX) {
      // Die älteste Version nie still entfernen
      const old = next[0];
      if (!confirm(`Es sind schon ${MAX} Versionen gesichert. Für die neue wird die älteste entfernt (v1 vom ${new Date(old.at).toLocaleString('de-CH')}, ${old.content.length} Zeichen). Exportiere vorher, wenn du sie behalten willst. Älteste entfernen und sichern?`)) return;
      next.shift();
    }
    // Jeder Bestand muss als Export wieder importierbar bleiben
    if (!fitsExport(next)) { env.toast('Nicht gesichert: Der Gesamtbestand würde das Export-Limit von 1 MiB überschreiten.'); return; }
    const stored = await persist(next);
    if (stored === 'conflict') return;
    if (stored === null) { env.toast('Nicht gesichert. Bestehende Daten bleiben unverändert.'); return; }
    durable = stored;
    versions = next;
    selected = versions.at(-1)!.id;
    env.toast(stored ? 'Version gesichert (lokal in diesem Browser)' : 'Nur für diese Sitzung gesichert: Der Browser erlaubt keinen dauerhaften Speicher.');
    sync();
  };

  return {
    project,
    root,
    accent: '#bfe6ff',
    focus: new THREE.Vector3(0, 2.05, -6.8),
    // Näher am Gestell: Aus der Türöffnung wirkte das Exponat klein und verloren
    view: new THREE.Vector3(2.4, 1.9, -0.3),
    light: light([0.6, 6.9, -3.8], [0, 1.4, -6.6], 0xf1f6ff, 300, 0.62),
    update(dt) {
      plates.forEach((p, i) => {
        const on = versions[i]?.id === selected;
        p.out = damp(p.out, on ? 1 : 0, 5, dt);
        p.mesh.position.z = RZ + p.out * 0.9;
      });
    },
    showPoint(key) {
      if (key !== 'example' && key !== 'versions') return;
      if (area?.isConnected) applyPoint(key); else pendingPoint = key;
    },
    buildControls(host) {
      const g = group(host, 'Projektinhalt');
      area = el('textarea', 'field area');
      area.rows = 5;
      area.setAttribute('aria-label', 'Projektinhalt');
      area.value = versions.find((v) => v.id === selected)?.content ?? PLACEHOLDER;
      stateEl = el('p', 'ctl-state');
      stateEl.setAttribute('role', 'status');
      g.append(area, stateEl);
      area.addEventListener('input', updateState);
      const r = row(host);
      button(r, 'Version sichern', () => { void serial(saveVersion); }, 'primary');
      button(r, 'Beispieltext laden', () => {
        // Das Beispiel landet nur im Entwurf; gesicherte Versionen und eigene Texte bleiben unberührt
        const cur = versions.find((x) => x.id === selected);
        const dirty = area!.value !== PLACEHOLDER && area!.value !== '' && area!.value !== (cur?.content ?? '');
        if (dirty && !confirm('Der Entwurf enthält ungesicherte Änderungen. Durch den Beispieltext ersetzen?')) return;
        area!.value = EXAMPLE;
        area!.dispatchEvent(new Event('input'));
        env.toast('Beispieltext im Entwurf. Gesichert wird erst mit «Version sichern».');
      });
      button(r, 'Alle löschen', () => void serial(async () => {
        if (!versions.length) { env.toast('Es sind keine Versionen gesichert.'); return; }
        if (!confirm(`Alle ${versions.length} lokal gespeicherten Versionen löschen? Der Bestand lässt sich danach einmal über «Vorigen Bestand zurückholen» wiederherstellen.`)) return;
        const before = versions;
        const stored = await persist([]);
        if (stored === 'conflict' || stored === null) return;
        versions = before; keepUndo();
        if (!stored) env.toast('Löschen konnte nicht gespeichert werden; nach dem Neuladen sind die Versionen wieder da.');
        versions = []; selected = null; durable = null; sync();
      }));
      const size = el('p', 'tiny');
      const updateSize = () => { size.textContent = `${(utf8Bytes(area!.value) / 1024).toFixed(1)} von ${LIMITS.contentBytes / 1024} KiB · höchstens ${MAX} Versionen`; };
      area.addEventListener('input', updateSize);
      updateSize();
      g.append(size);
      const io = row(host);
      button(io, 'Exportieren', () => {
        if (!versions.length) { env.toast('Noch keine Version zum Exportieren'); return; }
        const url = URL.createObjectURL(new Blob([serializeExport(versions)], { type: 'application/json' }));
        const a = el('a'); a.href = url; a.download = 'nexus-befund-versionen.json'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      const file = el('input'); file.type = 'file'; file.accept = 'application/json,.json'; file.hidden = true;
      file.addEventListener('change', () => void serial(async () => {
        const f = file.files?.[0];
        file.value = '';
        if (!f) return;
        // Grösse prüfen, bevor die Datei gelesen wird
        if (f.size > LIMITS.fileBytes) { env.toast(`Datei zu gross (${(f.size / 1024 / 1024).toFixed(1)} MiB); erlaubt ist höchstens 1 MiB. Bestehende Versionen bleiben unverändert.`); return; }
        let parsed: unknown;
        try { parsed = JSON.parse(await f.text()); } catch { env.toast('Die Datei ist kein gültiges JSON. Bestehende Versionen bleiben unverändert.'); return; }
        const res = checkVersions(parsed);
        if (!res.ok) { env.toast(`${res.error} Bestehende Versionen bleiben unverändert.`); return; }
        // Erst den vollständigen neuen Bestand vorbereiten und die Prüfsummen der Datei gegen den Inhalt prüfen
        const { list: next, mismatched } = await build(res);
        if (mismatched.length) {
          const which = mismatched.map((k) => k + 1).join(', ');
          if (!confirm(`Bei ${mismatched.length} von ${next.length} Versionen passt der Inhalt nicht zur Prüfsumme in der Datei (Version ${which}). Die Datei wurde nach dem Export verändert oder ist beschädigt. Trotzdem importieren? Die Prüfsummen werden dann aus dem jetzigen Inhalt neu berechnet.`)) {
            env.toast('Nicht importiert: Inhalt und Prüfsumme passen nicht zusammen. Bestehende Versionen bleiben unverändert.');
            return;
          }
        }
        // Der übernommene Bestand muss als eigener Export wieder importierbar sein (Prüfsummen und Hülle machen ihn grösser)
        if (!fitsExport(next)) { env.toast('Nicht importiert: Mit Prüfsummen würde der Bestand das Export-Limit von 1 MiB überschreiten. Bestehende Versionen bleiben unverändert.'); return; }
        // Ein Import ersetzt den Bestand: nie ohne Rückfrage, und der alte Bestand bleibt einen Schritt lang erhalten
        if (versions.length && !confirm(`Der Import ersetzt deine ${versions.length} gesicherten Versionen durch ${next.length} aus der Datei. Der bisherige Bestand lässt sich danach einmal über «Vorigen Bestand zurückholen» wiederherstellen. Fortfahren?`)) return;
        const before = versions;
        const stored = await persist(next);
        if (stored === 'conflict') return;
        if (stored === null) { env.toast('Nicht importiert. Bestehende Daten bleiben unverändert.'); return; }
        versions = before; keepUndo();
        durable = next.length ? stored : null;
        versions = next;
        selected = versions.at(-1)?.id ?? null;
        if (area) { area.value = versions.at(-1)?.content ?? ''; area.dispatchEvent(new Event('input')); }
        sync();
        env.toast(stored ? `${versions.length} Versionen importiert` : `${versions.length} Versionen nur für diese Sitzung übernommen: dauerhaftes Speichern ist hier nicht möglich.`);
      }));
      button(io, 'Importieren', () => file.click());
      io.append(file);
      undoBtn = button(row(host), 'Vorigen Bestand zurückholen', () => void serial(async () => {
        const raw = readString(UNDO_KEY);
        let parsed: unknown = null;
        try { parsed = raw === null ? null : JSON.parse(raw); } catch { /* unten gemeldet */ }
        const res = checkVersions(parsed);
        if (raw === null || !res.ok) { env.toast('Der aufbewahrte Bestand ist nicht lesbar. Nichts wurde verändert.'); return; }
        if (versions.length && !confirm(`Den Bestand von vor dem letzten Import oder Löschen zurückholen (${res.versions.length} Versionen)? Der jetzige Bestand (${versions.length} Versionen) wird dafür aufbewahrt und lässt sich genauso zurückholen.`)) return;
        const { list: next, mismatched } = await build(res);
        // Abweichungen nicht still reparieren: gespeicherte Prüfsumme behalten und markieren
        for (const k of mismatched) { next[k].hash = res.hashes[k] ?? ''; next[k].tampered = true; }
        const before = versions;
        const stored = await persist(next);
        if (stored === 'conflict' || stored === null) return;
        if (before.length) write(UNDO_KEY, serializeStore(before)); else { try { localStorage.removeItem(UNDO_KEY); } catch { /* ohne Speicher gibt es nichts zu entfernen */ } }
        undoBtn!.hidden = readString(UNDO_KEY) === null;
        durable = next.length ? stored : null;
        versions = next;
        selected = versions.at(-1)?.id ?? null;
        sync();
        env.toast(`${next.length} Versionen zurückgeholt.`);
      }));
      undoBtn.hidden = readString(UNDO_KEY) === null;
      const cg = group(host, 'Vergleich');
      diffHead = cg.querySelector('.ctl-label');
      diffEl = el('div', 'diff');
      diffEl.setAttribute('aria-label', 'Unterschiede zwischen gewählter Version und Entwurf');
      cg.append(diffEl);
      const vg = group(host, 'Gesicherte Versionen');
      warnEl = el('p', 'ctl-warn');
      warnEl.setAttribute('role', 'status');
      warnEl.hidden = true;
      vg.append(warnEl);
      listEl = list(host, 'ctl-items');
      if (storageNote) note(host, storageNote);
      if (damagedRaw !== null) {
        const raw = damagedRaw;
        button(row(host), 'Beschädigte Daten herunterladen', () => {
          const url = URL.createObjectURL(new Blob([raw], { type: 'text/plain' }));
          const a = el('a'); a.href = url; a.download = 'nexus-befund-beschaedigt.txt'; a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
      }
      if (pendingPoint) { const k = pendingPoint; pendingPoint = null; applyPoint(k); }
      note(host, 'Jede Version bekommt eine SHA-256-Prüfsumme und wird lokal in deinem Browser gespeichert. Die Prüfsumme verschlüsselt nichts und belegt keine Urheberschaft. Befund selbst nutzt Firebase, mit dem diese Demo nicht verbunden ist.');
      sync();
    }
  };
}
