// Einstieg. Klein gehalten: Die 2D-Übersicht steht schon als HTML in der Seite,
// die 3D-Ausstellung (Three.js) wird erst geladen, wenn sie gebraucht wird.
// Schriften selbst gehostet: keine Anfrage an Google, die IP der Besucher bleibt hier.
import '@fontsource/ibm-plex-sans/latin-300.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './styles.css';
import { PROJECTS } from './data/projects';
import { TIERS, type QualityMode } from './core/quality';
import { readString, write } from './core/storage';
import { UI, type QualityChoice } from './ui/ui';
import type { Engine } from './engine';

type View = 'lite' | '3d';
/**
 * Was ein Eintrag im Browser-Verlauf über die Ansicht weiss. So führt «Zurück» aus dem 3D-Raum wieder in die
 * Projektbeschreibung, an dieselbe Lesestelle und auf den Knopf, der in den Raum geführt hat.
 */
interface NavState { view: View; y?: number; opener?: string | null; point?: string | null }
const navState = (s: unknown): NavState | null => {
  const v = (s as NavState | null)?.view;
  return v === 'lite' || v === '3d' ? (s as NavState) : null;
};

const html = document.documentElement;
const canvas = document.getElementById('gl') as HTMLCanvasElement;
const uiHost = document.getElementById('ui')!;
const lite = document.getElementById('lite')!;
const lite3dBtn = lite.querySelector<HTMLButtonElement>('.lite-3d');
const lite3dNote = document.getElementById('lite-3d-note');
const unknownNote = document.getElementById('lite-unknown');

const storedQuality = readString('nexus.quality');
const qualityMode: QualityMode = storedQuality === 'auto' || (TIERS as string[]).includes(storedQuality ?? '') ? (storedQuality as QualityMode) : 'auto';
const storedMotion = readString('nexus.motion');
let reducedMotion = storedMotion ? storedMotion === 'reduced' : matchMedia('(prefers-reduced-motion: reduce)').matches;
// index.html entscheidet vor dem ersten Zeichnen, auch für den direkten Link zur Projektübersicht.
let view: View = html.classList.contains('view-3d') ? '3d' : 'lite';
let engine: Engine | null = null;
let enginePromise: Promise<Engine | null> | null = null;
let threeDFailed = false;

const rawHash = (): string => {
  const fragment = location.hash.slice(1);
  try { return decodeURIComponent(fragment); } catch { return fragment; }
};
const routeId = (): string | null => {
  const id = rawHash();
  return PROJECTS.some((p) => p.id === id) ? id : null;
};

const ui = new UI(uiHost, {
  enter: () => {
    if (engine) { engine.enter(routeId()); return; }
    // Erstbesuch: erst jetzt Three.js laden und danach direkt eintreten
    write('nexus.view', '3d');
    ui.loadingStarted();
    void loadEngine().then((e) => e?.enter(routeId()));
  },
  guide: () => {
    if (engine) { engine.guide(); return; }
    write('nexus.view', '3d');
    ui.loadingStarted();
    void loadEngine().then((e) => e?.guide());
  },
  guideNext: () => engine?.guideNext(),
  guideStop: () => engine?.guideStop(),
  goTo: (i) => engine?.goTo(i),
  back: () => engine?.back(),
  quality: (m: QualityChoice) => {
    if (m === 'lite') { ui.setQualityChoice(qualityModeNow()); openDescription(); return; }
    engine?.setQuality(m);
  },
  sound: () => engine?.sound() ?? false,
  compare: (a, b, onStep) => engine?.compare([a, b], onStep) ?? Promise.resolve([]),
  measureRoute: (seconds, onProgress) => engine?.measureRoute(seconds, onProgress) ?? Promise.resolve(null),
  diagnose: (onStep) => engine?.diagnose(onStep) ?? Promise.resolve(null),
  lite: () => openDescription(),
  describe: () => openDescription(),
  motion: (reduced) => {
    reducedMotion = reduced;
    write('nexus.motion', reduced ? 'reduced' : 'normal');
    engine?.setReducedMotion(reduced);
  }
});
ui.setMotion(reducedMotion);
ui.setQualityChoice(qualityMode);

let currentQuality: QualityMode = qualityMode;
const qualityModeNow = () => currentQuality;

function setView(v: View, persist = true) {
  view = v;
  html.classList.toggle('view-lite', v === 'lite');
  html.classList.toggle('view-3d', v === '3d');
  if (persist) write('nexus.view', v);
}

function clear3DFailure() {
  if (lite3dNote) lite3dNote.textContent = '';
  for (const note of lite.querySelectorAll<HTMLElement>('[data-room-3d-note]')) {
    note.hidden = true;
    note.textContent = '';
  }
}

