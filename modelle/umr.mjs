// Holt Waffen, Rüstungen und die King-Slime-Trophäe aus dem Mod-Projekt UMR (github.com/Momik-jpg/UMR) für Raum 09.
//   node modelle/umr.mjs <Ordner mit UMR>
// Schreibt public/models/umr/gegenstaende.json (Flächen) und die Texturen dazu. Masse und Texturen bleiben unverändert,
// nur Drehungen und Knochen werden ausgerechnet. Einheit: Pixel (16 = 1 Block), y zeigt nach oben, Vorderseite +z.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

const umr = process.argv[2];
if (!umr) throw new Error('Aufruf: node modelle/umr.mjs <Ordner mit UMR>');
const assets = `${umr}/src/main/resources/assets/usless_mobs`;
const out = fileURLToPath(new URL('../public/models/umr/', import.meta.url));
mkdirSync(`${out}gegenstaende`, { recursive: true });

const round = (n) => Math.round(n * 1000) / 1000;
const texture = (path) => {
  const name = path.split('/').pop();
  copyFileSync(`${assets}/textures/${path}.png`, `${out}gegenstaende/${name}.png`);
  return name;
};

// Jede Fläche: 4 Ecken (oben links, oben rechts, unten links, unten rechts) als x, y, z, dann u0, v0, u1, v1 (0 bis 1)
// und 1 für selbstleuchtend
const face = (corners, uv, glow) => [...corners.flatMap((v) => v.toArray()), ...uv, glow ? 1 : 0].map(round);

/** Minecraft-Modell (JSON mit «elements») */
function jsonModel(path) {
  const file = JSON.parse(readFileSync(`${assets}/models/${path}.json`, 'utf8'));
  const src = file.base ?? file;
  const parts = {};
  for (const e of src.elements) {
    const [x0, y0, z0] = e.from, [x1, y1, z1] = e.to;
    const box = {
      north: [[x1, y1, z0], [x0, y1, z0], [x1, y0, z0], [x0, y0, z0], 16 - x1, 16 - y1, 16 - x0, 16 - y0],
      south: [[x0, y1, z1], [x1, y1, z1], [x0, y0, z1], [x1, y0, z1], x0, 16 - y1, x1, 16 - y0],
      west: [[x0, y1, z0], [x0, y1, z1], [x0, y0, z0], [x0, y0, z1], z0, 16 - y1, z1, 16 - y0],
      east: [[x1, y1, z1], [x1, y1, z0], [x1, y0, z1], [x1, y0, z0], 16 - z1, 16 - y1, 16 - z0, 16 - y0],
      up: [[x0, y1, z0], [x1, y1, z0], [x0, y1, z1], [x1, y1, z1], x0, z0, x1, z1],
      down: [[x0, y0, z1], [x1, y0, z1], [x0, y0, z0], [x1, y0, z0], x0, 16 - z1, x1, 16 - z0]
    };
    const turn = new THREE.Matrix4();
    if (e.rotation) {
      const r = e.rotation, origin = new THREE.Vector3(...r.origin);
      const axis = new THREE.Vector3(+(r.axis === 'x'), +(r.axis === 'y'), +(r.axis === 'z'));
      const s = r.rescale ? 1 / Math.cos(THREE.MathUtils.degToRad(r.angle)) : 1;
      turn.makeTranslation(origin)
        .multiply(new THREE.Matrix4().makeRotationAxis(axis, THREE.MathUtils.degToRad(r.angle)))
        .multiply(new THREE.Matrix4().makeScale(axis.x ? 1 : s, axis.y ? 1 : s, axis.z ? 1 : s))
        .multiply(new THREE.Matrix4().makeTranslation(origin.clone().negate()));
    }
    for (const [side, f] of Object.entries(e.faces)) {
      const [a, b, c, d, ...auto] = box[side];
      const corners = [a, b, c, d].map((p) => new THREE.Vector3(...p).applyMatrix4(turn).sub(new THREE.Vector3(8, 0, 8)));
      const name = texture(src.textures[f.texture.slice(1)].split(':')[1]);
      (parts[name] ??= []).push(face(corners, (f.uv ?? auto).map((n) => n / 16), (e.forge_data?.block_light ?? 0) > 0));
    }
  }
  return parts;
}

const BONES = { head: [0, 0, 0], body: [0, 0, 0], right_arm: [-5, 2, 0], left_arm: [5, 2, 0], right_leg: [-1.9, 12, 0], left_leg: [1.9, 12, 0] };
const java = readFileSync(`${umr}/src/main/java/com/Momik/usless_mobs/client/WornTruePathArmorModel.java`, 'utf8');

