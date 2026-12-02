// Adaptive Grafikqualität.
// Stufen: Niedrig, Mittel, Hoch, Ultra. «Lite» ist keine Renderstufe, sondern die 2D-Ansicht ohne WebGL.
// Ablauf: vorsichtige Startstufe aus Gerätemerkmalen, danach Messung der echten Frame-Zeiten.
// Bei Überlast sinkt zuerst die interne Auflösung (Dynamic Resolution), erst dann die Stufe.

export type Tier = 'low' | 'medium' | 'high' | 'ultra';
export type QualityMode = 'auto' | Tier;

export interface TierSettings {
  tier: Tier;
  /** Obergrenze für den Pixelfaktor */
  maxDpr: number;
  /** Obergrenze für die Zahl der gerenderten Pixel (Breite × Höhe × Pixelfaktor²) */
  pixelBudget: number;
  /**
   * Garantierte Mindestschärfe: Der Pixelfaktor sinkt durch das Budget nie unter diesen Wert,
   * auch auf sehr grossen Bildschirmen (1 = ein gerenderter Pixel je CSS-Pixel).
   */
  minRatio: number;
  postprocessing: boolean;
  msaa: number;
  shadows: boolean;
  shadowMapSize: number;
  bloom: boolean;
  reflections: boolean;
  transmission: boolean;
  shafts: boolean;
  /** Lichtschächte im Gang (grosse, additive Flächen: viel Füllrate) */
  hallShafts: boolean;
  /** Bis zu dieser Entfernung werden Exponate im Gang gezeichnet (Raumhüllen weiter) */
  exhibitRadius: number;
  particles: number;
  /** Umgebungsverdeckung (GTAO) im Postprocessing */
  ao: boolean;
  /** Ziel-Bildrate, an der die Automatik misst */
  targetFps: number;
}

export const TIERS: Tier[] = ['low', 'medium', 'high', 'ultra'];
export const TIER_LABEL: Record<Tier, string> = { low: 'Niedrig', medium: 'Mittel', high: 'Hoch', ultra: 'Ultra' };

export function settingsFor(tier: Tier): TierSettings {
  switch (tier) {
    case 'low':
      return { tier, maxDpr: 1, pixelBudget: 0.92e6, minRatio: 0.5, postprocessing: false, msaa: 0, shadows: false, shadowMapSize: 512, bloom: false, reflections: false, transmission: false, shafts: false, hallShafts: false, exhibitRadius: 20, particles: 0, ao: false, targetFps: 30 };
    case 'medium':
      return { tier, maxDpr: 1.25, pixelBudget: 3.7e6, minRatio: 0.7, postprocessing: true, msaa: 2, shadows: true, shadowMapSize: 1024, bloom: true, reflections: false, transmission: false, shafts: true, hallShafts: false, exhibitRadius: 23, particles: 400, ao: false, targetFps: 50 };
    case 'high':
      return { tier, maxDpr: 1.5, pixelBudget: 8.3e6, minRatio: 0.8, postprocessing: true, msaa: 4, shadows: true, shadowMapSize: 2048, bloom: true, reflections: false, transmission: true, shafts: true, hallShafts: true, exhibitRadius: 26, particles: 1400, ao: true, targetFps: 50 };
    case 'ultra':
      return { tier, maxDpr: 2, pixelBudget: 14.8e6, minRatio: 0.8, postprocessing: true, msaa: 4, shadows: true, shadowMapSize: 4096, bloom: true, reflections: true, transmission: true, shafts: true, hallShafts: true, exhibitRadius: 32, particles: 2400, ao: true, targetFps: 50 };
  }
}

/** Ab dieser Pixelzahl genügt halbe Kantenglättung: Die Pixel sind dann so fein, dass MSAA 4× nur noch Speicher kostet */
export const MSAA_RELIEF_PIXELS = 10e6;
export function msaaFor(s: TierSettings, renderedPixels: number): number {
  return renderedPixels > MSAA_RELIEF_PIXELS ? Math.min(s.msaa, 2) : s.msaa;
}

