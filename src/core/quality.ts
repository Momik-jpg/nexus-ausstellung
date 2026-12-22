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
  /** Zielbudget für gerenderte Pixel; die Mindestschärfe kann es auf grossen Ansichten überschreiten. */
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
  /** Auflösung des vorgerechneten Bildes hinter Glas je Achse (1 = volle Auflösung) */
  transmissionScale: number;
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
      return { tier, maxDpr: 1, pixelBudget: 0.92e6, minRatio: 0.5, postprocessing: false, msaa: 0, shadows: false, shadowMapSize: 512, bloom: false, reflections: false, transmission: false, transmissionScale: 1, hallShafts: false, exhibitRadius: 20, particles: 0, ao: false, targetFps: 30 };
    case 'medium':
      return { tier, maxDpr: 1.25, pixelBudget: 3.7e6, minRatio: 0.7, postprocessing: true, msaa: 2, shadows: true, shadowMapSize: 1024, bloom: true, reflections: false, transmission: false, transmissionScale: 1, hallShafts: false, exhibitRadius: 23, particles: 400, ao: false, targetFps: 50 };
    case 'high':
      return { tier, maxDpr: 1.5, pixelBudget: 8.3e6, minRatio: 0.8, postprocessing: true, msaa: 4, shadows: true, shadowMapSize: 2048, bloom: true, reflections: false, transmission: true, transmissionScale: 0.5, hallShafts: true, exhibitRadius: 26, particles: 1400, ao: true, targetFps: 50 };
    case 'ultra':
      return { tier, maxDpr: 2, pixelBudget: 14.8e6, minRatio: 0.8, postprocessing: true, msaa: 4, shadows: true, shadowMapSize: 4096, bloom: true, reflections: true, transmission: true, transmissionScale: 0.75, hallShafts: true, exhibitRadius: 32, particles: 2400, ao: true, targetFps: 50 };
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

