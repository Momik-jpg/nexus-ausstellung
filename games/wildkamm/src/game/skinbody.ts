// Durchgehender, glatter Körper der Spielfigur: ein einziges Netz aus einem Distanzfeld (weich verschmolzene
// Ellipsoide und Kapseln), mit Marching Cubes in ein Dreiecksnetz verwandelt. Jede Ecke hängt gewichtet an den
// Gelenken der Blockfigur, so biegt sich der Körper an Knie, Ellbogen, Hüfte, Schulter und Hals mit, statt
// aus einzelnen Teilen zu bestehen. Zubehör (Haar, Stirnband, Gurt, Sohlen) bleibt fest an seinem Gelenk.
import * as THREE from 'three';
import * as MC from 'three/examples/jsm/objects/MarchingCubes.js';

// Die Typen beschreiben die Tabellen falsch; es sind flache Int32Arrays (Bourke)
const edgeTable = (MC as unknown as { edgeTable: Int32Array }).edgeTable;
const triTable = (MC as unknown as { triTable: Int32Array }).triTable;

type V3 = [number, number, number];

export const SKIN = 0xd29c72, TUNIC = 0xb5803f, TUNIC2 = 0x9c6e3c, PANTS = 0x6f5c44, BOOT = 0x4e3826;

interface Prim {
  /** Ellipsoid (c, r) oder Kapsel mit Radius r0 bei a und r1 bei b */
  kind: 'e' | 'c';
  c?: V3;
  r?: V3;
  a?: V3;
  b?: V3;
  r0?: number;
  r1?: number;
  /** Gruppen, in denen der Teil weich verschmilzt; zwischen Gruppen gilt die harte Vereinigung */
  groups: string[];
  joints: [string, number][];
  color: number;
}

const prims: Prim[] = [];
const E = (c: V3, r: V3, groups: string[], joints: [string, number][], color: number) => prims.push({ kind: 'e', c, r, groups, joints, color });
const C = (a: V3, b: V3, r0: number, r1: number, groups: string[], joints: [string, number][], color: number) =>
  prims.push({ kind: 'c', a, b, r0, r1, groups, joints, color });

// Rumpf, Hals, Kopf: eine Gruppe
E([0, 1.3, 0.01], [0.245, 0.22, 0.155], ['core'], [['body', 1]], TUNIC);
E([0, 1.12, 0.01], [0.205, 0.2, 0.14], ['core'], [['body', 1]], TUNIC);
E([0, 0.9, 0.01], [0.225, 0.15, 0.16], ['core'], [['body', 1]], TUNIC2);
E([0, 1.46, 0.0], [0.24, 0.09, 0.135], ['core'], [['body', 1]], TUNIC);
C([0, 1.5, 0.0], [0, 1.73, 0.01], 0.072, 0.066, ['core'], [['body', 0.65], ['head', 0.35]], SKIN);
E([0, 1.82, 0.01], [0.148, 0.168, 0.158], ['core'], [['head', 1]], SKIN);
E([0, 1.745, 0.03], [0.112, 0.092, 0.118], ['core'], [['head', 1]], SKIN);
for (const s of [1, -1]) {
  const L = s > 0 ? 'L' : 'R';
  // Schulter gehört zu Rumpf und Arm: beide Seiten gehen weich in sie über
  E([s * 0.27, 1.45, 0], [0.09, 0.08, 0.088], ['core', 'arm' + L], [['arm' + L, 0.6], ['body', 0.4]], TUNIC);
  C([s * 0.3, 1.45, 0], [s * 0.34, 1.2, 0], 0.07, 0.06, ['arm' + L], [['arm' + L, 1]], TUNIC);
  C([s * 0.34, 1.2, 0], [s * 0.35, 0.96, 0.01], 0.056, 0.046, ['arm' + L], [['hand' + L, 1]], SKIN);
  E([s * 0.35, 0.89, 0.02], [0.046, 0.062, 0.052], ['arm' + L], [['hand' + L, 1]], SKIN);
  E([s * 0.325, 0.905, 0.058], [0.018, 0.032, 0.02], ['arm' + L], [['hand' + L, 1]], SKIN);
  // Oberschenkelansatz gehört zu Hüfte und Bein
  E([s * 0.115, 0.86, 0], [0.11, 0.1, 0.112], ['core', 'leg' + L], [['leg' + L, 0.7], ['body', 0.3]], PANTS);
  C([s * 0.12, 0.86, 0], [s * 0.125, 0.5, 0], 0.104, 0.084, ['leg' + L], [['leg' + L, 1]], PANTS);
  C([s * 0.125, 0.5, 0], [s * 0.125, 0.31, -0.005], 0.082, 0.076, ['leg' + L], [['leg' + L + '_shin', 1]], PANTS);
  E([s * 0.125, 0.4, -0.025], [0.08, 0.1, 0.08], ['leg' + L], [['leg' + L + '_shin', 1]], PANTS);
  // Stiefel: Schaft und Fuss
  C([s * 0.125, 0.31, -0.005], [s * 0.125, 0.1, 0.0], 0.088, 0.08, ['leg' + L], [['leg' + L + '_shin', 1]], BOOT);
  E([s * 0.125, 0.068, 0.05], [0.078, 0.062, 0.145], ['leg' + L], [['leg' + L + '_shin', 1]], BOOT);
}

