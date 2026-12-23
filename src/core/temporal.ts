// Zeitliche Glättung: Jedes Bild tastet die Szene um einen Bruchteil eines Bildpunkts versetzt ab, und das Ergebnis wird mit
// den vorherigen Bildern gemittelt. Feine Muster (Lamellen, Blattränder, ferne Schilder), die kleiner als ein Bildpunkt
// sind, springen so nicht mehr von Bild zu Bild, und Kanten bekommen im Stand 16 weitere Abtastpunkte.
//
// Beim Gehen wird das vorige Bild anhand der Tiefe an die neue Stelle verschoben (Kamerabewegung; bewegte Teile haben keine
// eigenen Bewegungsvektoren). Was dort nicht zur Umgebung des neuen Bildes passt, wird auf deren Farbbereich begrenzt,
// damit nichts nachzieht. Läuft nach der Tonwertanpassung: Dort überstrahlt eine helle Lampe die Mittelung nicht.
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { BROKEN_GLSL } from './calm';

/** Halton-Folge (Basen 2 und 3): verteilt die Versätze gleichmässig im Bildpunkt */
function halton(i: number, base: number): number {
  let f = 1, r = 0;
  for (let k = i; k > 0; k = Math.floor(k / base)) { f /= base; r += f * (k % base); }
  return r;
}
const STEPS = 16;
/** Versätze in Bildpunkten, −0,5 bis 0,5 */
export const JITTER: readonly (readonly [number, number])[] = Array.from({ length: STEPS }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5] as const);

export class TemporalPass extends Pass {
  private readonly camera: THREE.PerspectiveCamera;
  private history = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private next = this.history.clone();
  private readonly previous = new THREE.Matrix4();
  private readonly current = new THREE.Matrix4();
  private readonly material: THREE.ShaderMaterial;
  private readonly copy: THREE.ShaderMaterial;
  private readonly quad: FullScreenQuad;
  private readonly size = new THREE.Vector2(1, 1);
  private frame = 0;
  private fresh = true;