/** Getragene Rüstung: Würfel aus einer Methode des Java-Modells, Kasten-UV wie in Minecraft (Atlas 256 × 128) */
function armour(method) {
  const start = java.indexOf(`void ${method}(`);
  if (start < 0) throw new Error(method);
  const body = java.slice(start, java.indexOf('\n    }\n', start));
  const n = '(-?[\\d.E-]+)F?';
  const re = new RegExp(`getChild\\("(\\w+)"\\)\\.addOrReplaceChild\\("\\w+",\\s*CubeListBuilder\\.create\\(\\)\\.texOffs\\(${n}, ${n}\\)`
    + `\\.addBox\\(${Array(6).fill(n).join(', ')}, new CubeDeformation\\(${n}\\)\\),\\s*PartPose\\.(?:ZERO|offset\\(${n}, ${n}, ${n}\\)|offsetAndRotation\\(${Array(6).fill(n).join(', ')}\\))`, 'g');
  const faces = [];
  let count = 0;
  for (const m of body.matchAll(re)) {
    count++;
    const [u, v, x, y, z, w, h, d, g] = m.slice(2, 11).map(Number);
    const offset = m[11] !== undefined ? m.slice(11, 14).map(Number) : m[14] !== undefined ? m.slice(14, 17).map(Number) : [0, 0, 0];
    const rot = m[17] !== undefined ? m.slice(17, 20).map(Number) : [0, 0, 0];
    const X = [x - g, x + w + g], Y = [y - g, y + h + g], Z = [z - g, z + d + g];
    const matrix = new THREE.Matrix4().makeTranslation(...BONES[m[1]])
      .multiply(new THREE.Matrix4().makeTranslation(...offset))
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot, 'ZYX')));
    // Minecraft: y zeigt nach unten, Vorderseite −z. Hier: y nach oben, Füsse bei 0, Vorderseite +z
    const p = (i, j, k) => new THREE.Vector3(X[i], Y[j], Z[k]).applyMatrix4(matrix).multiply(new THREE.Vector3(1, -1, -1)).add(new THREE.Vector3(0, 24, 0));
    const add = (corners, u0, v0, u1, v1) => faces.push(face(corners, [u0 / 256, v0 / 128, u1 / 256, v1 / 128], false));
    add([p(0, 0, 1), p(1, 0, 1), p(0, 0, 0), p(1, 0, 0)], u + d, v, u + d + w, v + d);
    add([p(0, 1, 0), p(1, 1, 0), p(0, 1, 1), p(1, 1, 1)], u + d + w, v + d, u + d + 2 * w, v);
    add([p(0, 0, 1), p(0, 0, 0), p(0, 1, 1), p(0, 1, 0)], u, v + d, u + d, v + d + h);
    add([p(0, 0, 0), p(1, 0, 0), p(0, 1, 0), p(1, 1, 0)], u + d, v + d, u + d + w, v + d + h);
    add([p(1, 0, 0), p(1, 0, 1), p(1, 1, 0), p(1, 1, 1)], u + d + w, v + d, u + 2 * d + w, v + d + h);
    add([p(1, 0, 1), p(0, 0, 1), p(1, 1, 1), p(0, 1, 1)], u + 2 * d + w, v + d, u + 2 * d + 2 * w, v + d + h);
  }
  const expected = body.split('addOrReplaceChild').length - 1;
  if (count !== expected) throw new Error(`${method}: ${count} von ${expected} Würfeln gelesen`);
  return faces;
}

const suit = (id, methods, chest) => {
  const parts = {};
  const layer = (n) => texture(`models/armor/true_${id}_layer_${n}`);
  for (const n of [1, 2]) texture(`models/armor/true_${id}_layer_${n}_glow`);
  (parts[layer(1)] ??= []).push(...armour(`add${methods}HelmetDetails`), ...armour(`add${methods}BootDetails`), ...armour(chest));
  (parts[layer(2)] ??= []).push(...armour(`add${methods}LegDetails`));
  return parts;
};

const weapons = ['true_celestial_sword', 'true_void_sword', 'true_living_axe', 'schleimkern_schwert', 'netherite_slime_core_sword', 'celestial_slime_core_sword'];
const items = Object.fromEntries(weapons.map((n) => [n, jsonModel(`item/${n}`)]));
items.king_slime_trophy = jsonModel('block/king_slime_trophy');
items.true_celestial_armor = suit('celestial', 'Celestial', 'addCelestialChestDetails');
items.true_void_armor = suit('void', 'Void', 'addVoidCrystalKnightDetails');

const text = JSON.stringify(items);
writeFileSync(`${out}gegenstaende.json`, text);
for (const [name, parts] of Object.entries(items)) console.log(name, Object.entries(parts).map(([t, f]) => `${t}: ${f.length}`).join(', '));
console.log(`gegenstaende.json ${(text.length / 1024).toFixed(0)} KB`);
