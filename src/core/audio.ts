// Generative Raumklang-Kulisse über die Web Audio API: tiefe Schwebung und gefiltertes Rauschen.
// Startet erst auf Klick (Autoplay-Regeln der Browser).

export class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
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
    this.ctx = ctx; this.master = master; this.filter = filter;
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

  /** Im Raum etwas heller und präsenter */
  setRoom(inRoom: boolean) {
    if (!this.ctx || !this.filter) return;
    this.filter.Q.setTargetAtTime(inRoom ? 2.5 : 0.7, this.ctx.currentTime, 1.2);
  }
}
