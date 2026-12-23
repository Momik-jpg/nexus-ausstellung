import * as THREE from 'three';
import { NOISE_GLSL } from './common';

/**
 * Volumetrischer Lichtschacht (Näherung): additive Hülle eines Lichtkegels.
 * Die Dichte hängt vom Blickwinkel, der Höhe und animiertem 3D-Rauschen (Staub) ab.
 */
export function createShaftMaterial(color: THREE.ColorRepresentation, intensity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: intensity }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vH;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vH = uv.y;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vH;
      ${NOISE_GLSL}
      void main() {
        vec3 V = normalize(cameraPosition - vWorld);
        float facing = abs(dot(normalize(vNormalW), V));
        float core = pow(max(facing, 0.0), 2.2);
        float fadeFloor = smoothstep(0.0, 0.45, vH);
        float fadeTop = 1.0 - smoothstep(0.92, 1.0, vH);
        vec3 q = vWorld * vec3(0.9, 0.35, 0.9) + vec3(0.0, -uTime * 0.12, uTime * 0.05);
        float dust = 0.65 * n_noise(q) + 0.35 * n_noise(q * 2.03 + 7.1);
        float streaks = n_noise(vWorld * vec3(2.4, 0.15, 2.4) + uTime * 0.02);
        float d = core * fadeFloor * fadeTop * (0.45 + 0.9 * dust) * (0.75 + 0.5 * streaks);
        // Abstand zur Kamera: nahe Schächte nicht überstrahlen
        float dist = length(cameraPosition - vWorld);
        d *= smoothstep(0.6, 4.0, dist);
        gl_FragColor = vec4(uColor * d * uIntensity, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

/** Schwebende Staubpartikel, die im Licht aufleuchten. */
export function createDust(count: number, box: THREE.Box3): THREE.Points {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  const size = box.getSize(new THREE.Vector3());
  for (let i = 0; i < count; i++) {
    pos[i * 3] = box.min.x + Math.random() * size.x;
    pos[i * 3 + 1] = box.min.y + Math.random() * size.y;
    pos[i * 3 + 2] = box.min.z + Math.random() * size.z;
    seed[i] = Math.random();
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixel: { value: 1 }, uHeight: { value: size.y } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixel;
      uniform float uHeight;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float t = uTime * (0.03 + aSeed * 0.05);
        p.y = mod(p.y + t * 3.0, uHeight);
        p.x += sin(uTime * 0.2 + aSeed * 40.0) * 0.25;
        p.z += cos(uTime * 0.17 + aSeed * 30.0) * 0.25;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        // Feiner Staub: klein und in der Nähe gedeckelt, sonst wirken einzelne Körner wie weisse Flecken
        float grain = min((0.8 + aSeed * 1.3) * uPixel * (10.0 / -mv.z), 5.0 * uPixel);
        // Nie kleiner als 2,5 Bildpunkte, dafür blasser: Kleinere Körner springen von Punkt zu Punkt und blinken
        gl_PointSize = max(grain, 2.5);
        float fade = grain / gl_PointSize;
        vAlpha = fade * fade * (0.25 + 0.75 * aSeed) * smoothstep(0.2, 2.0, -mv.z) * (1.0 - smoothstep(18.0, 40.0, -mv.z));
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vAlpha;
        gl_FragColor = vec4(vec3(1.0, 0.95, 0.86) * a * 0.3, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

/**
 * Abschluss-Pass: Filmkorn und Vignette.
 * Die frühere chromatische Aberration ist entfernt: An feinen, kontrastreichen Mustern (Lamellen) erzeugte sie Farbsäume.
 */
export const FinalShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uGrain: { value: 0.02 },
    uVignette: { value: 0.75 },
    /** Kantenglättung auf dem fertigen Bild: 1 = an */
    uSmooth: { value: 1 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrain;
    uniform float uVignette;
    uniform float uSmooth;
    varying vec2 vUv;
    float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
    float lumaAt(vec2 p) { return luma(texture2D(tDiffuse, p).rgb); }
    // Nachglättung nach dem FXAA-Verfahren (Kante suchen, ihr folgen, quer dazu verschieben). MSAA mittelt vor der
    // Helligkeitsanpassung: An Lampen und hellen Rändern bleiben Treppen stehen, erst im fertigen Bild sind sie fassbar.
    // Flächen und Schrift ohne harte Treppe bleiben unberührt, es wird nur entlang der Kante gemischt.
    vec3 smoothed(vec2 uv) {
      vec3 mid = texture2D(tDiffuse, uv).rgb;
      if (uSmooth < 0.5) return mid;
      vec2 px = 1.0 / vec2(textureSize(tDiffuse, 0));
      float m = luma(mid);
      float n = lumaAt(uv + vec2(0.0, px.y)), s = lumaAt(uv - vec2(0.0, px.y)), e = lumaAt(uv + vec2(px.x, 0.0)), w = lumaAt(uv - vec2(px.x, 0.0));
      float hi = max(m, max(max(n, s), max(e, w))), lo = min(m, min(min(n, s), min(e, w))), range = hi - lo;
      if (range < max(0.05, hi * 0.125)) return mid;
      float ne = lumaAt(uv + px), sw = lumaAt(uv - px), nw = lumaAt(uv + vec2(-px.x, px.y)), se = lumaAt(uv + vec2(px.x, -px.y));
      float edgeH = abs(nw + sw - 2.0 * w) + 2.0 * abs(n + s - 2.0 * m) + abs(ne + se - 2.0 * e);
      float edgeV = abs(nw + ne - 2.0 * n) + 2.0 * abs(w + e - 2.0 * m) + abs(sw + se - 2.0 * s);
      bool flat_ = edgeH >= edgeV;
      float a = flat_ ? s : w, b = flat_ ? n : e, ga = abs(a - m), gb = abs(b - m);
      float side = ga >= gb ? -1.0 : 1.0, grad = 0.25 * max(ga, gb), local = 0.5 * ((ga >= gb ? a : b) + m);
      vec2 across = flat_ ? vec2(0.0, px.y) : vec2(px.x, 0.0), along = flat_ ? vec2(px.x, 0.0) : vec2(0.0, px.y);
      vec2 p = uv + across * side * 0.5;
      float d1 = 0.0, d2 = 0.0, l1 = 0.0, l2 = 0.0; bool r1 = false, r2 = false;
      for (int i = 1; i <= 10; i++) {
        float f = i < 6 ? 1.0 : i < 9 ? 2.0 : 4.0;
        if (!r1) { d1 += f; l1 = lumaAt(p - along * d1) - local; r1 = abs(l1) >= grad; }
        if (!r2) { d2 += f; l2 = lumaAt(p + along * d2) - local; r2 = abs(l2) >= grad; }
        if (r1 && r2) break;
      }
      float shift = (d1 < d2 ? l1 : l2) < 0.0 != m < local ? 0.5 - min(d1, d2) / (d1 + d2) : 0.0;
      // Einzelne Punkte und haarfeine Linien: höchstens leicht mischen, damit Schrift scharf bleibt
      float avg = (2.0 * (n + s + e + w) + ne + nw + se + sw) / 12.0;
      float q = smoothstep(0.0, 1.0, clamp(abs(avg - m) / range, 0.0, 1.0));
      return texture2D(tDiffuse, uv + across * side * max(shift, q * q * 0.35)).rgb;
    }
    float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec4 col = vec4(smoothed(vUv), 1.0);
      float vig = smoothstep(0.85, 0.15, r2 * uVignette * 2.2);
      col.rgb *= mix(0.78, 1.0, vig);
      // leichte S-Kurve für mehr Tiefe in den Schatten
      col.rgb = mix(col.rgb, col.rgb * col.rgb * (3.0 - 2.0 * col.rgb), 0.2);
      float g = rand(vUv * 1000.0 + fract(uTime) * 100.0) - 0.5;
      col.rgb += g * uGrain;
      gl_FragColor = col;
    }
  `
};
