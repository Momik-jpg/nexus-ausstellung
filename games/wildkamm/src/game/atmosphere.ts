// Licht und Atmosphäre: Sonne mit gestaffelten Schatten (Kaskaden um den Spieler), Himmel mit eckiger Sonne,
// Wolken aus Blöcken mit Volumen und Schatten auf dem Boden, Bodennebel, Regen mit Spritzern, Blitze und
// Umgebungsverdeckung (Ambient Occlusion). Alles skaliert mit der Grafikstufe, damit es auch auf dem Handy läuft.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ---------------------------------------------------------------------------------------------
// Gemeinsame Werte für alle Shader. Die Float32Arrays werden beim Klonen der Uniforms nicht kopiert,
// also sehen alle Materialien dieselben Zahlen (ein Uniform für alles, ohne jedes Material anzufassen).
// ---------------------------------------------------------------------------------------------

/** Wolken: Drift x, Drift z (m), Schwelle (weniger = mehr Wolken), Stärke des Wolkenschattens */
export const ATMO = new Float32Array([0, 0, 0.6, 0]);
/** Sonnenrichtung (Welt) und Zellgrösse der Wolken in m */
export const SUN = new Float32Array([0, 1, 0, 12]);
/** Nebel: Dichte des Bodennebels, Obergrenze des Nebels (Welt-y), Abfall nach oben, frei */
export const MIST = new Float32Array([0, 10, 0.08, 0]);

/** Untergrenze der Wolken (m über dem Meer) */
export const CLOUD_BASE = 132;
/** Wolkenmuster wiederholt sich nach so vielen Zellen (muss durch 64 teilbar sein) */
const CLOUD_PERIOD = 256;

/** GLSL: Wolkendichte je Zelle (periodisches Wertrauschen, ohne sin, damit es auf allen GPUs gleich ist) */
const CLOUD_GLSL = /* glsl */ `
float wkHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float wkVN(vec2 c, float s) {
  float per = ${CLOUD_PERIOD.toFixed(1)} / s;
  vec2 g = c / s;
  vec2 i = floor(g);
  vec2 f = g - i;
  f = f * f * (3.0 - 2.0 * f);
  float a = wkHash(mod(i, per));
  float b = wkHash(mod(i + vec2(1.0, 0.0), per));
  float c2 = wkHash(mod(i + vec2(0.0, 1.0), per));
  float d = wkHash(mod(i + vec2(1.0, 1.0), per));
  return mix(mix(a, b, f.x), mix(c2, d, f.x), f.y);
}
float wkCloudN(vec2 cell) {
  return wkVN(cell, 64.0) * 0.34 + wkVN(cell, 16.0) * 0.36 + wkVN(cell, 8.0) * 0.18 + wkVN(cell, 4.0) * 0.12;
}
/** Höhe der Wolkensäule in m (in 4-m-Lagen) */
float wkCloudH(vec2 cell, float thr) {
  float h = clamp((wkCloudN(cell) - thr) * 230.0, 0.0, 52.0);
  return floor(h / 4.0) * 4.0;
}
`;

/** Lichtschleife für die Sonne: jede Kaskade ist ein eigenes Sonnenlicht, aber nur die feinste, die den Punkt abdeckt, zählt */
const DIR_LIGHTS = /* glsl */ `
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )

	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif

	// Wolkenschatten: Sonnenstrahl bis zur Wolkenunterkante verfolgen und dort die Säule nachschlagen
	float wkCloudShade = 1.0;
	if ( wkAtmo.w > 0.0 && wkSun.y > 0.02 ) {
		vec3 wkW = cameraPosition + ( vec4( geometryPosition, 0.0 ) * viewMatrix ).xyz;
		vec3 wkHit = wkW + wkSun.xyz * ( ( ${CLOUD_BASE.toFixed(1)} - wkW.y ) / wkSun.y );
		vec2 wkCell = floor( ( wkHit.xz - wkAtmo.xy ) / wkSun.w );
		float wkH = wkCloudH( wkCell, wkAtmo.z );
		wkCloudShade = 1.0 - wkAtmo.w * smoothstep( 0.0, 16.0, wkH );
	}

	bool wkDone = false;

	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {

		if ( ! wkDone ) {

			directionalLight = directionalLights[ i ];
			getDirectionalLightInfo( directionalLight, directLight );
			directLight.color *= wkCloudShade;

			#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
			vec3 wkC = vDirectionalShadowCoord[ i ].xyz / vDirectionalShadowCoord[ i ].w;
			bool wkIn = wkC.x > 0.02 && wkC.x < 0.98 && wkC.y > 0.02 && wkC.y < 0.98 && wkC.z < 1.0;
			if ( wkIn || UNROLLED_LOOP_INDEX == NUM_DIR_LIGHT_SHADOWS - 1 ) {
				directionalLightShadow = directionalLightShadows[ i ];
				directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
				RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
				wkDone = true;
			}
			#else
			RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
			wkDone = true;
			#endif

		}

	}
	#pragma unroll_loop_end

#endif
`;