/** Pixelfaktor für den Zeichenpuffer: Gerätefaktor, Stufenobergrenze, Pixelbudget und dynamische Skalierung */
export function pixelRatioFor(s: TierSettings, w: number, h: number, resScale: number): number {
  const dpr = window.devicePixelRatio || 1;
  const byBudget = Math.sqrt(s.pixelBudget / Math.max(1, w * h));
  // Das Budget begrenzt die Last, die Mindestschärfe begrenzt das Budget: nie mehr als der Bildschirm zeigen kann.
  // Die adaptive Skalierung wirkt immer auf den Zeichenpuffer: Eine feste Untergrenze von 0,5 liess früher auf
  // Stufe Niedrig die Anzeige auf 80 % sinken, während der Puffer gleich gross blieb.
  return Math.max(0.3, Math.min(dpr, s.maxDpr, Math.max(byBudget, s.minRatio)) * resScale);
}

export interface ResolutionReport {
  /** Anteil der nativen Auflösung je Achse (Zeichenpuffer ÷ CSS-Grösse × Gerätefaktor) */
  axis: number;
  /** Anteil der nativen Pixelzahl; 80 % je Achse sind 64 % der Pixel */
  pixels: number;
  /** Was die Auflösung unter die native drückt, vor der adaptiven Anpassung */
  limit: 'keine' | 'Stufenobergrenze' | 'Pixelbudget' | 'Mindestschärfe';
  /** Adaptive Skalierung je Achse */
  adaptive: number;
}

/** Ordnet den tatsächlichen Zeichenpuffer ein, damit keine Prozentzahl eine Reduktion verschleiert */
export function resolutionReport(s: TierSettings, cssW: number, cssH: number, bufferW: number, bufferH: number, resScale: number): ResolutionReport {
  const dpr = window.devicePixelRatio || 1;
  const nativeW = Math.max(1, cssW * dpr), nativeH = Math.max(1, cssH * dpr);
  const byBudget = Math.sqrt(s.pixelBudget / Math.max(1, cssW * cssH));
  const base = Math.min(dpr, s.maxDpr, Math.max(byBudget, s.minRatio));
  const limit: ResolutionReport['limit'] = base >= dpr - 1e-6 ? 'keine' : s.maxDpr <= Math.max(byBudget, s.minRatio) ? 'Stufenobergrenze' : byBudget >= s.minRatio ? 'Pixelbudget' : 'Mindestschärfe';
  return { axis: bufferW / nativeW, pixels: (bufferW * bufferH) / (nativeW * nativeH), limit, adaptive: resScale };
}

export function isTouchDevice(): boolean {
  return matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
}

/**
 * Erste, bewusst vorsichtige Schätzung. Die Messung danach korrigiert nach oben oder unten.
 * Unbekannte GPUs starten auf Mittel, nicht auf Hoch.
 */
export function guessTier(gl: WebGLRenderingContext | WebGL2RenderingContext): { tier: Tier; gpu: string } {
  let gpu = 'unbekannt';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
  } catch { /* Browser verweigert die Info */ }
  const g = gpu.toLowerCase();
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  if (isTouchDevice()) return { tier: 'low', gpu };
  if (/swiftshader|llvmpipe|software|basic render|microsoft basic/.test(g)) return { tier: 'low', gpu };
  if (cores <= 4 || mem <= 4) return { tier: 'low', gpu };
  if (/intel.*(hd|uhd) graphics|mali|adreno|powervr/.test(g)) return { tier: 'low', gpu };
  if (/rtx|radeon rx|rx [5-9]\d{3}|geforce gtx 1[06-9]|apple m[2-9]/.test(g)) return { tier: 'high', gpu };
  return { tier: 'medium', gpu };
}

