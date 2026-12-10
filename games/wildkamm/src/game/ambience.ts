// Klangkulisse und Musik, ganz aus Web Audio erzeugt (keine Audiodateien):
// Meeresrauschen und Wind, Regen, Vögel am Tag, Grillen in der Nacht, und eine ruhige, eigene Flötenmusik
// über einem leisen Klangteppich. Die Melodie wird aus einer Fünftonleiter immer neu zusammengesetzt.
import { settings } from './settings.ts';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let envBus: GainNode | null = null;

interface Loop { gain: GainNode; filter: BiquadFilterNode }
let sea: Loop | null = null;
let wind: Loop | null = null;
let rainL: Loop | null = null;
let pad: { gains: GainNode[]; oscs: OscillatorNode[] } | null = null;

function setup(): AudioContext | null {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }
  try {
    ctx = new AudioContext();
  } catch {
    return null;
  }
  master = ctx.createGain();
  master.connect(ctx.destination);
  musicBus = ctx.createGain();
  musicBus.connect(master);
  envBus = ctx.createGain();
  envBus.connect(master);
  // Ein Rauschpuffer, mehrfach mit verschiedenen Filtern benutzt
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < len; i++) {
    // Leicht rosa gefärbtes Rauschen klingt natürlicher als weisses
    b = 0.97 * b + 0.03 * (Math.random() * 2 - 1);
    d[i] = (Math.random() * 2 - 1) * 0.5 + b * 4;
  }
  const loop = (type: BiquadFilterType, freq: number, q: number): Loop => {
    const src = ctx!.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const filter = ctx!.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx!.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(envBus!);
    src.start(ctx!.currentTime + Math.random());
    return { gain, filter };
  };
  sea = loop('lowpass', 500, 0.7);
  wind = loop('bandpass', 700, 0.6);
  rainL = loop('highpass', 2500, 0.5);
  // Klangteppich: drei leise, leicht verstimmte Töne
  const oscs: OscillatorNode[] = [];
  const gains: GainNode[] = [];
  for (const f of [110, 164.8, 220.5]) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.value = 0;
    o.connect(g).connect(musicBus);
    o.start();
    oscs.push(o);
    gains.push(g);
  }
  pad = { oscs, gains };
  return ctx;
}

/** Ein Flötenton: Sinus mit Vibrato, weichem Einsatz und etwas Atemgeräusch */
function flute(freq: number, at: number, dur: number, vol: number): void {
  const a = ctx!;
  const o = a.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq * 0.985, at);
  o.frequency.linearRampToValueAtTime(freq, at + 0.08);
  const vib = a.createOscillator();
  vib.frequency.value = 5.2;
  const vg = a.createGain();
  vg.gain.setValueAtTime(0, at);
  vg.gain.linearRampToValueAtTime(freq * 0.008, at + dur * 0.6);
  vib.connect(vg).connect(o.frequency);
  const over = a.createOscillator();
  over.type = 'triangle';
  over.frequency.value = freq * 2;
  const og = a.createGain();
  og.gain.value = 0.12;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.09);
  g.gain.setValueAtTime(vol, at + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g);
  over.connect(og).connect(g);
  // Hall des Arms: eine leise, verzögerte Wiederholung
  const dl = a.createDelay(1);
  dl.delayTime.value = 0.32;
  const fb = a.createGain();
  fb.gain.value = 0.28;
  g.connect(musicBus!);
  g.connect(dl).connect(fb).connect(dl);
  fb.connect(musicBus!);
  for (const n of [o, vib, over]) {
    n.start(at);
    n.stop(at + dur + 0.05);
  }
  setTimeout(() => fb.disconnect(), (at - a.currentTime + dur + 3) * 1000);
}

function chirp(at: number, base: number, vol: number): void {
  const a = ctx!;
  const n = 2 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) {
    const t = at + i * (0.09 + Math.random() * 0.05);
    const o = a.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(base * (1 + Math.random() * 0.2), t);
    o.frequency.exponentialRampToValueAtTime(base * (1.4 + Math.random() * 0.5), t + 0.06);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g).connect(envBus!);
    o.start(t);
    o.stop(t + 0.1);
  }
}

function cricket(at: number, vol: number): void {
  const a = ctx!;
  for (let i = 0; i < 3; i++) {
    const t = at + i * 0.11;
    const o = a.createOscillator();
    o.type = 'square';
    o.frequency.value = 4200 + Math.random() * 300;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(envBus!);
    o.start(t);
    o.stop(t + 0.06);
  }
}

