#!/usr/bin/env node
// Baut aus den Modellquellen (*.sculta, *.pipe) die Datei public/models/ausstellung.pack.
//
//   SCULTA=sculta BOB=bob BOB_TMP=/tmp/bob node modelle/bauen.mjs
//
// Sculta (github.com/wrong-nebula/sculta) und Bob (github.com/Bndrwe/bob) sind Kommandozeilenprogramme und kein Teil
// dieses Projekts. Sie erzeugen je Quelle ein GLB; dieses Skript fasst die Bauteile zusammen: je Gruppe («rack», «bot» …)
// und Material ein Netz, Punkte auf 16 Bit und Normalen auf 8 Bit gerundet (KHR_mesh_quantization), gepackt mit gzip.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'public', 'models', 'ausstellung.pack');
const SCULTA = process.env.SCULTA ?? 'sculta', BOB = process.env.BOB ?? 'bob';
const tmp = mkdtempSync(join(tmpdir(), 'nexus-modelle-'));
const bobTmp = process.env.BOB_TMP ?? tmp;

const SOURCES = ['server', 'ferrum', 'agenten', 'uhr', 'spielhalle', 'klasse', 'waffenkammer', 'tresor', 'labor', 'raum', 'theater'];
/** Diese Bauteile bewegen sich einzeln und bleiben darum eigene Gruppen */
const SINGLE = new Set(['uhr/rad_gross', 'uhr/rad_mittel', 'uhr/rad_klein', 'uhr/zeiger_stunde', 'uhr/zeiger_minute', 'uhr/zeiger_sekunde']);

function build(name) {
  if (name === 'theater') {
    const src = join(bobTmp, 'nexus-theater.pipe'), glb = join(bobTmp, 'nexus-theater.glb');
    writeFileSync(src, readFileSync(join(here, 'theater.pipe')));
    chmodSync(src, 0o644);
    execFileSync(BOB, ['eval', '--scene', '-q', '--out', glb, src], { stdio: 'inherit' });
    return readFileSync(glb);
  }
  const glb = join(tmp, `${name}.glb`);
  const code = readFileSync(join(here, '_material.sculta'), 'utf8') + readFileSync(join(here, `${name}.sculta`), 'utf8');
  execFileSync(SCULTA, ['eval', '--scene', '--no-fs', '--strict', '--out', glb], { input: code, stdio: ['pipe', 'ignore', 'inherit'] });
  return readFileSync(glb);
}

function* parts(buf) {
  const n = buf.readUInt32LE(12), json = JSON.parse(buf.subarray(20, 20 + n).toString()), bin = buf.subarray(28 + n);
  const read = (i) => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView];
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], k = { SCALAR: 1, VEC3: 3 }[a.type];
    if (!T || !k || v.byteStride) throw new Error('Unerwartetes Format im GLB');
    const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + a.count * k * T.BYTES_PER_ELEMENT));
  };
  for (const node of json.nodes) {
    if (node.mesh === undefined) continue;
    if (node.matrix || node.children) throw new Error(`${node.name}: Verschachtelung nicht vorgesehen`);
    const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1], mv = node.translation ?? [0, 0, 0], sc = node.scale ?? [1, 1, 1];
    if (sc[0] * sc[1] * sc[2] <= 0) throw new Error(`${node.name}: Spiegelung nicht vorgesehen`);
    // Drehung als Quaternion: v + 2w(q × v) + 2q × (q × v)
    // Sculta nutzt gleiche Formen mehrfach und streckt sie; Normalen brauchen dann den Kehrwert der Streckung
    const place = (arr, move, k) => {
      for (let i = 0; i < arr.length; i += 3) {
        const x = arr[i] * k[0], y = arr[i + 1] * k[1], z = arr[i + 2] * k[2];
        const a = 2 * (qy * z - qz * y), b = 2 * (qz * x - qx * z), c = 2 * (qx * y - qy * x);
        arr[i] = x + qw * a + qy * c - qz * b + move[0];
        arr[i + 1] = y + qw * b + qz * a - qx * c + move[1];
        arr[i + 2] = z + qw * c + qx * b - qy * a + move[2];
      }
      return arr;
    };
    for (const p of json.meshes[node.mesh].primitives)
      yield { name: node.name, material: json.materials[p.material].name, pos: place(read(p.attributes.POSITION), mv, sc), nor: place(read(p.attributes.NORMAL), [0, 0, 0], sc.map((v) => 1 / v)), idx: read(p.indices) };
  }
}