function showLite(focusId: string | null = routeId(), persist = true, restore: NavState | null = null) {
  ui.dismissNotice();
  clear3DFailure();
  setView('lite', persist);
  engine?.setActive(false);
  // pushState/replaceState ändern den Hash, lösen aber kein hashchange aus.
  checkUnknown();
  if (restore && typeof restore.y === 'number') {
    // Rückkehr über den Browser-Verlauf: dieselbe Lesestelle und der Knopf, der in den Raum geführt hat
    const y = restore.y;
    const opener = restore.opener
      ? [...lite.querySelectorAll<HTMLButtonElement>('.lite-open')].find((b) => b.dataset.room === restore.opener && (b.dataset.point ?? null) === (restore.point ?? null)) ?? null
      : lite3dBtn;
    // Ohne Gleiten: Die Seite soll sofort dort stehen, wo man sie verlassen hat
    const place = () => {
      window.scrollTo({ top: y, behavior: 'instant' });
      opener?.focus({ preventScroll: true });
      if (opener && document.activeElement === opener) return;
      // A permanent 3D failure hides or disables the original opener. Keep
      // keyboard focus in the same 2D project rather than losing it to <body>.
      const fallback = (restore.opener && document.getElementById(restore.opener))
        || lite.querySelector<HTMLElement>('.lite-title');
      fallback?.setAttribute('tabindex', '-1');
      fallback?.focus({ preventScroll: true });
    };
    place();
    // Der Browser stellt nach dem Ereignis noch seine eigene Position ein; danach gilt unsere
    requestAnimationFrame(place);
    return;
  }
  const target = (focusId && document.getElementById(focusId)) || lite.querySelector<HTMLElement>('.lite-title');
  if (focusId && target) target.scrollIntoView({ block: 'start' });
  else window.scrollTo(0, 0);
  target?.setAttribute('tabindex', '-1');
  target?.focus({ preventScroll: true });
}

function enter3DDestination(e: Engine, roomId: string | null, point: string | null = null) {
  e.enter(roomId);
  // enter(null) öffnet die Halle beim Kaltstart; bei einer bereits laufenden Szene
  // kann der zuletzt besuchte Raum noch aktiv sein.
  if (roomId === null) e.route(null);
  else if (point) e.showPoint(roomId, point);
}

function show3D(roomId: string | null, point: string | null = null) {
  if (threeDFailed) return;
  ui.dismissNotice();
  setView('3d');
  window.scrollTo(0, 0);
  if (!enginePromise) ui.loadingStarted();
  void loadEngine().then((e) => {
    if (!e || view !== '3d') return;
    e.setActive(true);
    // Direkt eintreten: das Intro ist hier kein zusätzlicher Pflichtschritt
    enter3DDestination(e, roomId, point);
  });
}

/** Aus der Projektansicht in die 3D-Ausstellung: Der Verlauf merkt sich, wo man gelesen hat */
function open3DFromLite(roomId: string | null, point: string | null = null) {
  if (threeDFailed) return;
  history.replaceState({ view: 'lite', y: window.scrollY, opener: roomId, point } satisfies NavState, '');
  const path = `${location.pathname}${location.search}`;
  history.pushState({ view: '3d', point } satisfies NavState, '', roomId ? `${path}#${roomId}` : path);
  show3D(roomId, point);
}

/** Aus der 3D-Ausstellung zur Beschreibung des aktuellen Projekts; «Zurück» führt wieder in den Raum */
function openDescription(id: string | null = routeId()) {
  history.pushState({ view: 'lite' } satisfies NavState, '', id ? `#${id}` : undefined);
  showLite(id);
}

function on3DFailed(reason: string, retryable: boolean) {
  ui.failed(reason);
  if (retryable) {
    enginePromise = null;
  } else {
    threeDFailed = true;
    if (lite3dBtn) lite3dBtn.disabled = true;
    html.classList.add('no-3d');
  }
  // A late failure must not pull focus away if the visitor went back to 2D.
  if (view !== '3d') return;

  const id = routeId();
  // Nicht speichern: beim nächsten Besuch soll 3D erneut versucht werden.
  history.replaceState({ view: 'lite' } satisfies NavState, '');
  showLite(id, false);
  const note = (id && document.getElementById(id)?.querySelector<HTMLElement>('[data-room-3d-note]')) || lite3dNote;
  if (note) {
    note.hidden = false;
    note.textContent = `${reason} Die Projektansicht funktioniert weiter.`;
    note.scrollIntoView({ block: 'nearest' });
    note.focus({ preventScroll: true });
  }
  if (retryable) {
    ui.showNotice(reason, [
      { label: 'Seite neu laden', primary: true, run: () => location.reload() },
      { label: 'Weiter in 2D', run: () => note?.focus({ preventScroll: true }) }
    ]);
  }
}