const GROUPS = [...new Set(prims.flatMap((p) => p.groups))];
const GROUP_PRIMS = GROUPS.map((g) => prims.flatMap((p, i) => (p.groups.includes(g) ? [i] : [])));
const K = 0.035;

function primDist(p: Prim, x: number, y: number, z: number): number {
  if (p.kind === 'e') {
    // Näherung für Ellipsoide (Inigo Quilez), gut genug nahe der Oberfläche
    const [cx, cy, cz] = p.c!, [rx, ry, rz] = p.r!;
    const qx = (x - cx) / rx, qy = (y - cy) / ry, qz = (z - cz) / rz;
    const k0 = Math.sqrt(qx * qx + qy * qy + qz * qz);
    const k1 = Math.sqrt((qx * qx) / (rx * rx) + (qy * qy) / (ry * ry) + (qz * qz) / (rz * rz));
    return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
  }
  const [ax, ay, az] = p.a!, [bx, by, bz] = p.b!;
  const vx = bx - ax, vy = by - ay, vz = bz - az;
  const t = Math.min(1, Math.max(0, ((x - ax) * vx + (y - ay) * vy + (z - az) * vz) / (vx * vx + vy * vy + vz * vz)));
  const dx = x - ax - vx * t, dy = y - ay - vy * t, dz = z - az - vz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (p.r0! + (p.r1! - p.r0!) * t);
}

function smin(a: number, b: number): number {
  const h = Math.max(K - Math.abs(a - b), 0) / K;
  return Math.min(a, b) - h * h * K * 0.25;
}

const dist = new Float32Array(prims.length);
function field(x: number, y: number, z: number): number {
  for (let i = 0; i < prims.length; i++) dist[i] = primDist(prims[i], x, y, z);
  let out = Infinity;
  for (const list of GROUP_PRIMS) {
    let v = dist[list[0]];
    for (let q = 1; q < list.length; q++) v = smin(v, dist[list[q]]);
    out = Math.min(out, v);
  }
  return out;
}

let cached: { geo: THREE.BufferGeometry; joints: string[] } | null = null;

