// Generative Raumklang-Kulisse über die Web Audio API: tiefe Schwebung und gefiltertes Rauschen.
// Startet erst auf Klick (Autoplay-Regeln der Browser).

/** Klangfarbe je Raum: Grundton (Hz, Pegel), Luftrauschen (Hz, Pegel), Helligkeit des Raumtons (Hz), Uhr */
interface Tone { hum: [number, number]; air: [number, number]; bright: number; clock?: number }
const HALL: Tone = { hum: [55, 0], air: [500, 0], bright: 420 };
const ROOMS: Record<string, Tone> = {
  umr: { hum: [100, 0.006], air: [340, 0.05], bright: 480 },
  ferrum: { hum: [49, 0.035], air: [180, 0.05], bright: 380 },
  agentdock: { hum: [132, 0.01], air: [900, 0.012], bright: 620 },
  orbit: { hum: [73.4, 0.02], air: [260, 0.03], bright: 520 },
  server: { hum: [118, 0.016], air: [620, 0.09], bright: 560 },
  countdown: { hum: [65.4, 0.01], air: [400, 0.012], bright: 440, clock: 0.05 },
  classroom: { hum: [100, 0.004], air: [700, 0.02], bright: 560 },
  ml: { hum: [82.4, 0.01], air: [520, 0.014], bright: 520 },
  cvp: { hum: [58.3, 0.02], air: [240, 0.045], bright: 360 },
  befund: { hum: [61.7, 0.018], air: [300, 0.025], bright: 340 },
  umbra: { hum: [55, 0.014], air: [210, 0.035], bright: 300 }
};

export class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private hum: [OscillatorNode, GainNode] | null = null;
  private air: [BiquadFilterNode, GainNode] | null = null;
  private clock: GainNode | null = null;
  private tone = HALL;
  on = false;

  private build() {
    const ctx = new AudioContext();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;
    filter.connect(master);
    for (const [f, g] of [[55, 0.05], [82.6, 0.03], [110.4, 0.015]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const og = ctx.createGain();
      og.gain.value = g;
      o.connect(og).connect(filter);
      o.start();
    }
    // Rauschen als Raumton
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const ng = ctx.createGain();
    ng.gain.value = 0.05;
    noise.connect(ng).connect(filter);
    noise.start();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05;
    const lg = ctx.createGain();
    lg.gain.value = 180;
    lfo.connect(lg).connect(filter.frequency);
    lfo.start();
    // Zusätze je Raum: ein Grundton, ein Luftstrom und das Ticken der Standuhr; in der Halle sind alle stumm
    const gain = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(master); return g; };
    const hum = ctx.createOscillator(), humGain = gain();
    hum.type = 'triangle';
    hum.connect(humGain);
    hum.start();
    const band = ctx.createBiquadFilter(), airGain = gain();
    band.type = 'bandpass';
    band.Q.value = 0.6;
    noise.connect(band).connect(airGain);
    const beat = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), b = beat.getChannelData(0);
    for (const [at, f] of [[0, 1150], [1, 880]]) for (let i = 0; i < ctx.sampleRate * 0.05; i++) {
      const s = i / ctx.sampleRate;
      b[at * ctx.sampleRate + i] = Math.sin(2 * Math.PI * f * s) * Math.exp(-s * 130) * Math.min(1, s * 1500);
    }
    const tick = ctx.createBufferSource(), tickGain = gain();
    tick.buffer = beat;
    tick.loop = true;
    tick.connect(tickGain);
    tick.start();
    this.ctx = ctx; this.master = master; this.filter = filter;
    this.hum = [hum, humGain]; this.air = [band, airGain]; this.clock = tickGain;
    this.apply(0.05);
  }

  toggle(): boolean {
    if (!this.ctx) this.build();
    const ctx = this.ctx!;
    this.on = !this.on;
    if (ctx.state === 'suspended') void ctx.resume();
    this.master!.gain.setTargetAtTime(this.on ? 0.5 : 0, ctx.currentTime, 0.6);
    return this.on;
  }

  /** Beim Pausieren (Tab im Hintergrund, 2D-Ansicht) den Audiokontext anhalten, ohne die Einstellung zu ändern */
  pause(paused: boolean) {
    if (!this.ctx) return;
    if (paused) void this.ctx.suspend();
    else if (this.on) void this.ctx.resume();
  }

  /** Klangfarbe des Raums, weich übergeblendet; `null` = Halle. Gilt auch, wenn der Ton erst später eingeschaltet wird */
  setRoom(id: string | null) {
    this.tone = (id && ROOMS[id]) || HALL;
    this.apply(1.2);
  }

  private apply(time: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime, { hum, air, bright, clock = 0 } = this.tone;
    const to = (p: AudioParam, v: number) => p.setTargetAtTime(v, now, time);
    to(this.filter!.frequency, bright);
    to(this.filter!.Q, this.tone === HALL ? 0.7 : 1.6);
    // Tonhöhe erst ändern lassen, wenn der Raum einen eigenen Ton hat: sonst jault es beim Hinausgehen
    if (hum[1]) to(this.hum![0].frequency, hum[0]);
    to(this.hum![1].gain, hum[1]);
    to(this.air![0].frequency, air[0]);
    to(this.air![1].gain, air[1] * 3);
    to(this.clock!.gain, clock);
  }
}
