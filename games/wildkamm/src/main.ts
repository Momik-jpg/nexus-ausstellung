// Einstieg: Startmenü, Qualitätswahl, Spielstand laden oder neue Insel erzeugen.
import { Game, type Quality } from './game/game.ts';
import { parseSave, SAVE_KEY } from './logic/save.ts';
import { loadModels, CREATURE_MODELS, PROP_MODELS } from './game/assets.ts';

// Blender-Modelle sofort laden, während das Startmenü offen ist
const models = loadModels([...CREATURE_MODELS, ...PROP_MODELS]);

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
quality.onchange = () => localStorage.setItem(QUALITY_KEY, quality.value);

const existing = parseSave(localStorage.getItem(SAVE_KEY));
if (existing) {
  $('btn-continue').hidden = false;
  $('start-note').textContent = `Gespeichert: Tag ${existing.day}, Insel ${existing.seed}.`;
}
if (matchMedia('(pointer: coarse)').matches) $('start-note').textContent += ' WILDKAMM ist für Tastatur und Maus gebaut.';

let game: Game | null = null;

async function begin(fromSave: boolean): Promise<void> {
  if (!webgl2()) {
    $('start-note').textContent = 'Dein Browser bietet kein WebGL 2 an. WILDKAMM braucht es für die 3D-Welt.';
    return;
  }
  const save = fromSave ? existing : null;
  // ?insel=1234 erzeugt immer dieselbe Insel (zum Teilen und für Tests)
  const fixed = Number(new URLSearchParams(location.search).get('insel'));
  const seed = save?.seed ?? (Number.isInteger(fixed) && fixed > 0 ? fixed : Math.floor(Math.random() * 1e6));
  $('start-note').textContent = 'Lade Modelle …';
  await models;
  $('start').hidden = true;
  $('hud').hidden = false;
  game = new Game($('gl') as HTMLCanvasElement, seed, quality.value as Quality, save);
  game.start();
  game.lock();
  if (!fromSave) game.save(true);
  // Für Browser-Tests und Neugierige: das laufende Spiel in der Konsole
  (window as unknown as { wildkamm: Game }).wildkamm = game;
}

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