let installed = false;

/** Shader-Bausteine von three.js anpassen (einmal, vor dem ersten Bild) */
export function installAtmosphereChunks(): void {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  // Kaskaden + Wolkenschatten
  const lf = C.lights_fragment_begin;
  const start = lf.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
  const end = lf.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  if (start >= 0 && end > start) C.lights_fragment_begin = lf.slice(0, start) + DIR_LIGHTS + '\n' + lf.slice(end);
  C.lights_pars_begin = `uniform vec4 wkAtmo;\nuniform vec4 wkSun;\n${CLOUD_GLSL}\n${C.lights_pars_begin}`;
  // Bodennebel: dichter in Senken und über dem Wasser, oben klar
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth;\n varying float vFogY;\n#endif\n';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogY = cameraPosition.y + ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).y;\n#endif\n';
  C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform vec4 wkMist;
  varying float vFogDepth;
  varying float vFogY;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
`;
  C.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  if ( wkMist.x > 0.0 ) {
    float wkLow = exp( - max( vFogY - wkMist.y, 0.0 ) * wkMist.z );
    fogFactor = max( fogFactor, 1.0 - exp( - wkMist.x * vFogDepth * wkLow ) );
  }
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif
`;
  // Die Uniforms in alle eingebauten Materialien (und für eigene Shader in UniformsLib) hängen
  const add = (u: Record<string, THREE.IUniform>) => {
    if ('fogColor' in u) u.wkMist = { value: MIST };
    if ('directionalLights' in u) {
      u.wkAtmo = { value: ATMO };
      u.wkSun = { value: SUN };
    }
  };
  add(THREE.UniformsLib.fog as Record<string, THREE.IUniform>);
  add(THREE.UniformsLib.lights as unknown as Record<string, THREE.IUniform>);
  for (const s of Object.values(THREE.ShaderLib)) add(s.uniforms);
}
installAtmosphereChunks();

// ---------------------------------------------------------------------------------------------
// Grafikstufen
// ---------------------------------------------------------------------------------------------

export interface AtmoQuality {
  /** Halbe Breite jeder Schattenkaskade in m (leer = keine Schatten) */
  cascades: number[];
  /** Auflösung der Schattenkarten */
  shadowSize: number;
  /** Weichheit der Schattenränder (Texel) */
  softness: number;
  /** Umgebungsverdeckung: aus, halbe oder volle Auflösung */
  ao: 'aus' | 'halb' | 'voll';
  /** Wolkenraster: Zellen je Seite und Zellgrösse in m */
  cloudGrid: number;
  cloudCell: number;
  /** Regentropfen */
  drops: number;
}

// ---------------------------------------------------------------------------------------------
// Sonne mit Schattenkaskaden
// ---------------------------------------------------------------------------------------------

export class SunCascades {
  readonly lights: THREE.DirectionalLight[];
  private ranges: number[] = [];
  private size = 1024;
  private frame = 0;
  private u = new THREE.Vector3();
  private v = new THREE.Vector3();

  constructor(private scene: THREE.Scene, primary: THREE.DirectionalLight) {
    this.lights = [primary];
  }

