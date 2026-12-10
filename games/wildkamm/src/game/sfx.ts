// Kleine synthetische Geräusche über Web Audio, ohne Audiodateien.
import { settings } from './settings.ts';
let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noise(dur: number, freq: number, gain: number, q = 1): void {
  const a = ac();
  if (!a) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.value = gain * settings.volume;
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

function tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', slide = 0): void {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, a.currentTime + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(Math.max(0.0002, gain * settings.volume), a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  o.connect(g).connect(a.destination);
  o.start();
  o.stop(a.currentTime + dur);
}

export const sfx = {
  wood: () => noise(0.15, 400, 0.6, 2),
  stone: () => noise(0.12, 1800, 0.5, 3),
  leaves: () => noise(0.25, 3000, 0.25, 0.7),
  hit: () => (noise(0.1, 250, 0.7, 1), tone(120, 0.12, 0.2, 'square', 0.5)),
  hurt: () => tone(180, 0.25, 0.25, 'sawtooth', 0.4),
  craft: () => (tone(520, 0.08, 0.15, 'triangle'), setTimeout(() => tone(780, 0.12, 0.15, 'triangle'), 80)),
  place: () => noise(0.2, 300, 0.6, 1.5),
  eat: () => noise(0.18, 900, 0.3, 4),
  drink: () => (tone(300, 0.15, 0.12, 'sine', 1.8), noise(0.2, 1200, 0.15, 2)),
  tame: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.18, 0.15, 'triangle'), i * 110)),
  growl: () => tone(90, 0.5, 0.25, 'sawtooth', 0.7),
  dart: () => (noise(0.08, 2500, 0.4, 6), tone(900, 0.06, 0.08, 'sine', 0.5)),
  fire: () => (noise(0.7, 600, 0.7, 0.5), tone(70, 0.6, 0.2, 'sawtooth', 0.6)),
  thunder: () => (noise(2.8, 90, 0.9, 0.4), setTimeout(() => noise(1.6, 60, 0.6, 0.5), 350))
};