/** Netz des Körpers in Figurkoordinaten (Füsse auf 0, Blick nach +z) mit Farben und Gelenkgewichten */
export function bodyGeometry(): { geo: THREE.BufferGeometry; joints: string[] } {
  if (cached) return cached;
  const h = 0.028;
  const x0 = -0.46, y0 = -0.02, z0 = -0.22;
  const nx = Math.ceil(0.92 / h) + 1, ny = Math.ceil(2.0 / h) + 1, nz = Math.ceil(0.46 / h) + 1;
  const F = new Float32Array(nx * ny * nz);
  const id = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  // Erst grob (jede 4. Probe): weit weg vom Körper muss das Feld nicht fein berechnet werden
  const S = 4;
  const cx = Math.ceil(nx / S) + 1, cy = Math.ceil(ny / S) + 1, cz = Math.ceil(nz / S) + 1;
  const coarse = new Float32Array(cx * cy * cz);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) coarse[(k * cy + j) * cx + i] = field(x0 + i * S * h, y0 + j * S * h, z0 + k * S * h);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const c = coarse[(Math.round(k / S) * cy + Math.round(j / S)) * cx + Math.round(i / S)];
        F[id(i, j, k)] = c > 0.12 ? c : field(x0 + i * h, y0 + j * h, z0 + k * h);
      }
  const pos: number[] = [];
  const idx: number[] = [];
  const edgeCache = new Map<number, number>();
  // Ecken- und Kantenordnung nach Paul Bourke
  const CO = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
  const ED = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  const vert = new Array<number>(12);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let ci = 0;
        for (let c = 0; c < 8; c++) if (F[id(i + CO[c][0], j + CO[c][1], k + CO[c][2])] < 0) ci |= 1 << c;
        const em = edgeTable[ci];
        if (!em) continue;
        for (let e = 0; e < 12; e++) {
          if (!(em & (1 << e))) continue;
          const A = CO[ED[e][0]], B = CO[ED[e][1]];
          const ia = id(i + A[0], j + A[1], k + A[2]), ib = id(i + B[0], j + B[1], k + B[2]);
          const key = ia < ib ? ia * 8 + (ib - ia === 1 ? 0 : ib - ia === nx ? 1 : 2) : ib * 8 + (ia - ib === 1 ? 0 : ia - ib === nx ? 1 : 2);
          let v = edgeCache.get(key);
          if (v === undefined) {
            const fa = F[ia], fb = F[ib];
            const t = fa / (fa - fb);
            pos.push(x0 + (i + A[0] + (B[0] - A[0]) * t) * h, y0 + (j + A[1] + (B[1] - A[1]) * t) * h, z0 + (k + A[2] + (B[2] - A[2]) * t) * h);
            v = pos.length / 3 - 1;
            edgeCache.set(key, v);
          }
          vert[e] = v;
        }
        for (let t = ci * 16; triTable[t] !== -1; t += 3) idx.push(vert[triTable[t]], vert[triTable[t + 1]], vert[triTable[t + 2]]);
      }
  const n = pos.length / 3;
  const nor = new Float32Array(n * 3), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const joints = [...new Set(prims.flatMap((p) => p.joints.map((j) => j[0])))];
  const c = new THREE.Color();
  const jw = new Float32Array(joints.length);
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    // Normale aus dem Feldgradienten: glatt ohne Facetten
    const e = 0.004;
    const gx = field(x + e, y, z) - field(x - e, y, z), gy = field(x, y + e, z) - field(x, y - e, z), gz = field(x, y, z + e) - field(x, y, z - e);
    const gl = Math.hypot(gx, gy, gz) || 1;
    nor[v * 3] = gx / gl;
    nor[v * 3 + 1] = gy / gl;
    nor[v * 3 + 2] = gz / gl;
    field(x, y, z);
    let dmin = Infinity;
    for (let i = 0; i < prims.length; i++) dmin = Math.min(dmin, dist[i]);
    // Farbe: scharf vom nächsten Teil (klare Grenzen an Handgelenk, Saum, Stiefel), nur ein schmaler Übergang
    let r = 0, g = 0, b = 0, cw = 0;
    jw.fill(0);
    for (let i = 0; i < prims.length; i++) {
      const wc = Math.exp(-(dist[i] - dmin) / 0.004);
      c.setHex(prims[i].color);
      r += c.r * wc;
      g += c.g * wc;
      b += c.b * wc;
      cw += wc;
      // Gelenkgewichte weicher, damit Knie und Ellbogen sich rund biegen
      const wj = Math.exp(-(dist[i] - dmin) / 0.03);
      for (const [jn, f] of prims[i].joints) jw[joints.indexOf(jn)] += wj * f;
    }
    col[v * 3] = r / cw;
    col[v * 3 + 1] = g / cw;
    col[v * 3 + 2] = b / cw;
    const order = [...jw.keys()].sort((p, q) => jw[q] - jw[p]).slice(0, 4);
    let sum = 0;
    for (const o of order) sum += jw[o];
    order.forEach((o, q) => {
      si[v * 4 + q] = o;
      sw[v * 4 + q] = sum > 0 ? jw[o] / sum : q === 0 ? 1 : 0;
    });
  }
  // Wicklung so drehen, dass die Flächen nach aussen zeigen (Gradient zeigt aus dem Körper)
  if (idx.length) {
    const p = (q: number) => new THREE.Vector3(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]);
    let agree = 0;
    for (let t = 0; t < Math.min(idx.length, 3000); t += 3) {
      const a = p(idx[t]), b = p(idx[t + 1]), cc = p(idx[t + 2]);
      const fn = b.sub(a).cross(cc.sub(a));
      agree += Math.sign(fn.x * nor[idx[t] * 3] + fn.y * nor[idx[t] * 3 + 1] + fn.z * nor[idx[t] * 3 + 2]);
    }
    if (agree < 0) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(idx);
  cached = { geo, joints };
  return cached;
}

/** Hängt den Körper als SkinnedMesh an die Figur: die Gelenke der Blockfigur sind die Knochen */
export function attachBody(root: THREE.Object3D, parts: Map<string, THREE.Object3D>, material: THREE.Material): THREE.SkinnedMesh {
  const { geo, joints } = bodyGeometry();
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.name = 'koerper';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  root.add(mesh);
  root.updateMatrixWorld(true);
  const bones = joints.map((n) => parts.get(n)!) as unknown as THREE.Bone[];
  mesh.bind(new THREE.Skeleton(bones), mesh.matrixWorld);
  return mesh;
}

/** Wie ein Strahl von vorn (+z) auf den Körper: z der Oberfläche bei (x, y), damit Augen und Co. aufsitzen */
export function surfaceZ(x: number, y: number): number {
  let z = 0.45;
  while (z > -0.3 && field(x, y, z) > 0) z -= 0.002;
  return z;
}

/** Dasselbe seitlich (Strahl von aussen entlang x, Vorzeichen s): x der Oberfläche bei (y, z) */
export function surfaceX(s: number, y: number, z: number): number {
  let x = 0.5 * s;
  while (Math.abs(x) > 0 && field(x, y, z) > 0) x -= 0.002 * s;
  return x;
}