export interface FrameStats {
  fps: number;
  /** 95. Perzentil der Frame-Zeit in ms */
  p95: number;
  /** Frames über 50 ms im letzten Messfenster */
  stutters: number;
  resScale: number;
}

/** Ergebnis einer Vergleichsmessung für eine Stufe */
export interface CompareRow {
  tier: Tier;
  /** false, wenn zu wenige Bilder gemessen wurden (Fenster im Hintergrund oder gedrosselt) */
  available: boolean;
  frames: number;
  medianMs: number;
  p95Ms: number;
  buffer: [number, number];
  samples: number;
  calls: number;
  triangles: number;
}

/** Ergebnis der Messroute: ein Gang durch die ganze Halle bei fester Einstellung */
export interface RouteResult {
  /** false, wenn das Fenster zwischendurch im Hintergrund war oder zu wenige Bilder kamen */
  available: boolean;
  seconds: number;
  frames: number;
  medianMs: number;
  p95Ms: number;
  maxMs: number;
  /** Bilder mit mehr als 50 ms Abstand */
  longFrames: number;
  tier: Tier;
  mode: QualityMode;
  resScale: number;
  buffer: [number, number];
  samples: number;
  css: [number, number];
  dpr: number;
  rooms: number;
  gpu: string;
}

/** Kennzahlen eines Messlaufs aus Bildabständen in Millisekunden */
export function routeStats(ms: number[]): { medianMs: number; p95Ms: number; maxMs: number; longFrames: number } {
  const st = frameStats(ms);
  return { ...st, maxMs: ms.reduce((m, x) => Math.max(m, x), 0), longFrames: ms.filter((x) => x > 50).length };
}

/** Median und 95. Perzentil von Bildabständen in Millisekunden */
export function frameStats(ms: number[]): { medianMs: number; p95Ms: number } {
  if (!ms.length) return { medianMs: 0, p95Ms: 0 };
  const s = [...ms].sort((a, b) => a - b);
  const at = (p: number) => s[Math.min(s.length - 1, Math.floor(s.length * p))];
  return { medianMs: at(0.5), p95Ms: at(0.95) };
}

/** Kleinste interne Auflösung der dynamischen Anpassung */
export const MIN_RES = 0.8;

/** Misst rohe Frame-Zeiten und steuert Auflösung und Stufe. */
export class AdaptiveQuality {
  mode: QualityMode = 'auto';
  tier: Tier;
  resScale = 1;
  stats: FrameStats = { fps: 0, p95: 0, stutters: 0, resScale: 1 };
  private frames: number[] = [];
  private windowTime = 0;
  private cooldown = 1;
  private slowStreak = 0;
  private fastStreak = 0;
  private lowStreak = 0;
  private dropped = false;
  private suggestedLite = false;
  /** Während einer Vergleichsmessung: weiter messen, aber weder Auflösung noch Stufe verändern */
  frozen = false;
  onTier: (tier: Tier) => void = () => {};
  onResolution: (scale: number) => void = () => {};
  onSuggestLite: () => void = () => {};

  private readonly start: Tier;

  constructor(start: Tier, mode: QualityMode = 'auto') {
    this.start = start;
    this.mode = mode;
    this.tier = mode === 'auto' ? start : mode;
  }

  setMode(mode: QualityMode) {
    this.mode = mode;
    this.slowStreak = this.fastStreak = this.lowStreak = 0;
    this.cooldown = 1.5;
    this.setRes(1);
    // Zurück auf Auto: wieder bei der geschätzten Startstufe beginnen, nicht bei der zuletzt manuell gewählten
    this.dropped = false;
    this.applyTier(mode === 'auto' ? this.start : mode);
  }

  /** Nach Pausen (Tab im Hintergrund, 2D-Ansicht) die Messung neu beginnen */
  reset() {
    this.frames.length = 0;
    this.windowTime = 0;
    this.cooldown = 1;
  }

  private applyTier(t: Tier) {
    if (t === this.tier) return;
    this.tier = t;
    this.frames.length = 0;
    this.onTier(t);
  }