function loadEngine(): Promise<Engine | null> {
  enginePromise ??= import('./engine')
    .catch((err: unknown) => {
      // Der Engine-Chunk fehlt: meist ein alter Tab nach einem neuen Deployment oder kein Netz
      throw Object.assign(new Error(String(err)), { chunk: true });
    })
    .then((m) => m.startEngine({
      ui,
      canvas,
      qualityMode,
      reducedMotion,
      onQualityStored: (mode) => { currentQuality = mode; write('nexus.quality', mode); },
      onRoute: (id) => {
        const url = id ? `#${id}` : `${location.pathname}${location.search}`;
        history.pushState({ view: '3d' } satisfies NavState, '', url);
      },
      onSuggestLite: () => ui.showNotice(
        'Die 3D-Ansicht läuft auf diesem Gerät auch auf Stufe Niedrig nur langsam. Die 2D-Ansicht zeigt dieselben Projekte ohne Grafiklast.',
        [{ label: 'Zur 2D-Ansicht', primary: true, run: () => openDescription() }, { label: 'In 3D bleiben', run: () => {} }]
      ),
      onContextLost: () => ui.showNotice(
        'Die Grafikkarte hat die 3D-Szene verworfen. Das passiert bei knappem Grafikspeicher oder Treiberproblemen.',
        [{ label: 'Neu laden', primary: true, run: () => location.reload() }, { label: 'Zur 2D-Ansicht', run: () => openDescription() }]
      )
    }))
    .then((e) => {
      engine = e;
      const id = routeId();
      ui.ready(id ? PROJECTS.find((p) => p.id === id) ?? null : null);
      e.setActive(view === '3d');
      return e;
    })
    .catch((err: unknown) => {
      console.error(err);
      if ((err as { chunk?: boolean }).chunk) {
        on3DFailed('Die 3D-Dateien konnten nicht geladen werden. Prüfe die Verbindung und lade die Seite bei Bedarf neu.', true);
      } else {
        const webgl = err instanceof Error && /WebGL/i.test(err.message);
        on3DFailed(webgl ? 'Der Browser stellt kein WebGL 2 bereit.' : 'Die 3D-Szene konnte nicht gestartet werden.', false);
      }
      return null;
    });
  return enginePromise;
}

// ---------- 2D-Ansicht verdrahten ----------
lite3dBtn?.addEventListener('click', () => open3DFromLite(null));
lite.querySelectorAll<HTMLButtonElement>('.lite-open').forEach((b) => b.addEventListener('click', () => open3DFromLite(b.dataset.room ?? null, b.dataset.point ?? null)));

// ---------- Browser-Zurück und Direktlinks ----------
// Unbekannte Direktlinks brauchen die sichtbare Projektübersicht. Die
// gespeicherte 3D-Auswahl gilt beim nächsten normalen Aufruf weiterhin.
if (checkUnknown() && view === '3d') setView('lite', false);
// Der erste Eintrag bekommt die Ansicht, mit der die Seite startet (überlebt auch ein Neuladen)
history.replaceState({ ...(navState(history.state) ?? {}), view } satisfies NavState, '');
window.addEventListener('popstate', (e) => {
  const st = navState(e.state);
  // Einträge ohne Angabe stammen von Sprungmarken innerhalb der Projektansicht: Dort regelt der Browser alles selbst
  const want: View = st?.view ?? view;
  if (want === '3d' && !threeDFailed) {
    if (view !== '3d') {
      setView('3d');
      window.scrollTo(0, 0);
      if (!enginePromise) ui.loadingStarted();
    }
    void loadEngine().then((en) => {
      if (!en || view !== '3d') return;
      en.setActive(true);
      enter3DDestination(en, routeId(), typeof st?.point === 'string' ? st.point : null);
    });
  } else if (view === '3d' || st) {
    showLite(routeId(), true, st);
  }
});

// Unbekannte Projektadresse: verständlicher Hinweis statt stiller Startseite
function checkUnknown(): boolean {
  const h = rawHash();
  const unknown = h !== '' && !routeId() && !document.getElementById(h);
  if (unknownNote) {
    unknownNote.hidden = !unknown;
    unknownNote.textContent = unknown ? `Kein Projekt mit der Adresse «#${h}» gefunden. Hier ist die Übersicht aller Projekte.` : '';
  }
  return unknown;
}
window.addEventListener('hashchange', checkUnknown);

// ---------- Start ----------
// Wer 3D schon einmal gewählt hat, bekommt die Engine sofort; beim Erstbesuch lädt sie erst nach dem Klick.
// So belastet die Startseite schwache Geräte nicht, bevor jemand 3D ausdrücklich will.
if (view === '3d') void loadEngine();