  constructor(camera: THREE.PerspectiveCamera, depth: THREE.Texture) {
    super();
    this.camera = camera;
    const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const flags = { depthTest: false, depthWrite: false, toneMapped: false };
    this.material = new THREE.ShaderMaterial({
      ...flags, vertexShader,
      uniforms: {
        tNow: { value: null }, tPast: { value: null }, tDepth: { value: depth },
        uToPast: { value: new THREE.Matrix4() }, uKeep: { value: 0 }
      },
      fragmentShader: /* glsl */ `
        uniform sampler2D tNow, tPast; uniform highp sampler2D tDepth;
        uniform mat4 uToPast; uniform float uKeep; varying vec2 vUv;
        ${BROKEN_GLSL}
        vec3 toY(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
        vec3 toRgb(vec3 c) { float t = c.x - c.z; return vec3(t + c.y, c.x + c.z, t - c.y); }
        // Bikubisch (Catmull-Rom) in fünf Zugriffen: Das verschobene Vorbild wird beim Gehen nicht mit jedem Bild weicher
        vec3 past(vec2 uv, vec2 size) {
          vec2 p = uv * size, c = floor(p - 0.5) + 0.5, f = p - c;
          vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
          vec2 w = w1 + w2, a = (c - 1.0) / size, b = (c + w2 / w) / size, d = (c + 2.0) / size;
          vec4 s = vec4(texture2D(tPast, b).rgb, 1.0) * w.x * w.y;
          s += vec4(texture2D(tPast, vec2(b.x, a.y)).rgb, 1.0) * w.x * w0.y + vec4(texture2D(tPast, vec2(b.x, d.y)).rgb, 1.0) * w.x * w3.y;
          s += vec4(texture2D(tPast, vec2(a.x, b.y)).rgb, 1.0) * w0.x * w.y + vec4(texture2D(tPast, vec2(d.x, b.y)).rgb, 1.0) * w3.x * w.y;
          return max(s.rgb / s.a, 0.0);
        }
        void main() {
          ivec2 at = ivec2(gl_FragCoord.xy), top = textureSize(tNow, 0) - 1;
          vec3 now = toY(texelFetch(tNow, at, 0).rgb), lo = now, hi = now, m1 = vec3(0.0), m2 = vec3(0.0);
          float near = 1.0; vec2 off = vec2(0.0);
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            ivec2 q = clamp(at + ivec2(x, y), ivec2(0), top);
            vec3 c = toY(texelFetch(tNow, q, 0).rgb);
            lo = min(lo, c); hi = max(hi, c); m1 += c; m2 += c * c;
            // Nächste Tiefe der Nachbarschaft: Ränder wandern mit dem Vordergrund, nicht mit dem Hintergrund
            float z = texelFetch(tDepth, q, 0).r;
            if (z < near) { near = z; off = vec2(x, y); }
          }
          vec2 size = vec2(top + 1), from = vUv + off / size;
          vec4 p = uToPast * vec4(vec3(from, near) * 2.0 - 1.0, 1.0);
          vec2 uv = vUv + (p.xy / p.w * 0.5 + 0.5 - from);
          float keep = uKeep;
          if (p.w <= 0.0 || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) keep = 0.0;
          if (keep <= 0.0) { gl_FragColor = vec4(toRgb(now), 1.0); return; }
          float moved = length((uv - vUv) * size);
          vec3 old = toY(moved < 0.01 ? texelFetch(tPast, at, 0).rgb : past(uv, size));
          // Ein ungültiger Wert in der Vorgeschichte bliebe sonst für immer stehen
          if (broken(old)) old = now;
          // Auf den Farbbereich der Umgebung begrenzen (Mittelwert ± Streuung, nie weiter als Minimum und Maximum)
          m1 /= 9.0; vec3 dev = sqrt(max(m2 / 9.0 - m1 * m1, 0.0)) * 1.25;
          lo = max(lo, min(m1 - dev, now)); hi = min(hi, max(m1 + dev, now));
          vec3 mid = 0.5 * (lo + hi), ext = 0.5 * (hi - lo) + 0.002, d = old - mid, r = abs(d / ext);
          old = mid + d / max(1.0, max(r.x, max(r.y, r.z)));
          gl_FragColor = vec4(toRgb(mix(now, old, keep)), 1.0);
        }`
    });
    this.copy = new THREE.ShaderMaterial({
      ...flags, vertexShader, uniforms: { tDiffuse: { value: null } },
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv); }'
    });
    this.quad = new FullScreenQuad(this.material);
  }

  /** Versatz für dieses Bild auf die Projektion legen; `undo` nach dem Szenendurchgang aufrufen */
  shift(): void {
    if (!this.enabled) return;
    const [x, y] = JITTER[this.frame++ % STEPS], e = this.camera.projectionMatrix.elements;
    this.current.copy(this.camera.projectionMatrix);
    e[8] += (2 * x) / this.size.x;
    e[9] += (2 * y) / this.size.y;
  }
  undo(): void { if (this.enabled) this.camera.projectionMatrix.copy(this.current); }

  /** Vorgeschichte verwerfen, etwa nach einem Wechsel der Bildgrösse */
  reset(): void { this.fresh = true; }

  override setSize(width: number, height: number) {
    if (this.size.x === width && this.size.y === height) return;
    this.size.set(width, height);
    this.history.setSize(width, height);
    this.next.setSize(width, height);
    this.fresh = true;
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const u = this.material.uniforms, cam = this.camera;
    const now = this.current.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    u.uToPast.value.copy(now).invert().premultiply(this.previous);
    u.tNow.value = readBuffer.texture;
    u.tPast.value = this.history.texture;
    u.uKeep.value = this.fresh ? 0 : 0.9;
    this.previous.copy(now);
    this.fresh = false;
    this.quad.material = this.material;
    renderer.setRenderTarget(this.next);
    this.quad.render(renderer);
    [this.history, this.next] = [this.next, this.history];
    this.copy.uniforms.tDiffuse.value = this.history.texture;
    this.quad.material = this.copy;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  override dispose() {
    this.history.dispose();
    this.next.dispose();
    this.material.dispose();
    this.copy.dispose();
    this.quad.dispose();
  }
}
