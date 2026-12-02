// Einstieg. Klein gehalten: Die 2D-Übersicht steht schon als HTML in der Seite,
// die 3D-Ausstellung (Three.js) wird erst geladen, wenn sie gebraucht wird.
import './styles.css';
import { PROJECTS } from './data/projects';
import { TIERS, type QualityMode } from './core/quality';
import { readString, write } from './core/storage';
import { UI, type QualityChoice } from './ui/ui';
import type { Engine } from './engine';

type View = 'lite' | '3d';

const html = document.documentElement;
const canvas = document.getElementById('gl') as HTMLCanvasElement;
const uiHost = document.getElementById('ui')!;
const lite = document.getElementById('lite')!;
const lite3dBtn = lite.querySelector<HTMLButtonElement>('.lite-3d');
const lite3dNote = document.getElementById('lite-3d-note');

const storedQuality = readString('nexus.quality');
const qualityMode: QualityMode = storedQuality === 'auto' || (TIERS as string[]).includes(storedQuality ?? '') ? (storedQuality as QualityMode) : 'auto';
const storedMotion = readString('nexus.motion');
let reducedMotion = storedMotion ? storedMotion === 'reduced' : matchMedia('(prefers-reduced-motion: reduce)').matches;
// Erstbesuch und alle ohne gespeicherte 3D-Wahl landen in der 2D-Ansicht; 3D ist eine bewusste Auswahl
let view: View = readString('nexus.view') === '3d' ? '3d' : 'lite';
let engine: Engine | null = null;
let enginePromise: Promise<Engine | null> | null = null;
let threeDFailed = false;

const rawHash = (): string => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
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
  goTo: (i) => engine?.goTo(i),
  back: () => engine?.back(),
  quality: (m: QualityChoice) => {
    if (m === 'lite') { ui.setQualityChoice(qualityModeNow()); showLite(); return; }
    engine?.setQuality(m);
  },
  sound: () => engine?.sound() ?? false,
  compare: (a, b, onStep) => engine?.compare([a, b], onStep) ?? Promise.resolve([]),
  measureRoute: (seconds, onProgress) => engine?.measureRoute(seconds, onProgress) ?? Promise.resolve(null),
  diagnose: (onStep) => engine?.diagnose(onStep) ?? Promise.resolve(null),
  lite: () => showLite(),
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

function showLite(focusId: string | null = routeId(), persist = true) {
  setView('lite', persist);
  engine?.setActive(false);
  const target = (focusId && document.getElementById(focusId)) || lite.querySelector<HTMLElement>('.lite-title');
  if (focusId && target) target.scrollIntoView({ block: 'start' });
  else window.scrollTo(0, 0);
  target?.setAttribute('tabindex', '-1');
  target?.focus({ preventScroll: true });
}

function show3D(roomId: string | null) {
  if (threeDFailed) return;
  setView('3d');
  window.scrollTo(0, 0);
  if (!enginePromise) ui.loadingStarted();
  void loadEngine().then((e) => {
    if (!e || view !== '3d') return;
    e.setActive(true);
    if (roomId && rawHash() !== roomId) history.pushState(null, '', `#${roomId}`);
    // Direkt eintreten: das Intro ist hier kein zusätzlicher Pflichtschritt
    e.enter(roomId);
  });
}

function on3DFailed(reason: string, retryable: boolean) {
  ui.failed(reason);
  if (retryable) {
    // Netzwerk- oder Versionsfehler: erneut versuchen erlauben, nichts dauerhaft sperren
    enginePromise = null;
    if (lite3dNote) lite3dNote.textContent = `${reason} Die Projektansicht funktioniert weiter.`;
  } else {
    threeDFailed = true;
    if (lite3dBtn) lite3dBtn.disabled = true;
    if (lite3dNote) lite3dNote.textContent = `3D nicht verfügbar: ${reason}`;
    html.classList.add('no-3d');
  }
  // Nicht speichern: beim nächsten Besuch soll 3D erneut versucht werden
  showLite(routeId(), false);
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
        history.pushState(null, '', url);
      },
      onSuggestLite: () => ui.showNotice(
        'Die 3D-Ansicht läuft auf diesem Gerät auch auf Stufe Niedrig nur langsam. Die 2D-Ansicht zeigt dieselben Projekte ohne Grafiklast.',
        [{ label: 'Zur 2D-Ansicht', primary: true, run: () => showLite() }, { label: 'In 3D bleiben', run: () => {} }]
      ),
      onContextLost: () => ui.showNotice(
        'Die Grafikkarte hat die 3D-Szene verworfen. Das passiert bei knappem Grafikspeicher oder Treiberproblemen.',
        [{ label: 'Neu laden', primary: true, run: () => location.reload() }, { label: 'Zur 2D-Ansicht', run: () => showLite() }]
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
        on3DFailed('Die 3D-Dateien konnten nicht geladen werden. Vielleicht gibt es eine neuere Version der Seite oder keine Verbindung.', true);
        ui.showNotice('Die 3D-Dateien konnten nicht geladen werden. Neu laden holt die aktuelle Version; lokal gespeicherte Daten bleiben erhalten.', [
          { label: 'Seite neu laden', primary: true, run: () => location.reload() },
          { label: 'Weiter in 2D', run: () => {} }
        ]);
      } else {
        const webgl = err instanceof Error && /WebGL/i.test(err.message);
        on3DFailed(webgl ? 'Der Browser stellt kein WebGL 2 bereit.' : 'Die 3D-Szene konnte nicht gestartet werden.', false);
      }
      return null;
    });
  return enginePromise;
}

// ---------- 2D-Ansicht verdrahten ----------
lite3dBtn?.addEventListener('click', () => show3D(null));
lite.querySelectorAll<HTMLButtonElement>('.lite-open').forEach((b) => b.addEventListener('click', () => show3D(b.dataset.room ?? null)));

// ---------- Browser-Zurück und Direktlinks ----------
window.addEventListener('popstate', () => { if (view === '3d') engine?.route(routeId()); });

// Unbekannte Projektadresse: verständlicher Hinweis statt stiller Startseite
const unknownNote = document.getElementById('lite-unknown');
const checkUnknown = () => {
  const h = rawHash();
  const unknown = h !== '' && !routeId() && !document.getElementById(h);
  if (unknownNote) {
    unknownNote.hidden = !unknown;
    unknownNote.textContent = unknown ? `Kein Projekt mit der Adresse «#${h}» gefunden. Hier ist die Übersicht aller Projekte.` : '';
  }
};
window.addEventListener('hashchange', checkUnknown);
checkUnknown();

// ---------- Start ----------
// Wer 3D schon einmal gewählt hat, bekommt die Engine sofort; beim Erstbesuch lädt sie erst nach dem Klick.
// So belastet die Startseite schwache Geräte nicht, bevor jemand 3D ausdrücklich will.
if (view === '3d') void loadEngine();