  configure(ranges: number[], size: number, softness: number): void {
    for (const l of this.lights.splice(1)) {
      this.scene.remove(l, l.target);
      l.shadow.map?.dispose();
    }
    const sun = this.lights[0];
    this.ranges = ranges.length ? ranges : [40];
    this.size = size;
    sun.castShadow = ranges.length > 0;
    for (let i = 0; i < this.ranges.length; i++) {
      const l = i === 0 ? sun : new THREE.DirectionalLight(sun.color, sun.intensity);
      if (i > 0) {
        l.castShadow = true;
        this.scene.add(l, l.target);
        this.lights.push(l);
      }
      l.shadow.mapSize.set(size, size);
      // Weiche Ränder: nah breiter gefiltert (in Texeln), fern schmaler, damit es nicht verwischt
      l.shadow.radius = softness * (i === 0 ? 1 : 0.7);
      l.shadow.bias = -0.0004;
      l.shadow.map?.dispose();
      l.shadow.map = null;
      const cam = l.shadow.camera;
      const r = this.ranges[i];
      cam.left = cam.bottom = -r;
      cam.right = cam.top = r;
      cam.near = 1;
      cam.far = 420;
      cam.updateProjectionMatrix();
      l.shadow.normalBias = (2 * r) / size * 1.4;
      // Ferne Kaskaden nur jedes zweite Bild neu (Licht und Karte bewegen sich gemeinsam, also kein Versatz)
      l.shadow.autoUpdate = false;
      l.shadow.needsUpdate = true;
    }
  }