/** MSAA an der nominalen Auflösung ausrichten, nicht an einer vorübergehenden Drosselung. */
export function renderMsaaFor(s: TierSettings, w: number, h: number): number {
  const nominalRatio = pixelRatioFor(s, w, h, 1);
  return msaaFor(s, w * h * nominalRatio ** 2);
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
  // Intel Iris Xe und Arc: gemessen (Iris Xe, 1440 × 900) läuft Hoch wie Ultra ohne Bild über 100 ms. Ein Start auf
  // Mittel endete dort nach einer Ladespitze auf Niedrig (ohne Kantenglättung, 67 % Auflösung), und Auto stieg nie
  // wieder auf.
  if (/iris\(r\) xe|iris xe|intel.*\barc\b/.test(g)) return { tier: 'high', gpu };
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

/** Eine Zeile der Durchgangsdiagnose: das Bild mit allem (Schlüssel «all») oder mit einem abgeschalteten Teil */
export interface DiagnoseRow {
  key: string;
  label: string;
  /** Gemessene Bilder (Bildabstände) */
  frames: number;
  frameMedianMs: number;
  frameP95Ms: number;
  /** Mittlere Zeit der Grafikkarte je Bild über alle Durchgänge; null ohne Zeitmessung der Grafikkarte */
  gpuMs: number | null;
  /** Mittlere Zeit je Durchgang in der Reihenfolge des Bildaufbaus; null ohne Zeitmessung der Grafikkarte */
  passes: { label: string; ms: number }[] | null;
}

export interface DiagnoseResult {
  /** false, wenn das Fenster im Hintergrund war oder zu wenige Bilder kamen */
  available: boolean;
  /** true, wenn der Browser die Zeit der Grafikkarte messen kann (EXT_disjoint_timer_query_webgl2) */
  gpuTimer: boolean;
  tier: Tier;
  buffer: [number, number];
  samples: number;
  shadowMap: number;
  /** Grösse der Spiegeltextur, null ohne Bodenspiegelung */
  mirror: [number, number] | null;
  calls: number;
  triangles: number;
  css: [number, number];
  dpr: number;
  gpu: string;
  where: string;
  rows: DiagnoseRow[];
}

/**
 * Ordnet die Abschaltvarianten nach Ersparnis gegenüber dem vollen Bild.
 * Mit Zeitmessung der Grafikkarte zählt deren Zeit, sonst der Median der Bildabstände (der vom Monitor begrenzt ist).
 */
export function diagnoseSummary(rows: DiagnoseRow[]): { key: string; label: string; savedMs: number; share: number; basis: 'gpu' | 'frame' }[] {
  const base = rows.find((r) => r.key === 'all');
  if (!base) return [];
  const useGpu = base.gpuMs !== null && base.gpuMs > 0 && rows.every((r) => r.gpuMs !== null);
  const value = (r: DiagnoseRow) => (useGpu ? r.gpuMs! : r.frameMedianMs);
  const total = diagnoseBase(rows, value);
  if (!(total > 0)) return [];
  return rows
    .filter((r) => r.key !== 'all' && r.key !== 'all2')
    .map((r) => ({ key: r.key, label: r.label, savedMs: total - value(r), share: (total - value(r)) / total, basis: useGpu ? 'gpu' as const : 'frame' as const }))
    .sort((a, b) => b.savedMs - a.savedMs);
}

/** Bezugswert: Mittel aus dem vollen Bild am Anfang und der Kontrollmessung am Ende (falls vorhanden) */
function diagnoseBase(rows: DiagnoseRow[], value: (r: DiagnoseRow) => number): number {
  const a = rows.find((r) => r.key === 'all'), b = rows.find((r) => r.key === 'all2');
  if (!a) return 0;
  return b ? (value(a) + value(b)) / 2 : value(a);
}

/**
 * Wie weit das volle Bild am Anfang und die Kontrollmessung am Ende auseinanderliegen (0,1 = 10 %).
 * Grosse Abweichung heisst: Das Gerät hat sich während der Diagnose verändert (Drosselung, Nachladen),
 * kleine Ersparnisse sind dann nicht belastbar. null ohne Kontrollmessung.
 */
export function diagnoseDrift(rows: DiagnoseRow[]): number | null {
  const a = rows.find((r) => r.key === 'all'), b = rows.find((r) => r.key === 'all2');
  if (!a || !b) return null;
  const va = a.gpuMs ?? a.frameMedianMs, vb = b.gpuMs ?? b.frameMedianMs;
  const m = (va + vb) / 2;
  return m > 0 ? Math.abs(va - vb) / m : null;
}

/** Mittelwert; für Zeiten der Grafikkarte, bei denen einzelne teure Bilder (Schatten jedes vierte Bild) mitzählen sollen */
export function mean(values: number[]): number {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0;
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

/** Ruhige Messfenster (je rund 1 s) in Folge, bevor Auto nach einem Abstieg noch einmal aufsteigt */
export const RECOVER_WINDOWS = 20;

/** Kleinste interne Auflösung der dynamischen Anpassung */
export const MIN_RES = 0.9;
/** Auf Niedrig zählt Tempo vor Schärfe: Ohne Grafikkarte dauert ein Bild in voller Auflösung etwa 1,5-mal so lange */
export const MIN_RES_LOW = 0.8;
export const minResFor = (tier: Tier) => (tier === 'low' ? MIN_RES_LOW : MIN_RES);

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
  /** Messfenster in Folge mit Reserve, seit dem letzten langsamen Fenster */
  private calmWindows = 0;
  /** So oft darf Auto nach einem Abstieg wieder aufsteigen (kein endloses Hin und Her) */
  private recoveries = 1;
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
    // Nie unter 90 % (Niedrig: 80 %): Schon 80 % machen Schrift und Holz sichtbar weich (gemeldet am 22.12.2026); dann lieber die Stufe senken
    const r = Math.round(Math.min(1, Math.max(minResFor(this.tier), v)) * 100) / 100;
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
    // Ruhig heisst: Bildrate auf Bildschirmhöhe, kaum doppelte Bilder (gemeldet: 61 fps bei p95 27 ms auf Niedrig;
    // das strenge «fast» traf dort nie zu, Auto blieb für die ganze Sitzung auf Niedrig)
    const calm = fps >= 55 && p95 < 34;
    this.calmWindows = calm ? this.calmWindows + 1 : 0;

    // Manuell gewählte Stufe: Stufe und volle Schärfe bleiben fest, auch wenn die Bildrate sinkt. Früher ging die
    // Auflösung still auf 80 %; wer Ultra wählte, bekam dann ein weicheres Bild als auf Hoch.
    // Ausnahme Niedrig: Wer sie wählt, will Tempo. Dort passt sich die Auflösung bei Überlast weiter an.
    if (this.mode !== 'auto') {
      if (this.mode !== 'low') return;
      if (fps < target * 0.6 || this.slowStreak >= 2) {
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
    if (this.dropped && this.recoveries > 0 && this.calmWindows >= RECOVER_WINDOWS && this.resScale >= 1 && i < TIERS.length - 1) {
      // Nach einem Abstieg: erst nach langer, ruhiger Reserve noch einmal eine Stufe zurück. Ein einzelner
      // Einbruch (Räume laden, Tab-Wechsel) soll nicht für die ganze Sitzung die tiefe Stufe festschreiben.
      this.recoveries--;
      this.calmWindows = 0;
      this.applyTier(TIERS[i + 1]);
      this.cooldown = 3;
      return;
    }
    if (this.slowStreak >= 2) {
      this.slowStreak = 0;
      this.cooldown = 1;
      if (this.resScale > minResFor(this.tier) + 0.05) {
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
