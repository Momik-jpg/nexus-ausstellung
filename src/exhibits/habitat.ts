// Boden aus Blöcken für die Kreaturen in Raum 01. Die Texturen sind eigene Zeichnungen (16 × 16 Pixel), nichts stammt aus
// Minecraft. Dazu das Licht wie im Spiel: Jede Würfelseite hat eine feste Helligkeit, statt dass Lampen sie beleuchten.
import * as THREE from 'three';

export type Ground = 'stein' | 'leere' | 'sumpf' | 'sand' | 'schnee' | 'moos';

/** 0 = Licht der Ausstellung, 1 = Licht wie im Spiel; gilt für alle Werkstoffe aus inGameLight() */
export const gameLight = { value: 1 };

/**
 * Blendet die Beleuchtung eines Werkstoffs auf die feste Flächenhelligkeit des Spiels um. Blöcke: oben 1, Nord/Süd 0,8,
 * Ost/West 0,6, unten 0,5. Kreaturen: zwei feste Richtungen über Grundlicht 0,4. Gerechnet wird wie dort mit den
 * unveränderten Farbwerten der Textur.
 */
export function inGameLight<T extends THREE.MeshStandardMaterial>(m: T, block = false): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.uGame = gameLight;
    s.fragmentShader = `uniform float uGame;\n${s.fragmentShader}`.replace('#include <opaque_fragment>', `{
      vec3 gN = inverseTransformDirection(normal, viewMatrix);
      ${block
    ? 'vec3 gW = gN * gN; float gS = gW.x * 0.6 + gW.z * 0.8 + gW.y * (gN.y > 0.0 ? 1.0 : 0.5);'
    : 'float gS = min(1.0, 0.4 + 0.6 * (max(0.0, dot(gN, normalize(vec3(0.2, 1.0, 0.7)))) + max(0.0, dot(gN, normalize(vec3(-0.2, 1.0, -0.7))))));'}
      vec3 gC = pow(max(pow(max(diffuseColor.rgb, 0.0), vec3(1.0 / 2.2)) * gS, 0.0), vec3(2.2)) + totalEmissiveRadiance;
      outgoingLight = mix(outgoingLight, gC, uGame);
    }
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `spiellicht-${block}`;
  return m;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Pixelbild aus Flecken: grobes Muster aus 2 × 2 Zellen, darüber wenige einzelne Pixel */
function tile(seed: number, colors: string[], paint?: (x: number, y: number, r: number) => string | null | undefined, clear = false): THREE.CanvasTexture {
  let s = seed * 7919 + 17;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const cells = Array.from({ length: 64 }, () => Math.floor(rnd() * rnd() * colors.length));
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d')!, img = g.createImageData(16, 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const r = rnd(), jitter = r < 0.14 ? Math.floor(r * 100) % colors.length : cells[(y >> 1) * 8 + (((x + (y >> 1) % 2) >> 1) % 8)];
    const own = paint?.(x, y, r);
    if (own === null || (clear && own === undefined)) continue;
    const [R, G, B] = rgb(own ?? colors[jitter]);
    img.data.set([R, G, B, 255], (y * 16 + x) * 4);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const STONE = ['#7c7c80', '#747478', '#86868a', '#696a6e'], DIRT = ['#7d5a3c', '#6f4f34', '#8a6646', '#604329'];
/** Ausgefranster Rand der Oberseite an den Seitenflächen */
const edge = (depth: number, colors: string[]) => (x: number, y: number) => (y < depth + ((x * 7 + (x >> 1) * 5) % 3) ? colors[(x * 3 + y) % colors.length] : undefined);
interface Look { top: () => THREE.Texture; side: () => THREE.Texture; plant: () => THREE.Texture }
const stem = (blades: number[], color: (y: number, x: number) => string) => (x: number, y: number) => (blades[x] && y >= 16 - blades[x] ? color(y, x) : undefined);
const LOOKS: Record<Ground, Look> = {
  // Höhlenstein mit violettem Kristall
  stein: { top: () => tile(3, STONE), side: () => tile(4, STONE),
    plant: () => tile(5, ['#a35ce0'], stem([0, 0, 0, 5, 7, 0, 10, 14, 12, 6, 0, 8, 9, 4, 0, 0], (y, x) => (x % 3 === 0 ? '#d9a8ff' : y % 5 === 0 ? '#c184f5' : x % 2 ? '#a35ce0' : '#7a3cb8')), true) },
  // Blasser Stein vom Rand der Welt, dunkle Halme
  leere: { top: () => tile(8, ['#d9dba2', '#cfd196', '#e2e4b0', '#c3c587']), side: () => tile(9, ['#d9dba2', '#cfd196', '#e2e4b0', '#bdbf82']),
    plant: () => tile(10, ['#5a3a78'], stem([0, 0, 0, 0, 0, 6, 0, 15, 15, 0, 9, 0, 0, 0, 0, 0], (y, x) => (y < 4 ? '#c9a2ee' : x % 2 ? '#6d4a8c' : '#523468')), true) },
  // Nasses Gras auf Erde, rote Pilze
  sumpf: { top: () => tile(12, ['#5d7038', '#54662f', '#677b41', '#4a5b29']), side: () => tile(13, DIRT, edge(3, ['#5d7038', '#54662f', '#4a5b29'])),
    plant: () => tile(14, ['#b8322a'], (x, y) => (y > 9 && y < 16 && (x === 7 || x === 8) ? '#d8cdb4' : y >= 6 && y <= 9 && x >= 4 && x <= 11 && !(y === 6 && (x < 6 || x > 9)) ? ((x * 5 + y * 3) % 7 === 0 ? '#f0e4d8' : y === 9 ? '#8f231f' : '#b8322a') : undefined), true) },
  // Sand, vertrockneter Strauch
  sand: { top: () => tile(16, ['#dccfa0', '#d5c795', '#e3d7ab', '#ccbd89']), side: () => tile(17, ['#d9cc9c', '#d2c391', '#e0d3a6', '#c8b985']),
    plant: () => tile(18, ['#8a6236'], (x, y) => (y > 5 && (x === 7 + ((y >> 2) % 2) || (y < 13 && (x === 7 - (13 - y) || x === 8 + (13 - y))) || (y < 10 && (x === 5 + (y % 2) || x === 11 - (y % 2)))) ? (y % 3 ? '#8a6236' : '#6b4a27') : undefined), true) },
  // Schnee auf Erde, Eiszapfen
  schnee: { top: () => tile(20, ['#eef4f6', '#e6eef2', '#f6fafb', '#dde8ee']), side: () => tile(21, DIRT, edge(3, ['#eef4f6', '#e6eef2', '#dde8ee'])),
    plant: () => tile(22, ['#a9d4f2'], stem([0, 0, 0, 3, 6, 5, 0, 13, 11, 8, 0, 6, 4, 0, 0, 0], (y, x) => (x % 3 === 1 ? '#d8eefb' : (x + y) % 4 ? '#a9d4f2' : '#86bde6')), true) },
  // Moos auf Stein, Gras
  moos: { top: () => tile(24, ['#66803a', '#5c7533', '#728c43', '#53692d']), side: () => tile(25, STONE, edge(3, ['#66803a', '#5c7533', '#53692d'])),
    plant: () => tile(26, ['#6f9a3c'], stem([0, 0, 5, 0, 9, 12, 0, 14, 7, 0, 11, 6, 9, 0, 4, 0], (y, x) => (y < 6 ? '#93bd57' : x % 2 ? '#6f9a3c' : '#5a8230')), true) }
};

export interface Habitat { group: THREE.Group; top: number; set(g: Ground): void }

/** Bodenstück aus zwölf halbhohen Blöcken (4 × 4 ohne Ecken), ein Block ist einen Meter breit */
export function createHabitat(): Habitat {
  const top = 0.5;
  const group = new THREE.Group();
  const mat = (opts: THREE.MeshStandardMaterialParameters = {}) => inGameLight(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.5, ...opts }), true);
  const topMat = mat(), sideMat = mat(), plantMat = mat({ alphaTest: 0.5, side: THREE.DoubleSide });
  const cells: [number, number][] = [];
  for (let x = -2; x < 2; x++) for (let z = -2; z < 2; z++) if (Math.abs(x + 0.5) + Math.abs(z + 0.5) < 3) cells.push([x + 0.5, z + 0.5]);
  const geo = new THREE.BoxGeometry(1, top, 1);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  // Von den Seiten ist nur die obere Hälfte des Blocks zu sehen
  for (let i = 0; i < 24; i++) if (i < 8 || i >= 16) uv.setY(i, 0.5 + uv.getY(i) / 2);
  const blocks = new THREE.InstancedMesh(geo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat], cells.length);
  const m = new THREE.Matrix4();
  cells.forEach(([x, z], i) => blocks.setMatrixAt(i, m.makeTranslation(x, top / 2, z)));
  blocks.castShadow = blocks.receiveShadow = true;
  group.add(blocks);
  // Bewuchs: gekreuzte Flächen wie im Spiel, am Rand, damit er der Kreatur nicht im Weg steht
  const spots: [number, number, number][] = [[-1.55, -0.62, 0.9], [-0.6, -1.62, 0.75], [1.6, 0.68, 0.7], [0.72, 1.7, 0.45]];
  const cross = new THREE.PlaneGeometry(1, 1);
  const plants = new THREE.InstancedMesh(cross, plantMat, spots.length * 2);
  const turn = new THREE.Matrix4(), size = new THREE.Matrix4();
  spots.forEach(([x, z, s], i) => [1, 3].forEach((k, n) => plants.setMatrixAt(i * 2 + n, m.makeTranslation(x, top + s / 2, z).multiply(turn.makeRotationY(k * Math.PI / 4)).multiply(size.makeScale(s, s, s)))));
  group.add(plants);
  const made = new Map<Ground, { top: THREE.Texture; side: THREE.Texture; plant: THREE.Texture }>();
  return {
    group, top,
    set(g) {
      const look = LOOKS[g];
      let t = made.get(g);
      if (!t) made.set(g, (t = { top: look.top(), side: look.side(), plant: look.plant() }));
      topMat.map = t.top; sideMat.map = t.side; plantMat.map = t.plant;
      topMat.needsUpdate = sideMat.needsUpdate = plantMat.needsUpdate = true;
    }
  };
}

/** Graue Figur zum Grössenvergleich: 1,8 Blöcke hoch, Aufteilung in Kopf, Rumpf, Arme und Beine wie bei einer Spielfigur */
export function createPlayer(): THREE.Group {
  const g = new THREE.Group();
  const k = 1.8 / 32;
  const m = inGameLight(new THREE.MeshStandardMaterial({ color: 0xa9adb3, roughness: 0.9 }));
  const part = (w: number, h: number, d: number, x: number, y: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w * k, h * k, d * k), m);
    b.position.set(x * k, (y + h / 2) * k, 0);
    b.castShadow = b.receiveShadow = true;
    g.add(b);
  };
  part(8, 8, 8, 0, 24); part(8, 12, 4, 0, 12);
  for (const s of [-1, 1]) { part(3.9, 12, 3.9, s * 6, 12); part(3.9, 12, 3.9, s * 2, 0); }
  return g;
}