const groups = new Map();
for (const src of SOURCES) for (const p of parts(build(src))) {
  const full = `${src}/${p.name}`;
  const key = `${SINGLE.has(full) ? full : `${src}/${p.name.split('_')[0]}`}|${p.material}`;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(p);
}

const json = {
  asset: { version: '2.0', generator: 'NEXUS modelle/bauen.mjs' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'],
  scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: []
};
const chunks = []; let size = 0, tris = 0, verts = 0;
const view = (arr, target, byteStride) => {
  const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), pad = (4 - (b.length % 4)) % 4;
  json.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: b.length, target, ...(byteStride ? { byteStride } : {}) });
  chunks.push(b, Buffer.alloc(pad)); size += b.length + pad;
  return json.bufferViews.length - 1;
};
const material = (name) => {
  let i = json.materials.findIndex((m) => m.name === name);
  if (i < 0) i = json.materials.push({ name }) - 1;
  return i;
};
for (const [key, list] of [...groups].sort(([a], [b]) => a < b ? -1 : 1)) {
  const [name, mat] = key.split('|');
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of list) for (let i = 0; i < p.pos.length; i++) { const v = p.pos[i]; lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); }
  const mid = lo.map((v, i) => (v + hi[i]) / 2), half = Math.max(...lo.map((v, i) => (hi[i] - v) / 2));
  const seen = new Map(), P = [], N = [], I = [];
  for (const p of list) for (let t = 0; t < p.idx.length; t += 3) {
    const tri = [0, 1, 2].map((k) => {
      const v = p.idx[t + k] * 3, len = Math.hypot(p.nor[v], p.nor[v + 1], p.nor[v + 2]) || 1;
      const q = [0, 1, 2].map((a) => Math.round((p.pos[v + a] - mid[a]) / half * 32767)), n = [0, 1, 2].map((a) => Math.round(p.nor[v + a] / len * 127));
      const id = `${q}|${n}`;
      let at = seen.get(id);
      if (at === undefined) { at = P.length / 4; seen.set(id, at); P.push(...q, 0); N.push(...n, 0); }
      return at;
    });
    // Beim Runden zusammengefallene Dreiecke weglassen
    if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) I.push(...tri);
  }
  const count = P.length / 4;
  tris += I.length / 3; verts += count;
  const acc = json.accessors.length, max = [0, 1, 2].map((a) => Math.round((hi[a] - mid[a]) / half * 32767)), min = [0, 1, 2].map((a) => Math.round((lo[a] - mid[a]) / half * 32767));
  json.accessors.push(
    { bufferView: view(Int16Array.from(P), 34962, 8), componentType: 5122, normalized: true, count, type: 'VEC3', min, max },
    { bufferView: view(Int8Array.from(N), 34962, 4), componentType: 5120, normalized: true, count, type: 'VEC3' },
    { bufferView: view(count > 65535 ? Uint32Array.from(I) : Uint16Array.from(I), 34963), componentType: count > 65535 ? 5125 : 5123, count: I.length, type: 'SCALAR' });
  json.meshes.push({ name: `${name}|${mat}`, primitives: [{ attributes: { POSITION: acc, NORMAL: acc + 1 }, indices: acc + 2, material: material(mat) }] });
  json.scenes[0].nodes.push(json.nodes.push({ name: `${name}|${mat}`, mesh: json.meshes.length - 1, translation: mid, scale: [half, half, half] }) - 1);
}
json.buffers.push({ byteLength: size });
let head = Buffer.from(JSON.stringify(json));
head = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 0x20)]);
const word = (...n) => Buffer.from(Uint32Array.from(n).buffer);
const glb = Buffer.concat([word(0x46546c67, 2, 28 + head.length + size, head.length, 0x4e4f534a), head, word(size, 0x004e4942), ...chunks]);
mkdirSync(dirname(out), { recursive: true });
const packed = gzipSync(glb, { level: 9 });
writeFileSync(out, packed);
if (process.env.GLB) writeFileSync(process.env.GLB, glb);
console.log(`${out}: ${(packed.length / 1024).toFixed(0)} KB gepackt, ${(glb.length / 1024).toFixed(0)} KB offen, ${json.meshes.length} Netze, ${tris} Dreiecke, ${verts} Punkte`);
