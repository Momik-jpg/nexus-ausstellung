import * as THREE from 'three';

// Leises Leben in den Räumen: Dampf im Abzug (01) und über der Teetasse (06) sowie ein Mobile aus Papierfliegern (07).
// Alles bewegt sich langsam und stetig, nichts blinkt. Mit «Bewegung reduzieren» steht es still.

/** Dampffahne; der Ursprung liegt auf der Flüssigkeit */
export function createSteam(height: number, color = 0xe7ebe9, strength = 0.34): { mesh: THREE.Mesh; update(t: number): void } {
  const uTime = { value: 7 };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime, uColor: { value: new THREE.Color(color) }, uStrength: { value: strength } },
    // Die Fläche dreht sich um die Hochachse zur Kamera
    vertexShader: /* glsl */ `
      centroid varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 o = modelMatrix * vec4(0.0, position.y, 0.0, 1.0);
        vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - o.xyz));
        gl_Position = projectionMatrix * viewMatrix * vec4(o.xyz + r * position.x, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uStrength;
      uniform vec3 uColor;
      centroid varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        float y = clamp(vUv.y, 0.0, 1.0), t = mod(uTime, 512.0);
        // Begrenzt: Bei Kantenglättung liegt die Pixelmitte am Rand ausserhalb, y wird dort grösser als 1
        // Die Fahne pendelt nach oben hin stärker und wird breiter
        float x = (vUv.x - 0.5) * 2.0 + (n(vec2(3.0, y * 2.2 - t * 0.22)) - 0.5) * 1.1 * y;
        float breit = 0.16 + 0.5 * y;
        float a = exp(-x * x / (breit * breit)) * smoothstep(0.0, 0.08, y) * pow(max(1.0 - y, 0.0), 1.3);
        a *= 0.3 + 0.9 * n(vec2(x * 2.4 + 9.0, y * 4.5 - t * 0.42)) * n(vec2(x * 4.0, y * 8.0 - t * 0.6) + 31.0) * 1.6;
        a *= smoothstep(1.0, 0.7, abs(vUv.x - 0.5) * 2.0);
        gl_FragColor = vec4(uColor, a * uStrength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(height * 0.4, height, 1, 10).translate(0, height / 2, 0), mat);
  mesh.name = 'dampf';
  mesh.frustumCulled = false;
  return { mesh, update: (t) => { uTime.value = t; } };
}

/** Papierflieger: Rumpf nach unten gefaltet, zwei Flügel. Spitze zeigt nach +Z, 0,34 m lang */
function planeGeometry(): THREE.BufferGeometry {
  const nose = [0, 0, 0.17], tail = [0, 0, -0.17], keel = [0, -0.055, -0.15], g = new THREE.BufferGeometry();
  const tri: number[][] = [];
  for (const s of [-1, 1]) {
    const edge = [s * 0.012, 0, -0.17], wing = [s * 0.14, 0.028, -0.17], fold = [s * 0.075, 0.012, -0.17];
    tri.push(nose, edge, fold, nose, fold, wing, nose, tail, keel);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3));
  g.computeVertexNormals();
  return g;
}

/** Mobile: Querstange an der Decke, daran fünf Papierflieger an Fäden. `top` = Höhe der Aufhängung */
export function createPaperPlanes(top: number): { root: THREE.Group; update(t: number): void } {
  const root = new THREE.Group(), turn = new THREE.Group();
  // Dreht sich, darum ohne festen Schatten im vorberechneten Licht (modelle/raeume/exponate.cjs lässt es aus)
  root.name = 'mobile';
  const wire = new THREE.MeshStandardMaterial({ color: 0x6d6a64, roughness: 0.5, metalness: 0.6 });
  const rod = (r: number, l: number, x: number, y: number, z: number, flat = false) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 8), wire);
    m.position.set(x, y, z);
    if (flat) m.rotation.z = Math.PI / 2;
    return m;
  };
  root.add(rod(0.004, 0.5, 0, top - 0.25, 0));
  turn.position.y = top - 0.5;
  const cross = rod(0.007, 1.5, 0, 0, 0, true), cross2 = rod(0.007, 1.5, 0, -0.002, 0, true);
  cross2.rotation.set(Math.PI / 2, 0, 0);
  turn.add(cross, cross2);
  root.add(turn);
  const geo = planeGeometry();
  const planes = [[0.72, 0, 0.55, 0xe9e4d8], [-0.72, 0, 0.8, 0xd98a5a], [0, 0.72, 0.95, 0x7fa6b8], [0, -0.72, 0.65, 0xe9e4d8], [0, 0, 1.2, 0xd9b95a]].map(([x, z, l, color], i) => {
    const hang = new THREE.Group();
    hang.position.set(x, 0, z);
    // Fäden etwas dicker als in Wirklichkeit, damit sie aus der Ferne nicht flimmern
    hang.add(rod(0.0025, l, 0, -l / 2, 0));
    const p = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide }));
    p.position.y = -l;
    p.scale.setScalar(1.25);
    p.castShadow = true;
    // Auf der Kreisbahn fliegt jeder Flieger tangential
    p.rotation.set(-0.08, Math.atan2(-z, x) + (i === 4 ? 0.6 : 0), -0.16);
    hang.add(p);
    turn.add(hang);
    return { hang, i };
  });
  return {
    root,
    update(t) {
      turn.rotation.y = t * 0.07;
      for (const { hang, i } of planes) { hang.rotation.x = 0.035 * Math.sin(t * 0.6 + i * 1.9); hang.rotation.z = 0.03 * Math.sin(t * 0.47 + i * 2.7); }
    }
  };
}