  /** Kaskaden um die Kamera legen (etwas nach vorn verschoben, in Texelschritten, damit nichts flimmert) */
  update(eye: THREE.Vector3, forward: THREE.Vector3, lightDir: THREE.Vector3, color: THREE.Color, intensity: number): void {
    this.frame++;
    const fwd = new THREE.Vector3(forward.x, 0, forward.z);
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    fwd.normalize();
    // Lichtraum: u, v quer zum Licht
    this.u.crossVectors(lightDir, Math.abs(lightDir.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
    this.v.crossVectors(this.u, lightDir).normalize();
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i];
      l.color.copy(color);
      l.intensity = intensity;
      const update = i === 0 || this.frame % 2 === i % 2 || this.lights.length === 1;
      if (!update) continue;
      const r = this.ranges[i];
      const c = eye.clone().addScaledVector(fwd, r * 0.55);
      const texel = (2 * r) / this.size;
      const cu = c.dot(this.u);
      const cv = c.dot(this.v);
      c.addScaledVector(this.u, Math.round(cu / texel) * texel - cu);
      c.addScaledVector(this.v, Math.round(cv / texel) * texel - cv);
      // Entlang des Lichts auf ganze Meter, damit sich die Tiefe nicht ständig verschiebt
      const cl = c.dot(lightDir);
      c.addScaledVector(lightDir, Math.round(cl) - cl);
      l.target.position.copy(c);
      l.position.copy(c).addScaledVector(lightDir, 220);
      l.target.updateMatrixWorld();
      l.updateMatrixWorld();
      l.shadow.needsUpdate = true;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Himmel
// ---------------------------------------------------------------------------------------------

function buildSky(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const g = new THREE.SphereGeometry(900, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color() },
      horizon: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      glow: { value: new THREE.Color() },
      dusk: { value: 0 },
      haze: { value: 0 },
      sunVis: { value: 1 }
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 glow; uniform float dusk; uniform float haze; uniform float sunVis;
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        vec3 s = normalize(sunDir);
        float h = d.y;
        float mu = dot(d, s);
        // Zenit dunkler und satter, zum Horizont heller (Rayleigh); ein heller Dunststreifen am Horizont
        vec3 col = mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.45));
        col = mix(col, horizon * 1.12 + vec3(0.02), exp(-max(h, 0.0) * 14.0) * (0.35 + 0.4 * haze));
        // Abendrot: Horizont auf der Sonnenseite glüht orange
        vec3 red = vec3(1.0, 0.45, 0.18);
        col = mix(col, red, clamp(dusk * pow(max(mu, 0.0), 2.0) * exp(-max(h, 0.0) * 4.0) * 1.1, 0.0, 0.9));
        // Unter dem Horizont: Dunst über dem Meer
        if (h < 0.0) col = mix(col, horizon * 0.75, clamp(-h * 5.0, 0.0, 1.0));
        // Licht um die Sonne (Mie-Streuung): breiter Hof und enger Kranz
        float m = max(mu, 0.0);
        col += glow * (pow(m, 5.0) * 0.28 + pow(m, 48.0) * 0.55 + pow(m, 900.0) * 1.6) * sunVis;
        // Eckige Sonnenscheibe (Blockstil), mit hellem Kern
        vec3 r = normalize(cross(abs(s.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), s));
        vec3 u = cross(s, r);
        vec2 q = vec2(dot(d, r), dot(d, u));
        float box = max(abs(q.x), abs(q.y));
        float disc = (1.0 - smoothstep(0.034, 0.037, box)) * step(0.0, mu) * step(-0.02, h);
        col = mix(col, vec3(1.0, 0.97, 0.88) * 2.2 + glow * 1.2, disc * sunVis);
        // Nebel/Regen schluckt alles zum Horizont hin
        col = mix(col, horizon, haze * (1.0 - smoothstep(0.0, 0.5, h)) * 0.8);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = -2;
  mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------------------------------------
// Wolken: Säulen aus Blöcken, ihre Höhe rechnet die GPU aus dem Rauschen (so ändert sich die Bewölkung
// fliessend mit dem Wetter, und der Schatten am Boden passt genau zu den Wolken darüber)
// ---------------------------------------------------------------------------------------------

function buildClouds(n: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const pos: number[] = [];
  const nrm: number[] = [];
  const cells: number[] = [];
  const idx: number[] = [];
  const quad = (p: number[][], nn: number[], a: number[], b: number[]) => {
    const base = pos.length / 3;
    for (const q of p) {
      pos.push(q[0], q[1], q[2]);
      nrm.push(nn[0], nn[1], nn[2]);
      cells.push(a[0], a[1], b[0], b[1]);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const c = [i, j];
      // oben (y=1 heisst: Oberkante der Säule), unten
      quad([[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], [0, 1, 0], c, c);
      quad([[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [0, -1, 0], c, c);
      // Seiten zum Nachbarn rechts und unten: von der kleineren zur grösseren Säulenhöhe
      if (i < n - 1) quad([[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], [1, 0, 0], c, [i + 1, j]);
      if (j < n - 1) quad([[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [0, 0, 1], c, [i, j + 1]);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aCells', new THREE.Float32BufferAttribute(cells, 4));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uAtmo: { value: ATMO },
      uSun: { value: SUN },
      uOrigin: { value: new THREE.Vector2() },
      uSunCol: { value: new THREE.Color(1, 1, 1) },
      uAmbTop: { value: new THREE.Color(0.7, 0.8, 1) },
      uAmbBot: { value: new THREE.Color(0.45, 0.5, 0.6) },
      uAlbedo: { value: new THREE.Color(1, 1, 1) },
      uHorizon: { value: new THREE.Color(0.7, 0.8, 0.9) },
      uFade: { value: new THREE.Vector2(500, 900) },
      uFlash: { value: 0 }
    },
    vertexShader: /* glsl */ `
      uniform vec4 uAtmo; uniform vec4 uSun; uniform vec2 uOrigin;
      attribute vec4 aCells;
      varying vec3 vN; varying vec3 vW; varying float vH; varying float vRel; varying float vVar;
      ${CLOUD_GLSL}
      void main(){
        vec2 cA = aCells.xy + uOrigin;
        float hA = wkCloudH(cA, uAtmo.z);
        float y; vec3 n = normal; bool hide = false;
        if (normal.y > 0.5) { y = hA; hide = hA <= 0.0; }
        else if (normal.y < -0.5) { y = 0.0; hide = hA <= 0.0; }
        else {
          float hB = wkCloudH(aCells.zw + uOrigin, uAtmo.z);
          y = mix(min(hA, hB), max(hA, hB), position.y);
          n *= hA > hB ? 1.0 : -1.0;
          hide = abs(hA - hB) < 0.01;
        }
        vN = n; vH = max(hA, 1.0); vRel = y; vVar = wkHash(cA * 1.37 + 11.0);
        vec3 w = vec3((cA.x + position.x) * uSun.w + uAtmo.x, ${CLOUD_BASE.toFixed(1)} + y, (cA.y + position.z) * uSun.w + uAtmo.y);
        vW = w;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        if (hide) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec4 uSun; uniform vec3 uSunCol; uniform vec3 uAmbTop; uniform vec3 uAmbBot; uniform vec3 uAlbedo; uniform vec3 uHorizon; uniform vec2 uFade; uniform float uFlash;
      varying vec3 vN; varying vec3 vW; varying float vH; varying float vRel; varying float vVar;
      void main(){
        vec3 n = normalize(vN);
        float ndl = max(dot(n, uSun.xyz), 0.0);
        // Oben hell, unten grau; je dicker die Wolke, desto dunkler ihre Unterseite
        float up = n.y * 0.5 + 0.5;
        vec3 amb = mix(uAmbBot, uAmbTop, up);
        float thick = 1.0 - 0.5 * smoothstep(4.0, 48.0, vH) * (1.0 - smoothstep(0.0, 24.0, vRel)) ;
        // Seiten: weiter oben heller (Licht dringt von oben ein)
        float lift = 0.75 + 0.25 * smoothstep(0.0, 28.0, vRel);
        vec3 col = uAlbedo * (amb * thick * lift * (0.92 + 0.14 * vVar) + uSunCol * ndl * (0.55 + 0.45 * up));
        col += vec3(0.75, 0.8, 1.0) * uFlash * 0.6;
        float dist = length(vW.xz - cameraPosition.xz);
        col = mix(col, uHorizon, smoothstep(uFade.x, uFade.y, dist));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

// ---------------------------------------------------------------------------------------------
// Regen: Striche um die Kamera, ganz auf der GPU; dazu Spritzer am Boden und Blitze
// ---------------------------------------------------------------------------------------------

function buildRain(count: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const seed: number[] = [];
  const corner: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < count; i++) {
    const s = [Math.random(), Math.random(), Math.random(), (i + 0.5) / count];
    for (const c of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      seed.push(...s);
      corner.push(c[0], c[1], 0);
    }
    const b = i * 4;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(corner, 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
  g.setIndex(count * 4 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uRain: { value: 0 }, uCol: { value: new THREE.Color(0.75, 0.8, 0.88) }, uWind: { value: new THREE.Vector2(0.94, 0.34) } },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uRain; uniform vec2 uWind;
      attribute vec4 aSeed;
      varying float vA; varying float vT;
      const float B = 46.0; const float H = 30.0;
      void main(){
        if (aSeed.w > uRain) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float speed = 17.0 + aSeed.z * 6.0;
        float fall = fract(aSeed.z * 7.13 - uTime * speed / H);
        vec2 slant = uWind * (0.18 + uRain * 0.35);
        vec3 c = cameraPosition;
        vec3 p;
        p.y = c.y - 10.0 + fall * H;
        vec2 xz = aSeed.xy * B + slant * p.y;
        p.xz = c.xz + (fract((xz - c.xz) / B) - 0.5) * B;
        vec3 toCam = normalize(vec3(c.x - p.x, 0.0, c.z - p.z) + vec3(1e-4));
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
        vec3 dir = normalize(vec3(-slant.x, -1.0, -slant.y));
        float len = 0.55 + uRain * 0.45;
        vec3 w = p + right * position.x * 0.014 * (1.0 + length(p - c) * 0.03) - dir * position.y * len;
        vT = position.y;
        float d = length(w - c);
        vA = smoothstep(0.6, 2.5, d) * (1.0 - smoothstep(14.0, 23.0, d));
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCol; uniform float uRain;
      varying float vA; varying float vT;
      void main(){
        float a = vA * (1.0 - vT) * vT * 4.0 * (0.25 + uRain * 0.35);
        gl_FragColor = vec4(uCol, a);
      }`
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** Zickzack-Blitz aus Blöcken von der Wolke bis zum Boden */
function buildBolt(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  let x = 0, z = 0;
  const top = CLOUD_BASE + 4;
  let y = top;
  const rnd = () => Math.random() - 0.5;
  while (y > 0) {
    const step = 6 + Math.random() * 10;
    const nx = x + rnd() * 9;
    const nz = z + rnd() * 9;
    const ny = Math.max(0, y - step);
    const len = Math.hypot(nx - x, ny - y, nz - z);
    const g = new THREE.BoxGeometry(0.9, len, 0.9);
    const mid = new THREE.Vector3((x + nx) / 2, (y + ny) / 2, (z + nz) / 2);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx - x, ny - y, nz - z).normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
    parts.push(g.toNonIndexed());
    // Seitenäste
    if (Math.random() < 0.35 && y < top - 10) {
      const bx = (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 6);
      const bg = new THREE.BoxGeometry(0.5, 9, 0.5);
      bg.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x + bx / 2, y - 4, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.sign(bx) * 0.9), new THREE.Vector3(1, 1, 1)));
      parts.push(bg.toNonIndexed());
    }
    x = nx; z = nz; y = ny;
  }
  const merged = new THREE.BufferGeometry();
  let total = 0;
  for (const p of parts) total += p.getAttribute('position').count;
  const arr = new Float32Array(total * 3);
  let o = 0;
  for (const p of parts) {
    arr.set(p.getAttribute('position').array as Float32Array, o);
    o += p.getAttribute('position').count * 3;
  }
  merged.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const mesh = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ color: 0xd8e0ff, fog: false, transparent: true, toneMapped: false }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

// ---------------------------------------------------------------------------------------------
// Das Ganze
// ---------------------------------------------------------------------------------------------

export interface SkyState {
  /** Zeit 0..1 (0,5 = Mittag) */
  time: number;
  el: number;
  sunDir: THREE.Vector3;
  lightDir: THREE.Vector3;
  day: number;
  dusk: number;
  rain: number;
  mist: number;
  flash: number;
  eye: THREE.Vector3;
  forward: THREE.Vector3;
  top: THREE.Color;
  horizon: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  viewDistance: number;
}

export class Atmosphere {
  readonly sky = buildSky();
  readonly cascades: SunCascades;
  private clouds: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  private rainMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  private bolt = buildBolt();
  private boltT = 0;
  private splash: THREE.InstancedMesh;
  private splashes: { x: number; y: number; z: number; t: number }[] = [];
  private grid = 96;
  private drift = new THREE.Vector2();
  /** Wolkenschatten auf dem Spieler (0..1), für Ton und Anzeige */
  shadeHere = 0;
  /** Bewölkung 0..1 (ohne Regen) */
  cover = 0.35;

  constructor(private scene: THREE.Scene, sun: THREE.DirectionalLight, private groundAt: (x: number, z: number) => number) {
    this.cascades = new SunCascades(scene, sun);
    scene.add(this.sky, this.bolt);
    const sg = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    this.splash = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: 0xdfe9f3, transparent: true, opacity: 0.7, depthWrite: false }), 90);
    this.splash.frustumCulled = false;
    this.splash.count = 0;
    scene.add(this.splash);
    this.configure({ cascades: [40], shadowSize: 1024, softness: 1.5, ao: 'aus', cloudGrid: 96, cloudCell: 14, drops: 2000 });
  }

  configure(q: AtmoQuality): void {
    this.cascades.configure(q.cascades, q.shadowSize, q.softness);
    if (this.clouds) {
      this.scene.remove(this.clouds);
      this.clouds.geometry.dispose();
    }
    this.grid = q.cloudGrid;
    SUN[3] = q.cloudCell;
    this.clouds = buildClouds(q.cloudGrid);
    this.scene.add(this.clouds);
    if (this.rainMesh) {
      this.scene.remove(this.rainMesh);
      this.rainMesh.geometry.dispose();
    }
    this.rainMesh = buildRain(q.drops);
    this.scene.add(this.rainMesh);
  }

  /** Blitz einschlagen lassen (sichtbarer Strahl irgendwo vor dem Spieler) */
  strike(eye: THREE.Vector3, forward: THREE.Vector3): void {
    const a = Math.atan2(forward.z, forward.x) + (Math.random() - 0.5) * 2.2;
    const d = 140 + Math.random() * 260;
    const x = eye.x + Math.cos(a) * d;
    const z = eye.z + Math.sin(a) * d;
    this.bolt.position.set(x, 0, z);
    this.bolt.rotation.y = Math.random() * Math.PI * 2;
    this.boltT = 0.35;
  }

  update(s: SkyState, dt: number): void {
    const now = performance.now() / 1000;
    // Sonne
    SUN[0] = s.lightDir.x; SUN[1] = s.lightDir.y; SUN[2] = s.lightDir.z;
    this.cascades.update(s.eye, s.forward, s.lightDir, s.sunColor, s.sunIntensity);

    // Himmel
    const su = this.sky.material.uniforms;
    su.top.value.copy(s.top);
    su.horizon.value.copy(s.horizon);
    su.sunDir.value.copy(s.sunDir);
    su.glow.value.setHex(0xffd9a0).lerp(new THREE.Color(0xff8a40), s.dusk * 0.6).multiplyScalar(s.el > -0.15 ? 1 : 0);
    su.dusk.value = s.dusk;
    su.haze.value = Math.max(s.mist * 0.9, s.rain * 0.85);
    su.sunVis.value = (1 - Math.min(1, s.rain * 1.4)) * (1 - this.shadeHere * 0.85);
    this.sky.position.copy(s.eye);

    // Wolken: ziehen mit dem Wind; bei Regen dichter und dunkler
    const period = CLOUD_PERIOD * SUN[3];
    this.drift.x = (this.drift.x + dt * 3.2) % period;
    this.drift.y = (this.drift.y + dt * 1.15) % period;
    ATMO[0] = this.drift.x;
    ATMO[1] = this.drift.y;
    const cover = Math.max(this.cover, s.rain * 1.05, s.mist * 0.7);
    ATMO[2] = 0.75 - cover * 0.4;
    // Wolkenschatten nur bei Sonne; bei Regen ist ohnehin alles grau
    ATMO[3] = s.el > 0 ? 0.62 * (1 - s.rain) * THREE.MathUtils.smoothstep(s.el, 0.0, 0.2) : 0;
    if (this.clouds) {
      const cu = this.clouds.material.uniforms;
      const cell = SUN[3];
      cu.uOrigin.value.set(Math.floor((s.eye.x - this.drift.x) / cell) - this.grid / 2, Math.floor((s.eye.z - this.drift.y) / cell) - this.grid / 2);
      cu.uSunCol.value.copy(s.sunColor).multiplyScalar(Math.min(1.4, s.sunIntensity * 0.5) * (s.el > -0.05 ? 1 : 0.25));
      cu.uAmbTop.value.copy(s.top).lerp(new THREE.Color(0xffffff), 0.45).multiplyScalar(0.25 + s.day * 0.75);
      cu.uAmbBot.value.copy(s.horizon).multiplyScalar(0.72 + 0.2 * s.day).lerp(new THREE.Color(0x3a4048), s.rain * 0.5);
      cu.uAlbedo.value.setHex(0xffffff).lerp(new THREE.Color(0x7c8590), s.rain * 0.75);
      cu.uHorizon.value.copy(s.horizon);
      const span = (this.grid / 2) * cell;
      cu.uFade.value.set(span * 0.45, span * 0.95);
      cu.uFlash.value = s.flash;
    }

    // Wolkenschatten am Spieler: dieselbe Rechnung wie im Shader, aber grob (für den Himmel und das Licht)
    this.shadeHere += ((ATMO[3] > 0 ? this.cloudAbove(s.eye, s.lightDir) * ATMO[3] : 0) - this.shadeHere) * Math.min(1, dt * 2);

    // Nebel
    MIST[0] = s.mist * 0.035 + s.rain * 0.006;
    MIST[1] = 3 + s.mist * 10;
    MIST[2] = 0.09;

    // Regen
    if (this.rainMesh) {
      const ru = this.rainMesh.material.uniforms;
      ru.uTime.value = now;
      ru.uRain.value = s.rain < 0.03 ? 0 : 0.15 + s.rain * 0.85;
      ru.uCol.value.setRGB(0.62, 0.68, 0.76).multiplyScalar(0.35 + s.day * 0.65).lerp(new THREE.Color(1, 1, 1), s.flash * 0.6);
      this.rainMesh.visible = s.rain > 0.03;
    }
    this.tickSplashes(dt, s);

    // Blitzstrahl
    this.boltT = Math.max(0, this.boltT - dt);
    this.bolt.visible = this.boltT > 0 && (this.boltT > 0.22 || Math.floor(this.boltT * 40) % 2 === 0);
    (this.bolt.material as THREE.MeshBasicMaterial).opacity = Math.min(1, this.boltT * 5);
  }

  /** Grobe Wolkenprüfung auf der CPU: gleiche Rauschfunktion wie im Shader */
  private cloudAbove(p: THREE.Vector3, l: THREE.Vector3): number {
    if (l.y < 0.05) return 0;
    const t = (CLOUD_BASE - p.y) / l.y;
    const hx = p.x + l.x * t;
    const hz = p.z + l.z * t;
    const cell = SUN[3];
    const ci = Math.floor((hx - ATMO[0]) / cell);
    const cj = Math.floor((hz - ATMO[1]) / cell);
    const h = Math.min(52, Math.max(0, (cloudN(ci, cj) - ATMO[2]) * 230));
    return THREE.MathUtils.smoothstep(Math.floor(h / 4) * 4, 0, 16);
  }

  private tickSplashes(dt: number, s: SkyState): void {
    const want = s.rain > 0.1 ? Math.floor(s.rain * 14 * 60 * dt + Math.random()) : 0;
    for (let k = 0; k < want && this.splashes.length < 90; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.5 + Math.sqrt(Math.random()) * 11;
      const x = s.eye.x + Math.cos(a) * r;
      const z = s.eye.z + Math.sin(a) * r;
      this.splashes.push({ x, y: this.groundAt(x, z) + 0.02, z, t: 0 });
    }
    const m = new THREE.Matrix4();
    let n = 0;
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const sp = this.splashes[i];
      sp.t += dt;
      if (sp.t > 0.28) {
        this.splashes.splice(i, 1);
        continue;
      }
      // Zwei, drei kleine Würfel springen hoch und fallen zurück
      const k = sp.t / 0.28;
      for (let j = 0; j < 3 && n < 90; j++) {
        const ang = j * 2.1 + sp.x;
        const off = k * 0.18;
        const y = sp.y + Math.sin(k * Math.PI) * (0.12 + j * 0.04);
        const sc = 1 - k * 0.6;
        m.makeScale(sc, sc, sc).setPosition(sp.x + Math.cos(ang) * off, y, sp.z + Math.sin(ang) * off);
        this.splash.setMatrixAt(n++, m);
      }
    }
    this.splash.count = n;
    this.splash.instanceMatrix.needsUpdate = true;
    (this.splash.material as THREE.MeshBasicMaterial).color.setRGB(0.85, 0.9, 0.95).multiplyScalar(0.35 + s.day * 0.65);
  }
}

// CPU-Fassung von wkCloudN (für den Wolkenschatten am Spieler)
function hash(x: number, y: number): number {
  const fr = (v: number) => v - Math.floor(v);
  let a = fr(x * 0.1031), b = fr(y * 0.1031), c = fr(x * 0.1031);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return fr((a + b) * c);
}
function vn(cx: number, cy: number, s: number): number {
  const per = CLOUD_PERIOD / s;
  const gx = cx / s, gy = cy / s;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  let fx = gx - ix, fy = gy - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const md = (v: number) => ((v % per) + per) % per;
  const a = hash(md(ix), md(iy)), b = hash(md(ix + 1), md(iy)), c = hash(md(ix), md(iy + 1)), d = hash(md(ix + 1), md(iy + 1));
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
export function cloudN(cx: number, cy: number): number {
  return vn(cx, cy, 64) * 0.34 + vn(cx, cy, 16) * 0.36 + vn(cx, cy, 8) * 0.18 + vn(cx, cy, 4) * 0.12;
}

// ---------------------------------------------------------------------------------------------
// Umgebungsverdeckung (GTAO) als Nachbearbeitung; auf «Niedrig» wird direkt gezeichnet
// ---------------------------------------------------------------------------------------------

export class PostFx {
  private composer: EffectComposer | null = null;
  private gtao: GTAOPass | null = null;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, private mode: AtmoQuality['ao'], samples: number) {
    if (mode === 'aus') return;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const depth = new THREE.DepthTexture(size.x, size.y);
    depth.type = THREE.UnsignedIntType;
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples, depthTexture: depth });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    // Erst ohne G-Buffer bauen (sonst stolpert three r180 über das fehlende normalRenderTarget), dann die Tiefe
    // des Hauptbildes übergeben: die Normalen rechnet GTAO daraus, ohne die Szene ein zweites Mal zu zeichnen
    const gtao = new GTAOPass(scene, camera, size.x, size.y);
    gtao.setGBuffer(depth);
    gtao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.6, thickness: 1.2, scale: 1.0, samples: mode === 'voll' ? 16 : 10, distanceFallOff: 1.0 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: mode === 'voll' ? 16 : 8 });
    gtao.blendIntensity = 0.85;
    if (mode === 'halb') {
      // Verdeckung in halber Auflösung rechnen (das Bild selbst bleibt scharf)
      const set = gtao.setSize.bind(gtao);
      gtao.setSize = (w: number, h: number) => set(Math.ceil(w / 2), Math.ceil(h / 2));
    }
    this.gtao = gtao;
    this.composer.addPass(gtao);
    this.composer.addPass(new OutputPass());
  }

  setSize(w: number, h: number): void {
    if (!this.composer) return;
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
  }

  render(): void {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  get enabled(): boolean {
    return this.mode !== 'aus' && !!this.gtao;
  }
}
