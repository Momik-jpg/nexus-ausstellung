// Zeichnet die Szene als ersten Durchgang des Composers. Kantenglättung (MSAA) gilt nur hier:
// Die Szene geht in ein eigenes Multisample-Ziel und wird einmal aufgelöst in den Composer kopiert.
//
// Vorher trugen die beiden Ziele des Composers selbst MSAA. Damit löste jeder folgende Durchgang
// (Verdeckung, Bloom, Tonwert) das ganze Bild erneut auf, obwohl dort nur ein bildfüllendes Rechteck
// gezeichnet wird und nichts zu glätten ist. Gemessen auf Stufe Hoch (Intel Iris Xe, 1355 × 1197):
// GTAO 8,3 → 3,4 ms, Bloom 4,5 → 1,9 ms, Tonwert 3,2 → 1,2 ms, sobald die Composer-Ziele kein MSAA tragen.
//
// Die Verdeckung (GTAO) liest die Tiefe dieses Durchgangs, statt die ganze Szene ein weiteres Mal zu zeichnen.
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { BROKEN_GLSL } from './calm';

export class ScenePass extends Pass {
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;
  private readonly target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 });
  private readonly quad: FullScreenQuad;
  private readonly copy: THREE.ShaderMaterial;
  private width = 1;
  private height = 1;
  private count = 0;
  private depth = false;
  /** Vor und nach dem Zeichnen der Szene (Versatz der zeitlichen Glättung) */
  before?: () => void;
  after?: () => void;
  /** Tiefe des letzten Bildes, gültig solange `keepDepth` gesetzt ist */
  readonly depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);

  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.needsSwap = true;
    this.copy = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // Ungültige Bildpunkte durch den Mittelwert ihrer gültigen Nachbarn ersetzen, bevor das Leuchten sie verbreitet
      fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; ${BROKEN_GLSL}
        void main() {
          gl_FragColor = texture2D(tDiffuse, vUv);
          if (broken(gl_FragColor.rgb)) {
            ivec2 at = ivec2(gl_FragCoord.xy), top = textureSize(tDiffuse, 0) - 1; vec4 sum = vec4(0.0);
            for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
              vec3 c = texelFetch(tDiffuse, clamp(at + ivec2(x, y), ivec2(0), top), 0).rgb;
              if (!broken(c)) sum += vec4(c, 1.0);
            }
            gl_FragColor = vec4(sum.rgb / max(sum.a, 1.0), 1.0);
          }
          // Heller als jede Lampe der Ausstellung (höchstens 6) ist nur ein Rechenfehler: Er darf nicht über das halbe Bild leuchten
          gl_FragColor.rgb = min(gl_FragColor.rgb, 16.0);
        }`,
      depthTest: false, depthWrite: false, toneMapped: false
    });
    this.quad = new FullScreenQuad(this.copy);
  }

  /** Abtastpunkte der Kantenglättung; 0 = aus */
  get samples(): number { return this.count; }
  set samples(n: number) {
    if (n === this.count) return;
    this.count = n;
    this.target.samples = n;
    this.target.dispose();
    this.fit();
  }

  /** Tiefe als Textur behalten (für die Umgebungsverdeckung) */
  set keepDepth(on: boolean) {
    if (on === this.depth) return;
    this.depth = on;
    this.target.dispose();
    this.target.depthTexture = on ? this.depthTexture : null;
    this.fit();
  }

  private get own() { return this.count > 0 || this.depth; }

  override setSize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.fit();
  }

  /** Ohne Kantenglättung und Verdeckung wird das eigene Ziel nicht gebraucht und bleibt winzig */
  private fit() {
    if (this.own) this.target.setSize(this.width, this.height); else this.target.setSize(1, 1);
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget) {
    this.before?.();
    if (this.own) {
      renderer.setRenderTarget(this.target);
      renderer.render(this.scene, this.camera);
      this.after?.();
      this.copy.uniforms.tDiffuse.value = this.target.texture;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      this.quad.render(renderer);
    } else {
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      renderer.render(this.scene, this.camera);
      this.after?.();
    }
  }

  override dispose() {
    this.target.dispose();
    this.depthTexture.dispose();
    this.copy.dispose();
    this.quad.dispose();
  }
}
