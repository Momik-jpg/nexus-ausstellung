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
        float core = pow(facing, 2.2);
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
        gl_PointSize = (1.2 + aSeed * 2.4) * uPixel * (10.0 / -mv.z);
        vAlpha = (0.25 + 0.75 * aSeed) * smoothstep(0.2, 2.0, -mv.z) * (1.0 - smoothstep(18.0, 40.0, -mv.z));
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vAlpha;
        gl_FragColor = vec4(vec3(1.0, 0.95, 0.86) * a * 0.55, 1.0);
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

/** Abschluss-Pass: Filmkorn, Vignette, leichte chromatische Aberration am Rand. */
export const FinalShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uGrain: { value: 0.05 },
    uVignette: { value: 0.9 },
    uAberration: { value: 0.0004 }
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
    uniform float uAberration;
    varying vec2 vUv;
    float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 off = c * r2 * uAberration * 40.0;
      vec4 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      col.a = 1.0;
      float vig = smoothstep(0.85, 0.15, r2 * uVignette * 2.2);
      col.rgb *= mix(0.5, 1.0, vig);
      // leichte S-Kurve für mehr Tiefe in den Schatten
      col.rgb = mix(col.rgb, col.rgb * col.rgb * (3.0 - 2.0 * col.rgb), 0.35);
      float g = rand(vUv * 1000.0 + fract(uTime) * 100.0) - 0.5;
      col.rgb += g * uGrain;
      gl_FragColor = col;
    }
  `
};