// Fünftonleitern (eigene Wahl): Tag in Dur-Pentatonik, Nacht in Moll-Pentatonik, um D
const DAY = [293.7, 329.6, 370, 440, 493.9, 587.3, 659.3, 740];
const NIGHT = [293.7, 349.2, 392, 440, 523.3, 587.3, 698.5, 784];
let nextPhrase = 4;
let nextBird = 2;
let nextCricket = 1;
let last = 3;

export interface AmbienceState {
  /** 0 = Nacht, 1 = voller Tag */
  day: number;
  rain: number;
  /** 0..1: wie nah das Meer ist */
  sea: number;
  /** 0..1: Höhe (mehr Wind oben) */
  height: number;
  /** Im Hauptmenü: nur Musik und Meer */
  menu: boolean;
  /** Spiel angehalten: alles leiser */
  paused: boolean;
}

/** Jeden Frame aufrufen; startet den Ton erst, wenn der Browser ihn erlaubt (nach einem Klick) */
export function updateAmbience(dt: number, s: AmbienceState): void {
  if (!ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  const a = setup();
  if (!a || a.state !== 'running') return;
  const t = a.currentTime;
  const k = 1 - Math.exp(-dt * 1.5);
  const ramp = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, t, 0.6);
  void k;
  master!.gain.setTargetAtTime(settings.volume * (s.paused ? 0.35 : 1), t, 0.2);
  musicBus!.gain.setTargetAtTime(settings.music, t, 0.3);
  ramp(sea!.gain, 0.05 + s.sea * 0.32);
  sea!.filter.frequency.setTargetAtTime(380 + Math.sin(t * 0.21) * 160 + s.sea * 200, t, 0.5);
  ramp(wind!.gain, 0.02 + s.height * 0.12 + s.rain * 0.08);
  wind!.filter.frequency.setTargetAtTime(500 + Math.sin(t * 0.13) * 250 + s.height * 400, t, 0.8);
  ramp(rainL!.gain, s.rain * 0.3);
  pad!.gains.forEach((g, i) => ramp(g, (0.012 + (1 - s.day) * 0.01) * (i === 2 ? 0.6 : 1)));
  pad!.oscs[1].frequency.setTargetAtTime(s.day > 0.5 ? 164.8 : 174.6, t, 3);

  // Melodie: kurze Phrasen mit Pausen, Schritte meist klein, Schlusston lang
  nextPhrase -= dt;
  if (nextPhrase <= 0 && settings.music > 0) {
    const scale = s.day > 0.4 ? DAY : NIGHT;
    const notes = 4 + Math.floor(Math.random() * 5);
    const beat = s.day > 0.4 ? 0.42 : 0.6;
    let at = t + 0.1;
    for (let i = 0; i < notes; i++) {
      last = Math.max(0, Math.min(scale.length - 1, last + [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)]));
      const end = i === notes - 1;
      const len = beat * (end ? 3 : [1, 1, 2, 0.5][Math.floor(Math.random() * 4)]);
      flute(scale[last], at, len * 1.05, 0.06);
      at += len;
    }
    nextPhrase = at - t + 6 + Math.random() * 14;
  }
  if (s.menu) return;
  // Tierwelt: Vögel am Tag (nicht bei Regen), Grillen in der Nacht
  nextBird -= dt;
  if (nextBird <= 0) {
    nextBird = 1.5 + Math.random() * 5;
    if (s.day > 0.5 && s.rain < 0.4) chirp(t + 0.05, 2200 + Math.random() * 1800, 0.025 + Math.random() * 0.02);
  }
  nextCricket -= dt;
  if (nextCricket <= 0) {
    nextCricket = 0.4 + Math.random() * 1.2;
    if (s.day < 0.3 && s.rain < 0.5) cricket(t + 0.02, 0.006 + Math.random() * 0.006);
  }
}

/** Ein Schritt: Sand knirscht hell, Gras dumpf, Stein hart, Wasser plätschert */
export function footstep(surface: 'sand' | 'gras' | 'stein' | 'wasser', loud: boolean): void {
  if (!ctx || ctx.state !== 'running') return;
  const a = ctx;
  const t = a.currentTime;
  const dur = surface === 'wasser' ? 0.22 : 0.09;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  const src = a.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = 0.85 + Math.random() * 0.3;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = { sand: 2600, gras: 900, stein: 1800, wasser: 700 }[surface];
  f.Q.value = surface === 'stein' ? 4 : 1.2;
  const g = a.createGain();
  g.gain.value = (loud ? 0.22 : 0.13) * (surface === 'wasser' ? 1.4 : 1);
  src.connect(f).connect(g).connect(envBus!);
  src.start(t);
}
