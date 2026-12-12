// Einstieg: Startmenü, Qualitätswahl, Spielstand laden oder neue Insel erzeugen.
import { Game, type Quality } from './game/game.ts';
import { parseSave, SAVE_KEY } from './logic/save.ts';
import { settings, saveSettings, type Settings } from './game/settings.ts';

const QUALITY_KEY = 'wildkamm.quality';
const $ = (id: string) => document.getElementById(id)!;

function defaultQuality(): Quality {
  const stored = localStorage.getItem(QUALITY_KEY);
  if (stored === 'niedrig' || stored === 'hoch' || stored === 'ultra') return stored;
  // Vorsichtig starten: schwache oder mobile Geräte auf Niedrig
  const weak = (navigator.hardwareConcurrency ?? 4) <= 4 || matchMedia('(pointer: coarse)').matches;
  return weak ? 'niedrig' : 'hoch';
}

function webgl2(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

const quality = $('quality') as HTMLSelectElement;
quality.value = defaultQuality();
quality.onchange = () => {
  localStorage.setItem(QUALITY_KEY, quality.value);
  // Die Grafikstufe bestimmt Schatten und Dichte der Welt: Menü mit der neuen Stufe neu aufbauen
  location.reload();
};

/** Regler für Maus, Sicht und Ton (im Start- und im Pausenmenü) */
function settingsUi(host: Element): void {
  const box = document.createElement('div');
  box.className = 'settings';
  const range = (key: keyof Settings, label: string, min: number, max: number, step: number, fmt: (v: number) => string) => {
    const l = document.createElement('label');
    l.textContent = label;
    const i = document.createElement('input');
    i.type = 'range';
    i.min = String(min);
    i.max = String(max);
    i.step = String(step);
    i.value = String(settings[key]);
    const o = document.createElement('output');
    o.textContent = fmt(Number(i.value));
    i.oninput = () => {
      (settings[key] as number) = Number(i.value);
      o.textContent = fmt(Number(i.value));
      saveSettings();
      syncAll();
    };
    i.dataset.key = key;
    box.append(l, i, o);
  };
  const check = (key: keyof Settings, label: string) => {
    const l = document.createElement('label');
    l.textContent = label;
    const i = document.createElement('input');
    i.type = 'checkbox';
    i.checked = settings[key] as boolean;
    i.dataset.key = key;
    i.onchange = () => {
      (settings[key] as boolean) = i.checked;
      saveSettings();
      syncAll();
    };
    box.append(l, i, document.createElement('span'));
  };
  // Ansicht: zwei Knöpfe nebeneinander, wirkt sofort im laufenden Spiel
  const views = document.createElement('div');
  views.className = 'seg';
  const vl = document.createElement('label');
  vl.textContent = 'Ansicht';
  const name = `view-${Math.random().toString(36).slice(2, 7)}`;
  for (const [val, text] of [['third', '3. Person'], ['first', '1. Person']] as const) {
    const opt = document.createElement('label');
    const i = document.createElement('input');
    i.type = 'radio';
    i.name = name;
    i.value = val;
    i.dataset.key = 'view';
    i.checked = settings.view === val;
    i.onchange = () => {
      if (!i.checked) return;
      if (game) game.setView(val, false);
      else {
        settings.view = val;
        saveSettings();
      }
      syncAll();
    };
    opt.append(i, document.createTextNode(text));
    views.append(opt);
  }
  box.append(vl, views, document.createElement('span'));
  range('sens', 'Mausempfindlichkeit', 0.3, 2.5, 0.05, (v) => `${Math.round(v * 100)} %`);
  range('fov', 'Sichtfeld', 55, 100, 1, (v) => `${v}°`);
  range('volume', 'Lautstärke', 0, 1, 0.05, (v) => `${Math.round(v * 100)} %`);
  range('music', 'Musik', 0, 1, 0.05, (v) => `${Math.round(v * 100)} %`);
  check('invertY', 'Maus umkehren (oben/unten)');
  check('fps', 'Bilder pro Sekunde zeigen');
  host.append(box);
}
/** Beide Einstellungs-Blöcke zeigen dieselben Werte */
function syncAll(): void {
  for (const el of document.querySelectorAll<HTMLInputElement>('.settings input')) {
    const k = el.dataset.key as keyof Settings;
    if (el.type === 'radio') el.checked = el.value === settings[k];
    else if (el.type === 'checkbox') el.checked = settings[k] as boolean;
    else {
      el.value = String(settings[k]);
      (el.nextElementSibling as HTMLOutputElement).textContent = (el.previousElementSibling as HTMLElement).textContent?.startsWith('Sicht') ? `${settings[k]}°` : `${Math.round((settings[k] as number) * 100)} %`;
    }
  }
}
for (const slot of document.querySelectorAll('.settings-slot')) settingsUi(slot);

const existing = parseSave(localStorage.getItem(SAVE_KEY));
if (existing) {
  $('btn-continue').hidden = false;
  $('start-note').textContent = `Gespeichert: Tag ${existing.day}, Insel ${existing.seed}.`;
}
if (matchMedia('(pointer: coarse)').matches) $('start-note').textContent += ' WILDKAMM ist für Tastatur und Maus gebaut.';

let game: Game | null = null;
/** Mit welchem Stand das Menü-Spiel gebaut wurde */
let menuFromSave = false;
const FRESH_KEY = 'wildkamm.fresh';

function chooseSeed(save: typeof existing): number {
  // ?insel=1234 erzeugt immer dieselbe Insel (zum Teilen und für Tests)
  const fixed = Number(new URLSearchParams(location.search).get('insel'));
  return save?.seed ?? (Number.isInteger(fixed) && fixed > 0 ? fixed : Math.floor(Math.random() * 1e6));
}

/** Insel im Hintergrund des Hauptmenüs aufbauen; «Weiterspielen» oder «Neue Insel» übernehmen sie dann direkt */
function buildMenu(fromSave: boolean): void {
  if (!webgl2()) return;
  menuFromSave = fromSave;
  const save = fromSave ? existing : null;
  game = new Game($('gl') as HTMLCanvasElement, chooseSeed(save), quality.value as Quality, save);
  game.menu = true;
  game.start();
  (window as unknown as { wildkamm: Game }).wildkamm = game;
}

async function begin(fromSave: boolean): Promise<void> {
  if (!webgl2()) {
    $('start-note').textContent = 'Dein Browser bietet kein WebGL 2 an. WILDKAMM braucht es für die 3D-Welt.';
    return;
  }
  if (!game || menuFromSave !== fromSave) {
    // Andere Insel gewünscht als die im Menü: frisch laden und gleich starten
    if (game && !fromSave) {
      sessionStorage.setItem(FRESH_KEY, '1');
      location.reload();
      return;
    }
    $('start-note').textContent = 'Baue die Insel …';
    await new Promise((r) => setTimeout(r, 30));
    game?.stop();
    buildMenu(fromSave);
  }
  if (!game) return;
  $('start').hidden = true;
  $('hud').hidden = false;
  game.menu = false;
  game.lock();
  if (!fromSave) game.save(true);
}

// Menü-Insel: der Spielstand, falls vorhanden, sonst eine neue Insel
const fresh = sessionStorage.getItem(FRESH_KEY) === '1';
sessionStorage.removeItem(FRESH_KEY);
const startNote = $('start-note').textContent;
$('start-note').textContent = 'Baue die Insel …';
setTimeout(() => {
  if (!game) buildMenu(!!existing && !fresh);
  $('start-note').textContent = startNote;
  if (fresh) void begin(false);
}, 30);

$('btn-continue').onclick = () => void begin(true);
// Mit vorhandenem Spielstand braucht «Neue Insel» einen zweiten Klick, damit nichts versehentlich verloren geht
let armed = false;
$('btn-new').onclick = () => {
  if (existing && !armed) {
    armed = true;
    $('btn-new').textContent = 'Wirklich? Spielstand wird ersetzt';
    return;
  }
  void begin(false);
};
$('btn-resume').onclick = () => game?.pause(false);
$('btn-save').onclick = () => game?.save();
$('btn-menu').onclick = () => {
  game?.save(true);
  location.reload();
};
$('btn-respawn').onclick = () => game?.respawn();