  private setRes(v: number) {
    // Nie unter 80 %: darunter wirkt das Bild sichtbar verpixelt; dann lieber die Stufe senken
    const r = Math.round(Math.min(1, Math.max(MIN_RES, v)) * 100) / 100;
    if (r === this.resScale) return;
    this.resScale = r;
    this.onResolution(r);
  }

  /** @param raw ungekürzte Zeit seit dem letzten Bild in Sekunden */
  tick(raw: number) {
    if (raw <= 0) return;
    if (raw > 1) { this.reset(); return; } // sehr lange Pause: kein Leistungssignal
    this.frames.push(raw);
    this.windowTime += raw;
    if (this.windowTime < 1) return;

    // Messfenster von etwa einer Sekunde auswerten
    const n = this.frames.length;
    const sorted = [...this.frames].sort((a, b) => a - b);
    const fps = n / this.windowTime;
    const p95 = sorted[Math.min(n - 1, Math.floor(n * 0.95))] * 1000;
    const stutters = this.frames.filter((f) => f > 0.05).length;
    this.stats = { fps: Math.round(fps), p95: Math.round(p95), stutters, resScale: this.resScale };
    this.frames.length = 0;
    this.windowTime = 0;

    if (this.frozen) return;
    if (this.cooldown > 0) { this.cooldown -= 1; return; }

    const target = settingsFor(this.tier).targetFps;
    // Einzelne Ruckler zählen nicht als Überlast, erst ein ganzes Fenster unter dem Ziel
    const slow = fps < target;
    const fast = fps >= 57 && p95 < 22;
    this.slowStreak = slow ? this.slowStreak + 1 : 0;
    this.fastStreak = fast ? this.fastStreak + 1 : 0;

    // Manuell gewählte Stufe: Effekte bleiben fest, nur die interne Auflösung passt sich bei Überlast an (0,8 bis 1,0)
    if (this.mode !== 'auto') {
      if (fps < target * 0.6 && this.resScale > MIN_RES) {
        this.slowStreak = 0;
        this.setRes(this.resScale - 0.1);
        this.cooldown = 1;
      } else if (this.slowStreak >= 2 && this.resScale > MIN_RES) {
        this.slowStreak = 0;
        this.setRes(this.resScale - 0.1);
        this.cooldown = 1;
      } else if (this.fastStreak >= 3 && this.resScale < 1) {
        this.fastStreak = 0;
        this.setRes(this.resScale + 0.1);
        this.cooldown = 1;
      }
      return;
    }

    const i = TIERS.indexOf(this.tier);
    // Deutlich zu langsam: Stufe sofort senken, statt erst die Auflösung schrittweise zu verringern
    if (fps < target * 0.6 && i > 0 && this.slowStreak >= 1) {
      this.slowStreak = 0;
      this.dropped = true;
      this.setRes(1);
      this.applyTier(TIERS[i - 1]);
      this.cooldown = 1;
      return;
    }
    if (this.slowStreak >= 2) {
      this.slowStreak = 0;
      this.cooldown = 1;
      if (this.resScale > MIN_RES + 0.05) {
        this.setRes(this.resScale - 0.1);
      } else if (i > 0) {
        this.dropped = true;
        this.setRes(0.9);
        this.applyTier(TIERS[i - 1]);
        this.cooldown = 2;
      } else if (++this.lowStreak >= 3 && !this.suggestedLite) {
        this.suggestedLite = true;
        this.onSuggestLite();
      }
    } else if (this.fastStreak >= 3) {
      this.fastStreak = 0;
      if (this.resScale < 1) {
        this.setRes(this.resScale + 0.1);
        this.cooldown = 1;
      } else if (!this.dropped && i < TIERS.length - 1) {
        // Hochstufen nur, solange es noch keinen Abstieg gab (kein Hin- und Herschalten)
        this.applyTier(TIERS[i + 1]);
        this.cooldown = 3;
      }
    }
  }
}
