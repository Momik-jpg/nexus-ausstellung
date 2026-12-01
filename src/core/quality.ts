// Adaptive Grafikqualität: Startstufe aus Gerätemerkmalen, danach Anpassung an gemessene Frame-Zeiten.

export type Tier = 'low' | 'medium' | 'high';
export type QualityMode = 'auto' | Tier;

export interface TierSettings {
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  bloom: boolean;
  reflections: boolean;
  transmission: boolean;
  shafts: boolean;
  particles: number;
}

const ORDER: Tier[] = ['low', 'medium', 'high'];

export function settingsFor(tier: Tier): TierSettings {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  switch (tier) {
    case 'low':
      return { pixelRatio: Math.min(dpr, 1), shadows: false, shadowMapSize: 512, bloom: false, reflections: false, transmission: false, shafts: true, particles: 300 };
    case 'medium':
      return { pixelRatio: Math.min(dpr, 1.35), shadows: true, shadowMapSize: 1024, bloom: true, reflections: false, transmission: true, shafts: true, particles: 900 };
    case 'high':
      return { pixelRatio: dpr, shadows: true, shadowMapSize: 2048, bloom: true, reflections: true, transmission: true, shafts: true, particles: 1800 };
  }
}

export function isTouchDevice(): boolean {
  return matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
}

/** Erste Schätzung. Liest den GPU-Namen, wenn der Browser ihn freigibt. */
export function guessTier(gl: WebGLRenderingContext | WebGL2RenderingContext): { tier: Tier; gpu: string } {
  let gpu = 'unbekannt';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
  } catch { /* Browser verweigert die Info */ }
  const g = gpu.toLowerCase();
  if (isTouchDevice()) return { tier: 'low', gpu };
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) return { tier: 'low', gpu };
  if (/intel|mali|adreno|powervr|apple gpu/.test(g)) return { tier: 'medium', gpu };
  return { tier: 'high', gpu };
}

/** Misst Frame-Zeiten und schlägt Stufenwechsel vor. */
export class AdaptiveQuality {
  mode: QualityMode = 'auto';
  tier: Tier;
  fps = 60;
  private samples: number[] = [];
  private acc = 0;
  private goodFor = 0;
  private cooldown = 3;
  private upgradesLeft = 1;
  onChange: (tier: Tier) => void = () => {};

  constructor(start: Tier) {
    this.tier = start;
  }

  setMode(mode: QualityMode) {
    this.mode = mode;
    if (mode !== 'auto') this.apply(mode);
    this.cooldown = 3;
  }

  private apply(t: Tier) {
    if (t === this.tier) return;
    this.tier = t;
    this.samples.length = 0;
    this.onChange(t);
  }

  tick(dt: number) {
    if (dt <= 0 || dt > 0.5) return; // Tab war im Hintergrund
    this.samples.push(dt);
    if (this.samples.length > 90) this.samples.shift();
    this.acc += dt;
    if (this.acc < 0.5) return;
    this.acc = 0;
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    this.fps = Math.round(1 / avg);
    if (this.mode !== 'auto') return;
    if (this.cooldown > 0) { this.cooldown -= 0.5; return; }
    const i = ORDER.indexOf(this.tier);
    if (avg > 1 / 34 && i > 0) {
      this.apply(ORDER[i - 1]);
      this.cooldown = 4;
      this.goodFor = 0;
      this.upgradesLeft = 0; // nach einem Abstieg nicht wieder hochschaukeln
    } else if (avg < 1 / 75 && i < 2 && this.upgradesLeft > 0) {
      this.goodFor += 0.5;
      if (this.goodFor > 6) {
        this.apply(ORDER[i + 1]);
        this.upgradesLeft--;
        this.cooldown = 4;
        this.goodFor = 0;
      }
    } else {
      this.goodFor = 0;
    }
  }
}
