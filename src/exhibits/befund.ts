import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, contactShadow, damp, emissive, light, mesh, box, glowPlane, grain, touchSpots } from './kit';
import { button, el, group, list, note, row, segmented } from '../ui/controls';
import { place } from '../world/models';
import { readString, write } from '../core/storage';
import { checkVersions, diffLines, diffSummary, fitsExport, LIMITS, serializeExport, utf8Bytes, verifyHashes, type Checked, type Version } from './befund-store';
import { AH, AW, drawArchive, hitRow, SAMPLES } from './archive';
import { DB_NAME, LEGACY_BACKUP_KEY, LEGACY_KEY, migrateLegacy, openDb, type BefundDb, type Change, type ReadResult, type StoredVersion } from './befund-db';

const MAX = LIMITS.versions;

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function createBefund(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();
  let versions: Version[] = [];
  /** Revision des Stands, den diese Seite zeigt. Jede Änderung nennt die Revision, aus der sie vorbereitet wurde. */
  let revision = 0;
  let hasUndo = false;
  /** null: Der Browser stellt keine Datenbank bereit; Versionen gelten dann nur für diese Sitzung */
  let db: BefundDb | null = null;
  let sessionUndo: Version[] | null = null;
  /** Unlesbarer Datensatz in der Datenbank; er bleibt stehen, bis er ausdrücklich ersetzt wird */
  let damaged: { raw: string; error: string } | null = null;
  let storageNote: string | null = null;
  /** Daten, die nicht übernommen wurden und sich herunterladen lassen (unlesbarer Datensatz, alter Speicher) */
  let downloads: { label: string; name: string; raw: string }[] = [];

  // Archivregal: Stahlrahmen mit Glasschubladen
  const RX = 0, RZ = -6.6, GAP = 0.105;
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
  // Rauchglas statt Milchglas: Milchglas zeichnete den hellen Boden als weissen, verschwommenen Fleck nach
  const smoke = new THREE.MeshStandardMaterial({ color: 0x35505c, roughness: 0.22, metalness: 0, transparent: true, opacity: 0.62, depthWrite: false });
  for (let i = 0; i < MAX; i++) {
    const g = new THREE.Group();
    const glass = mesh(box(1.8, 0.03, 1.3), smoke, false);
    const edge = new THREE.Mesh(box(1.8, 0.035, 0.02), edgeOff);
    edge.position.z = 0.66;
    edge.name = 'edge';
    g.add(glass, edge);
    g.position.set(RX, 0.35 + i * GAP, RZ);
    g.visible = false;
    root.add(g);
    plates.push({ mesh: g, out: 0 });
  }
  // Auflagen für die gesicherten Platten, links und rechts im Gestell
  const rests = new THREE.InstancedMesh(box(0.025, 0.014, 1.36), mats.blackMetal, MAX * 2);
  for (let i = 0; i < MAX * 2; i++) rests.setMatrixAt(i, new THREE.Matrix4().makeTranslation(RX + (i % 2 ? 1 : -1) * 0.955, 0.322 + Math.floor(i / 2) * GAP, RZ));
  rests.castShadow = true;
  root.add(rests);
  // Tresortür an der Rückwand; ihr Handrad dreht sich mit jeder gesicherten Version ein Stück weiter
  const VX = 3.1, VY = 1.95;
  const vault = place(root, 'tresor/rahmen', mats, {}, VX, VY, -10.9, 0, 1.12);
  place(root, 'tresor/tuer', mats, {}, VX, VY, -10.9, 0, 1.12);
  const wheel = place(root, 'tresor/rad', mats, {}, VX, VY, -10.73, 0, 1.12);
  // Archivwand: Schubladenfronten aus dunklem Beton mit Messinggriffen
  {
    const cols = vault ? 6 : 8, rows = 5;
    const fronts = new THREE.InstancedMesh(grain(box(0.9, 0.5, 0.08)), mats.concreteDark, cols * rows);
    const pulls = new THREE.InstancedMesh(box(0.22, 0.03, 0.04), mats.brass, cols * rows);
    const m4 = new THREE.Matrix4();
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const i = c * rows + r;
      const x = -4.2 + c * 0.96 + (c >= 4 && !vault ? 0.6 : 0), y = 0.45 + r * 0.56;
      if (!vault && c >= 4 && r >= 3) { m4.makeScale(0, 0, 0); fronts.setMatrixAt(i, m4); pulls.setMatrixAt(i, m4); continue; } // Platz fürs Schild
      m4.makeTranslation(x, y, -10.95);
      fronts.setMatrixAt(i, m4);
      m4.makeTranslation(x, y + 0.12, -10.89);
      pulls.setMatrixAt(i, m4);
    }
    fronts.castShadow = true; fronts.receiveShadow = true;
    root.add(fronts, pulls);
  }

  // Streiflicht von oben auf die Archivwand, damit Fronten und Griffe plastisch werden
  // (als additiver Schein an der Wand statt als Flächenlicht: siehe ExhibitEnv.stage)
  // Die helle Oberkante liegt an der Decke, damit kein Rand auf der Wand zu sehen ist
  const wash = glowPlane(11.5, 5.2, 0xe4ecff, 0.14);
  wash.position.set(0, 5.0, -10.96);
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
  const plaqueMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshStandardMaterial({ map: plaque.tex, metalness: 0.35, roughness: 0.5 }));
  plaqueMesh.position.set(vault ? VX : 2.85, vault ? 4.05 : 2.55, -10.95);
  root.add(plaqueMesh);
  const drawPlaque = (v: Version | null, index: number, own: boolean) => {
    const g = plaque.ctx;
    g.fillStyle = '#d9bd84'; g.fillRect(0, 0, 1024, 256);
    g.strokeStyle = '#7a5c2c'; g.lineWidth = 6; g.strokeRect(14, 14, 996, 228);
    g.fillStyle = '#2a1e0e';
    g.font = `500 ${v ? 34 : 56}px "IBM Plex Mono"`;
    g.fillText(v ? `${own ? 'VERSION' : 'BEISPIEL'} ${index + 1} · ${new Date(v.at).toLocaleString('de-CH')}` : 'NOCH KEINE VERSION', v ? 40 : 200, v ? 80 : 146);
    g.font = '500 28px "IBM Plex Mono"';
    if (v) { g.fillText(`SHA-256 ${v.hash.slice(0, 32)}`, 40, 150); g.fillText(`        ${v.hash.slice(32)}`, 40, 196); }
    plaque.tex.needsUpdate = true;
  };

  let selected: string | null = null;
  // Solange nichts gesichert ist, zeigen Gestell und Bildschirm drei erfundene Beispiele. Sie liegen nur hier und kommen
  // nie in den Speicher, in den Entwurf oder in einen Export.
  let samples: Version[] = [], sample = SAMPLES.length - 1;
  void Promise.all(SAMPLES.map(async (s, i): Promise<Version> => ({ id: `beispiel-${i}`, at: new Date().setHours(16, 20 + i * 7, 0, 0) - s.daysAgo * 86400000, hash: await sha256(s.content), content: s.content })))
    .then((v) => { samples = v; sync(); }).catch(() => undefined);
  /** Was im Raum zu sehen ist: eigene Versionen oder die Beispiele */
  const onShow = () => {
    const own = versions.length > 0, items = own ? versions : samples;
    return { own, items, index: own ? versions.findIndex((v) => v.id === selected) : Math.min(sample, samples.length - 1) };
  };
  const choose = (i: number) => { if (versions.length) selected = versions[i]?.id ?? selected; else sample = i; sync(); };

  // Bildschirm oben im Gestell, über den Platten: das Versionsarchiv, wie es auf der Website Befund aussieht
  const screen = canvasScreen(AW, AH);
  screen.tex.generateMipmaps = true;
  screen.tex.minFilter = THREE.LinearMipmapLinearFilter;
  screen.tex.anisotropy = 8;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 1.35), new THREE.MeshBasicMaterial({ map: screen.tex, color: new THREE.Color(0.85, 0.85, 0.85), toneMapped: false }));
  panel.position.set(RX, 2.8, RZ + 0.795);
  const frame = mesh(box(2.24, 1.43, 0.05), mats.blackMetal);
  frame.position.set(RX, 2.8, RZ + 0.765);
  root.add(panel, frame);
  // Hausschrift von Befund; bis sie da ist, steht der Text in IBM Plex Sans
  void new FontFace('Outfit', 'url(/schrift/outfit.woff2)', { weight: '100 900' }).load().then((f) => { document.fonts.add(f); sync(); }).catch(() => undefined);
  let sampleBox: HTMLElement | null = null;
  let area: HTMLTextAreaElement | null = null;
  let listEl: HTMLOListElement | null = null;
  let warnEl: HTMLElement | null = null;
  let undoBtn: HTMLButtonElement | null = null;
  let notesEl: HTMLElement | null = null;
  /** Hinweis, dass ein anderer Tab den Bestand geändert hat; bleibt stehen, bis hier wieder gesichert wird */
  let conflictEl: HTMLElement | null = null;
  let conflictNote = false;
  let stateEl: HTMLElement | null = null;
  let diffEl: HTMLElement | null = null;
  let diffHead: HTMLElement | null = null;
  /** null = noch nichts gesichert, true = dauerhaft im Browser, false = nur in dieser Sitzung */
  let durable: boolean | null = null;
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

  // ---------- Speicher ----------
  // Bestand, Revision und Rückholbestand liegen in einem Datensatz in IndexedDB (befund-db.ts). Jede Änderung ist eine
  // Transaktion, die nur schreibt, wenn die Datenbank noch die Revision hat, aus der die Änderung vorbereitet wurde.
  // Operationen dieser Seite laufen zusätzlich nacheinander, damit sich zwei Klicks nicht überholen.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => { const p = queue.then(fn, fn); queue = p.catch(() => undefined); return p; };
  const CONFLICT = 'In einem anderen Tab wurden die Versionen geändert. Nichts wurde überschrieben; hier steht jetzt der gespeicherte Stand. Dein Entwurf ist unverändert.';
  let channel: BroadcastChannel | null = null;
  try { channel = new BroadcastChannel(DB_NAME); } catch { /* ältere Browser: Abgleich beim Zurückkehren in den Tab */ }

  /** Der Hinweis erscheint kurz als Einblendung und bleibt im Panel stehen: Eine Einblendung von drei Sekunden ist für ein Ereignis, das die eigenen Daten betrifft, zu flüchtig */
  const announceConflict = () => { conflictNote = true; env.toast(CONFLICT); sync(); };
  /** Einen gelesenen Stand anzeigen. Der Entwurf im Textfeld bleibt, ausser es stand noch nichts Eigenes darin. */
  const adopt = (r: ReadResult) => {
    const untouched = !!area && (area.value === PLACEHOLDER || area.value === (versions.find((v) => v.id === selected)?.content ?? PLACEHOLDER));
    if (r.kind === 'damaged') {
      damaged = { raw: r.raw, error: r.error };
      versions = []; hasUndo = false; revision = 0;
    } else {
      damaged = null;
      revision = r.state.revision;
      hasUndo = r.state.undo !== null;
      versions = r.state.versions.map((v) => ({ ...v }));
    }
    if (!versions.some((v) => v.id === selected)) selected = versions.at(-1)?.id ?? null;
    durable = versions.length ? true : null;
    if (area && untouched) { area.value = versions.find((v) => v.id === selected)?.content ?? PLACEHOLDER; }
    sync();
    void verifyLoaded();
  };
  /** Hat ein anderer Tab geschrieben? Dann dessen Stand zeigen. */
  const refresh = () => serial(async () => {
    if (!db) return;
    let r: ReadResult;
    try { r = await db.read(); } catch { return; }
    const changed = r.kind === 'damaged' ? damaged?.raw !== r.raw : damaged !== null || r.state.revision !== revision;
    if (!changed) return;
    adopt(r);
    announceConflict();
  });
  channel?.addEventListener('message', () => { void refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });

  /**
   * Führt eine Änderung aus. `base` ist die Revision, aus der sie vorbereitet wurde; der Aufrufer liest sie, BEVOR er
   * rechnet oder wartet. So schreibt ein inzwischen veralteter Bestand nie über einen neueren.
   * @returns 'saved' dauerhaft, 'session' nur für diese Sitzung (keine Datenbank), 'conflict' oder 'failed' (nichts geändert)
   */
  const persist = async (base: number, change: Change): Promise<'saved' | 'session' | 'conflict' | 'failed'> => {
    if (!db) {
      if (base !== revision) { announceConflict(); return 'conflict'; }
      if (change.type === 'restore-undo') {
        if (!sessionUndo) return 'failed';
        [versions, sessionUndo] = [sessionUndo, versions.length ? versions : null];
      } else {
        if (change.undo === 'capture' && versions.length) sessionUndo = versions;
        versions = change.versions.map((v) => ({ ...v }));
      }
      revision++;
      hasUndo = sessionUndo !== null;
      return 'session';
    }
    let overwrite = false;
    if (damaged) {
      if (!confirm(`Der gespeicherte Datensatz ist nicht lesbar (${damaged.error}). Beim Sichern wird er in der Datenbank unter einem eigenen Schlüssel aufbewahrt und durch den neuen Bestand ersetzt. Fortfahren?`)) return 'failed';
      overwrite = true;
    }
    const r = await db.commit(base, change, overwrite);
    if (r.status === 'saved') {
      damaged = null;
      revision = r.state.revision;
      hasUndo = r.state.undo !== null;
      versions = r.state.versions.map((v) => ({ ...v }));
      channel?.postMessage(revision);
      conflictNote = false;
      return 'saved';
    }
    if (r.status === 'conflict') {
      // Bei einem unlesbaren Datensatz ohne Auftrag zum Ersetzen meldet die Datenbank ebenfalls «conflict»
      adopt(r.current);
      announceConflict();
      return 'conflict';
    }
    env.toast(`Nicht gespeichert (${r.error}). Der gespeicherte Bestand ist unverändert.`);
    return 'failed';
  };

  /** Geprüfte Daten zu Versionen machen: Prüfsummen nachrechnen und mit denen aus den Daten vergleichen */
  const build = async (res: Extract<Checked, { ok: true }>) => {
    const actual = await Promise.all(res.versions.map((v) => sha256(v.content)));
    // Nur das alte Format ohne Hülle darf Versionen ohne Prüfsumme enthalten
    const { mismatched, missing } = verifyHashes(res.hashes, actual, !res.legacy);
    return { mismatched, missing, list: res.versions.map((v, i): Version => ({ id: crypto.randomUUID(), at: v.at, hash: actual[i], content: v.content })) };
  };
  /**
   * Gezeigte Versionen nachrechnen. Passt die gespeicherte Prüfsumme nicht zum Inhalt oder fehlt sie, bleibt sie
   * stehen, wie sie ist, und die Version wird markiert: Der Befund soll sichtbar bleiben, nicht still repariert werden.
   */
  const verifyLoaded = async () => {
    const list = versions;
    const actual = await Promise.all(list.map((v) => sha256(v.content)));
    const { mismatched } = verifyHashes(list.map((v) => v.hash || null), actual, true);
    list.forEach((v, i) => { v.tampered = mismatched.includes(i); });
    if (list === versions) sync();
  };

  /** Öffnet die Datenbank, übernimmt einmalig den Bestand aus dem früheren Speicher und zeigt den Stand */
  const init = async () => {
    const legacy = { read: readString, write: (k: string, v: string) => write(k, v), remove: (k: string) => { try { localStorage.removeItem(k); return true; } catch { return false; } } };
    try {
      db = await openDb(indexedDB);
    } catch {
      db = null;
      storageNote = 'Dieser Browser stellt hier keine Datenbank bereit (zum Beispiel im privaten Fenster). Versionen gelten deshalb nur für diese Sitzung.';
      // Bestand aus dem früheren Speicher wenigstens anzeigen; er bleibt dort unverändert liegen
      const raw = readString(LEGACY_KEY);
      let parsed: unknown = null;
      try { parsed = raw === null ? null : JSON.parse(raw); } catch { /* unten als ungültig behandelt */ }
      const res = raw === null ? null : checkVersions(parsed);
      if (res?.ok) versions = res.versions.map((v, i) => ({ id: res.ids[i] ?? crypto.randomUUID(), at: v.at, hash: res.hashes[i] ?? '', content: v.content }));
      selected = versions.at(-1)?.id ?? null;
      durable = versions.length ? false : null;
      sync();
      void verifyLoaded();
      return;
    }
    const m = await migrateLegacy(db, legacy, sha256, () => crypto.randomUUID());
    if (m.status === 'migrated') storageNote = `Die ${m.count} Versionen aus dem früheren Speicher dieser Seite wurden in die Datenbank übernommen. Eine unveränderte Kopie liegt im Browser unter «${LEGACY_BACKUP_KEY}».`;
    else if (m.status === 'migrated-kept-legacy') storageNote = `Die ${m.count} Versionen aus dem früheren Speicher wurden in die Datenbank übernommen. Die alten Daten bleiben zusätzlich an ihrem Platz, weil sich keine Kopie anlegen liess.`;
    else if (m.status === 'damaged') { storageNote = `Im früheren Speicher dieser Seite liegen ungültige Versionen (${m.error}). Sie wurden nicht übernommen und bleiben dort unverändert.`; downloads.push({ label: 'Daten aus dem früheren Speicher herunterladen', name: 'nexus-befund-alter-speicher.txt', raw: m.raw }); }
    else if (m.status === 'left') { storageNote = 'Im früheren Speicher dieser Seite liegen noch Versionen. Die Datenbank hat bereits einen eigenen Bestand; die alten Daten wurden deshalb nicht gemischt und bleiben unverändert.'; downloads.push({ label: 'Daten aus dem früheren Speicher herunterladen', name: 'nexus-befund-alter-speicher.json', raw: m.raw }); }
    else if (m.status === 'failed') storageNote = `Die Versionen aus dem früheren Speicher liessen sich nicht übernehmen (${m.error}). Sie bleiben dort unverändert.`;
    adopt(await db.read());
  };
  /** Erst wenn der Speicher gelesen ist, dürfen Änderungen laufen: Alles hängt sich hinter init() in die Reihe */
  void serial(init).catch((e) => { console.warn('Befund-Speicher nicht lesbar', e); storageNote = 'Der Speicher liess sich nicht lesen. Versionen gelten nur für diese Sitzung.'; db = null; sync(); });

  const stored = (v: Version): StoredVersion => ({ id: v.id, at: v.at, hash: v.hash, content: v.content });
  const download = (raw: string, name: string, type: string) => {
    const url = URL.createObjectURL(new Blob([raw], { type }));
    const a = el('a'); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  /** Hinweise zum Speicher und Daten, die nicht übernommen wurden */
  const renderNotes = () => {
    if (!notesEl) return;
    notesEl.replaceChildren();
    if (damaged) {
      const raw = damaged.raw;
      note(notesEl, `Der gespeicherte Datensatz ist nicht lesbar (${damaged.error}). Er bleibt unverändert in der Datenbank, bis du einen neuen Bestand sicherst; dann wird er dort aufbewahrt.`);
      button(row(notesEl), 'Unlesbaren Datensatz herunterladen', () => download(raw, 'nexus-befund-unlesbar.json', 'application/json'));
    }
    if (storageNote) note(notesEl, storageNote);
    for (const d of downloads) button(row(notesEl), d.label, () => download(d.raw, d.name, 'text/plain'));
  };
  const sync = () => {
    const now = onShow();
    drawArchive(screen.ctx, now.items, now.index, !now.own);
    screen.tex.needsUpdate = true;
    if (sampleBox) sampleBox.hidden = now.own;
    plates.forEach((p, i) => {
      p.mesh.visible = i < now.items.length;
      const edge = p.mesh.getObjectByName('edge') as THREE.Mesh;
      edge.material = i === now.index ? edgeOn : edgeOff;
    });
    drawPlaque(now.items[now.index] ?? null, now.index, now.own);
    updateState();
    if (undoBtn) undoBtn.hidden = !hasUndo;
    if (conflictEl) { conflictEl.hidden = !conflictNote; conflictEl.textContent = conflictNote ? CONFLICT : ''; }
    renderNotes();
    if (warnEl) {
      const bad = versions.filter((v) => v.tampered).length;
      warnEl.hidden = bad === 0;
      warnEl.textContent = bad ? `Bei ${bad} von ${versions.length} Versionen fehlt die gespeicherte Prüfsumme oder sie passt nicht zum Inhalt. Der Speicher wurde ausserhalb dieser Seite verändert oder ist beschädigt. Der Inhalt steht hier so, wie er gespeichert ist.` : '';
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
      if (v.tampered) { const w = el('strong', 'item-warn', v.hash ? ' · Prüfsumme passt nicht zum Inhalt' : ' · Prüfsumme fehlt'); info.append(w); }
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

  const savedText = (r: 'saved' | 'session', what: string) => (r === 'saved' ? `${what} (lokal in diesem Browser)` : `${what}, aber nur für diese Sitzung: Der Browser stellt hier keine Datenbank bereit.`);
  const saveVersion = async () => {
    // Ausgangsstand festhalten, bevor gerechnet wird
    const base = revision, from = versions;
    const content = area?.value ?? '';
    if (utf8Bytes(content) > LIMITS.contentBytes) { env.toast(`Zu gross: höchstens ${LIMITS.contentBytes / 1024} KiB pro Version.`); return; }
    const hash = await sha256(content);
    if (from.at(-1)?.hash === hash) { env.toast('Keine Änderung seit der letzten Version'); return; }
    const added: Version = { id: crypto.randomUUID(), at: Date.now(), hash, content };
    const next: Version[] = [...from, added];
    const drop = next.length > MAX;
    if (drop) {
      // Die älteste Version fällt nie still weg: Rückfrage, und der bisherige Bestand bleibt in derselben Transaktion als Rückholbestand erhalten
      const old = next[0];
      if (!confirm(`Es sind schon ${MAX} Versionen gesichert. Für die neue wird die älteste entfernt (v1 vom ${new Date(old.at).toLocaleString('de-CH')}, ${old.content.length} Zeichen). Der bisherige Bestand lässt sich danach einmal über «Vorigen Bestand zurückholen» wiederherstellen. Älteste entfernen und sichern?`)) return;
      next.shift();
    }
    // Jeder Bestand muss als Export wieder importierbar bleiben
    if (!fitsExport(next)) { env.toast('Nicht gesichert: Der Gesamtbestand würde das Export-Limit von 1 MiB überschreiten.'); return; }
    const r = await persist(base, { type: 'replace', versions: next.map(stored), undo: drop ? 'capture' : 'keep', reason: 'limit' });
    if (r === 'conflict' || r === 'failed') return;
    durable = r === 'saved';
    selected = added.id;
    env.toast(savedText(r, 'Version gesichert'));
    sync();
    void verifyLoaded();
  };
  const clearAll = async () => {
    const base = revision, count = versions.length;
    if (!count) { env.toast('Es sind keine Versionen gesichert.'); return; }
    if (!confirm(`Alle ${count} gesicherten Versionen löschen? Der Bestand lässt sich danach einmal über «Vorigen Bestand zurückholen» wiederherstellen.`)) return;
    const r = await persist(base, { type: 'replace', versions: [], undo: 'capture', reason: 'clear' });
    if (r === 'conflict' || r === 'failed') return;
    selected = null; durable = null;
    env.toast(`${count} Versionen gelöscht.`);
    sync();
  };
  const importFile = async (f: File) => {
    const base = revision, before = versions.length;
    // Grösse prüfen, bevor die Datei gelesen wird
    if (f.size > LIMITS.fileBytes) { env.toast(`Datei zu gross (${(f.size / 1024 / 1024).toFixed(1)} MiB); erlaubt ist höchstens 1 MiB. Bestehende Versionen bleiben unverändert.`); return; }
    let parsed: unknown;
    try { parsed = JSON.parse(await f.text()); } catch { env.toast('Die Datei ist kein gültiges JSON. Bestehende Versionen bleiben unverändert.'); return; }
    const res = checkVersions(parsed);
    if (!res.ok) { env.toast(`${res.error} Bestehende Versionen bleiben unverändert.`); return; }
    // Erst den vollständigen neuen Bestand vorbereiten und die Prüfsummen der Datei gegen den Inhalt prüfen
    const { list: next, mismatched, missing } = await build(res);
    if (mismatched.length) {
      const which = mismatched.map((k) => k + 1).join(', ');
      if (!confirm(`Bei ${mismatched.length} von ${next.length} Versionen fehlt die Prüfsumme oder sie passt nicht zum Inhalt (Version ${which}). Die Datei wurde nach dem Export verändert oder ist beschädigt. Trotzdem importieren? Die Prüfsummen werden dann aus dem jetzigen Inhalt neu berechnet.`)) {
        env.toast('Nicht importiert: Inhalt und Prüfsumme passen nicht zusammen. Bestehende Versionen bleiben unverändert.');
        return;
      }
    } else if (missing.length) {
      if (!confirm(`Diese Datei ist im alten Format ohne Prüfsummen (${missing.length} von ${next.length} Versionen). Ob sie seit dem Export verändert wurde, lässt sich nicht prüfen. Trotzdem importieren?`)) {
        env.toast('Nicht importiert. Bestehende Versionen bleiben unverändert.');
        return;
      }
    }
    // Der übernommene Bestand muss als eigener Export wieder importierbar sein (Prüfsummen und Hülle machen ihn grösser)
    if (!fitsExport(next)) { env.toast('Nicht importiert: Mit Prüfsummen würde der Bestand das Export-Limit von 1 MiB überschreiten. Bestehende Versionen bleiben unverändert.'); return; }
    if (before && !confirm(`Der Import ersetzt deine ${before} gesicherten Versionen durch ${next.length} aus der Datei. Der bisherige Bestand lässt sich danach einmal über «Vorigen Bestand zurückholen» wiederherstellen. Fortfahren?`)) return;
    // Ersetzen und Aufbewahren des bisherigen Bestands geschehen in einer Transaktion
    const r = await persist(base, { type: 'replace', versions: next.map(stored), undo: 'capture', reason: 'import' });
    if (r === 'conflict' || r === 'failed') return;
    durable = versions.length ? r === 'saved' : null;
    selected = versions.at(-1)?.id ?? null;
    if (area) { area.value = versions.at(-1)?.content ?? ''; area.dispatchEvent(new Event('input')); }
    env.toast(savedText(r, `${versions.length} Versionen importiert`));
    sync();
    void verifyLoaded();
  };
  const restoreUndo = async () => {
    const base = revision;
    if (!hasUndo) { env.toast('Es gibt keinen aufbewahrten Bestand.'); return; }
    if (versions.length && !confirm(`Den Bestand von vor der letzten Ersetzung zurückholen? Der jetzige Bestand (${versions.length} Versionen) wird dafür aufbewahrt und lässt sich genauso zurückholen.`)) return;
    const r = await persist(base, { type: 'restore-undo' });
    if (r === 'conflict' || r === 'failed') return;
    durable = versions.length ? r === 'saved' : null;
    selected = versions.at(-1)?.id ?? null;
    env.toast(`${versions.length} Versionen zurückgeholt.`);
    sync();
    void verifyLoaded();
  };

  /** Zeile des Bildschirms unter dem Zeiger */
  const rowAt = (ray: THREE.Raycaster): number | null => {
    const uv = ray.intersectObject(panel)[0]?.uv, { items, index } = onShow();
    return uv ? hitRow(uv.x * AW, (1 - uv.y) * AH, items.length, index) : null;
  };
  // Das Handrad der Tresortür sichert den Text aus dem Panel und dreht sich dabei weiter
  const spots = touchSpots(root, vault ? [{ at: [VX, VY, -10.6], size: [2.2, 2.2, 0.6], act: () => { if (area?.isConnected) void serial(saveVersion); } }] : []);

  return {
    project,
    root,
    accent: '#bfe6ff',
    tap: 'Klick aufs Handrad sichert eine Version',
    hover: (ray) => rowAt(ray) !== null || spots.hover(ray),
    focus: new THREE.Vector3(0, 2.05, -6.8),
    // Näher am Gestell: Aus der Türöffnung wirkte das Exponat klein und verloren
    view: new THREE.Vector3(2.4, 1.9, -0.3),
    light: light([0.6, 6.9, -3.8], [0, 1.4, -6.6], 0xf1f6ff, 300, 0.62),
    update(dt) {
      if (wheel) wheel.rotation.z = damp(wheel.rotation.z, -onShow().items.length * 0.9, 1.5, dt);
      const { index } = onShow();
      plates.forEach((p, i) => {
        const on = i === index;
        p.out = damp(p.out, on ? 1 : 0, 5, dt);
        p.mesh.position.z = RZ + p.out * 0.9;
      });
    },
    showPoint(key) {
      if (key !== 'example' && key !== 'versions') return;
      if (area?.isConnected) applyPoint(key); else pendingPoint = key;
    },
    pointer(ray, type) {
      const i = type === 'down' ? rowAt(ray) : null;
      if (i === null) return spots.pointer(ray, type);
      choose(i);
      return true;
    },
    buildControls(host) {
      sampleBox = el('div');
      segmented(sampleBox, 'Beispiele im Gestell', SAMPLES.map((_, i) => ({ value: String(i), label: `Fassung ${i + 1}` })), String(sample), (v) => choose(Number(v)));
      note(sampleBox, 'Der Bildschirm zeigt, was sich von Fassung zu Fassung geändert hat. Sobald du selbst eine Version sicherst, stehen hier deine eigenen.');
      host.append(sampleBox);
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
      button(r, 'Alle löschen', () => { void serial(clearAll); });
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
      file.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; if (f) void serial(() => importFile(f)); });
      button(io, 'Importieren', () => file.click());
      io.append(file);
      undoBtn = button(row(host), 'Vorigen Bestand zurückholen', () => { void serial(restoreUndo); });
      undoBtn.hidden = !hasUndo;
      const cg = group(host, 'Vergleich');
      diffHead = cg.querySelector('.ctl-label');
      diffEl = el('div', 'diff');
      diffEl.setAttribute('aria-label', 'Unterschiede zwischen gewählter Version und Entwurf');
      cg.append(diffEl);
      const vg = group(host, 'Gesicherte Versionen');
      conflictEl = el('p', 'ctl-warn ctl-conflict');
      conflictEl.setAttribute('role', 'status');
      conflictEl.hidden = true;
      vg.append(conflictEl);
      warnEl = el('p', 'ctl-warn ctl-integrity');
      warnEl.setAttribute('role', 'status');
      warnEl.hidden = true;
      vg.append(warnEl);
      listEl = list(host, 'ctl-items');
      notesEl = el('div', 'ctl-notes');
      host.append(notesEl);
      if (pendingPoint) { const k = pendingPoint; pendingPoint = null; applyPoint(k); }
      note(host, 'Jede Version bekommt eine SHA-256-Prüfsumme und wird lokal in deinem Browser gespeichert. Die Prüfsumme verschlüsselt nichts und belegt keine Urheberschaft. Befund selbst nutzt Firebase, mit dem diese Demo nicht verbunden ist.');
      sync();
    }
  };
}
