// Prüft, dass der Modell-Loader Dateiinhalte nur als Daten liest. Ausführen: npm test
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { buildRig, parseKeys, type AnimFile, type GeoFile } from '../src/exhibits/bedrock.ts';
import { MOBS } from '../src/exhibits/mobs.ts';

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };

t('Zahlen-Schlüssel werden gelesen, X und Y der Rotation gespiegelt', () => {
  const issues = new Set<string>();
  const keys = parseKeys({ '0.0': { vector: [10, 20, 30], easing: 'linear' }, '0.5': [1, 2, 3] }, 'rotation', issues)!;
  assert.deepEqual(keys.map((k) => [k.t, ...k.v]), [[0, -10, -20, 30], [0.5, -1, -2, 3]]);
  assert.equal(issues.size, 0);
});
t('Molang-Ausdrücke werden gemeldet und nie ausgewertet', () => {
  const issues = new Set<string>();
  (globalThis as Record<string, unknown>).__ausgefuehrt = false;
  const evil = 'globalThis.__ausgefuehrt = true';
  const keys = parseKeys({ '0.0': { vector: [evil, 0, 0] }, '1.0': [0, 0, 0] }, 'rotation', issues)!;
  assert.equal(keys.length, 1);
  assert.equal(parseKeys(evil, 'rotation', issues), undefined);
  assert.ok(issues.has('Molang-Ausdruck'));
  assert.equal((globalThis as Record<string, unknown>).__ausgefuehrt, false);
});
t('andere Easing-Kurven werden gemeldet', () => {
  const issues = new Set<string>();
  parseKeys({ '0.0': { vector: [0, 0, 0], easing: 'easeInOutSine' } }, 'position', issues);
  assert.equal([...issues].length, 1);
  assert.ok([...issues][0].startsWith('Easing'));
});
t('die ausgelieferte UMR-Animationsdatei enthält nichts, was der Loader überspringt', () => {
  const file = JSON.parse(readFileSync(new URL('../public/models/umr/silverfish_v08.animation.json', import.meta.url), 'utf-8')) as { animations: Record<string, { animation_length?: number; bones?: Record<string, Record<string, unknown>> }> };
  const issues = new Set<string>();
  const names = Object.keys(file.animations).map((k) => k.split('.').pop());
  assert.deepEqual(names.sort(), ['attack', 'idle', 'walk']);
  let tracks = 0;
  for (const a of Object.values(file.animations)) for (const ch of Object.values(a.bones ?? {})) {
    for (const kind of ['rotation', 'position'] as const) { const k = parseKeys(ch[kind], kind, issues); if (k) { tracks++; assert.ok(k.length > 0); } }
    assert.equal(ch.scale, undefined);
  }
  assert.ok(tracks > 0);
  assert.deepEqual([...issues], []);
});

// ---- Modell aus den ausgelieferten Dateien bauen (ohne Netz, ohne Textur)
const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/models/umr/${name}`, import.meta.url), 'utf-8'));
const geoFile = read('silverfish_v07.geo.json') as GeoFile;
const animFile = read('silverfish_v08.animation.json') as AnimFile;
const make = () => buildRig(geoFile, animFile, new THREE.MeshStandardMaterial());
const near = (a: number, b: number, eps = 1e-4) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

t('Struktur: 23 Knochen, 69 Würfel, eine Wurzel, Kinder und Stufen stimmen mit der Datei überein', () => {
  const rig = make();
  assert.equal(rig.bones.length, 23);
  assert.equal(rig.cubeCount, 69);
  assert.deepEqual(rig.textureSize, [256, 128]);
  assert.deepEqual(rig.bones.filter((b) => !b.parent).map((b) => b.name), ['root']);
  assert.equal(rig.bones.reduce((s, b) => s + b.meshes.length, 0), 69);
  const seg2 = rig.bones.find((b) => b.name === 'segment_2')!;
  assert.deepEqual(seg2.children.map((i) => rig.bones[i].name).sort(), ['leg_2_-1', 'leg_2_1', 'segment_3']);
  assert.equal(seg2.depth, 3);
  assert.deepEqual(seg2.pivot, [0, 4.4, -0.4]);
  for (const b of rig.bones) for (const c of b.children) assert.equal(rig.bones[c].parent, b);
});
t('Clip-Angaben: Länge, Schleife, Bildraster und Schlüsselzahl aus der Datei', () => {
  const rig = make();
  const walk = rig.info('walk')!, idle = rig.info('idle')!, attack = rig.info('attack')!;
  assert.deepEqual([walk.length, walk.loop, walk.step, walk.animated.length, walk.rotationKeys, walk.positionKeys], [0.8, true, 0.025, 17, 17 * 33, 0]);
  assert.deepEqual([idle.length, idle.loop, idle.step, idle.animated.length], [2, true, 0.125, 7]);
  assert.deepEqual([attack.length, attack.loop, attack.step, attack.animated.length], [0.6, false, 0.025, 4]);
  assert.equal(rig.keyTimes('walk', 'head').rotation.length, 33);
  assert.deepEqual(rig.keyTimes('walk', 'root'), { rotation: [], position: [] });
});
t('Pose: liefert genau den Schlüsselwert der Datei, Bindepose liefert null', () => {
  const rig = make();
  const head = rig.bones.find((b) => b.name === 'head')!;
  rig.play('walk');
  rig.paused = true;
  rig.seek(0.1);
  const raw = (animFile.animations['animation.corrupted_silverfish.walk'].bones!.head.rotation as Record<string, unknown>)['0.1'];
  const want = (Array.isArray(raw) ? raw : (raw as { vector: number[] }).vector) as number[];
  rig.pose(head.index).rotation.forEach((v, i) => near(v, want[i]));
  rig.play(null);
  assert.equal(rig.current, null);
  assert.deepEqual(rig.pose(head.index), { rotation: [0, 0, 0], position: [0, 0, 0] });
  for (const b of rig.bones) { near(b.group.position.distanceTo(b.restPos), 0); near(b.group.rotation.x, b.restRot.x); }
});
t('Einzelbild: geht im Raster, hält an, Schleifen laufen um, andere Clips enden am Rand', () => {
  const rig = make();
  rig.play('walk');
  rig.step(1); near(rig.time, 0.025); assert.equal(rig.paused, true);
  rig.step(3); near(rig.time, 0.1);
  rig.step(-5); near(rig.time, 0.775);
  rig.step(1); near(rig.time, 0);
  rig.update(1); near(rig.time, 0);
  rig.play('attack');
  rig.step(-1); near(rig.time, 0);
  rig.step(500); near(rig.time, 0.6);
  rig.seek(0.6); near(rig.time, 0.6);
});
t('Explosionsansicht: bei 0 unverändert, bei 1 rücken Würfel auseinander, zurück auf 0 ist exakt die Ruhelage', () => {
  const rig = make();
  const spread = () => {
    rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (const b of rig.bones) for (const m of b.meshes) box.expandByPoint(m.getWorldPosition(v));
    return box.getSize(new THREE.Vector3()).length();
  };
  rig.update(0);
  const closed = spread();
  rig.explode = 1; rig.update(0);
  assert.ok(spread() > closed * 1.5, 'Teile rücken deutlich auseinander');
  rig.explode = 5; assert.equal(rig.explode, 1);
  rig.explode = 0; rig.update(0);
  near(spread(), closed, 1e-9);
  for (const b of rig.bones) near(b.group.position.distanceTo(b.restPos), 0, 1e-12);
});
// ---- Weitere Kreaturen in Raum 01
for (const id of MOBS.map((m) => m.id).filter((m) => m !== 'corrupted_silverfish')) {
  t(`${id}: drei Clips, nichts übersprungen, alle Knochen vorhanden, Bilder zur Angabe passend`, () => {
    const { geo, anim } = read(`mobs/${id}.json`) as { geo: GeoFile; anim: AnimFile };
    const mob = MOBS.find((m) => m.id === id)!, rig = buildRig(geo, anim, new THREE.MeshStandardMaterial());
    const names = new Set(rig.bones.map((b) => b.name)), issues = new Set<string>();
    assert.ok(rig.cubeCount > 20);
    for (const clip of ['idle', 'walk', 'attack']) assert.ok(rig.info(clip)!.animated.length > 0, clip);
    for (const a of Object.values(anim.animations)) for (const [bone, ch] of Object.entries(a.bones ?? {})) {
      assert.ok(names.has(bone), `Knochen ${bone} fehlt`);
      for (const kind of ['rotation', 'position', 'scale'] as const) parseKeys((ch as Record<string, unknown>)[kind], kind, issues);
    }
    assert.deepEqual([...issues], []);
    const file = (name: string) => new URL(`../public/models/umr/mobs/${name}`, import.meta.url);
    // Breite und Höhe stehen im Kopf der PNG-Datei
    const png = readFileSync(file(`${id}.png`));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], rig.textureSize);
    assert.equal(existsSync(file(`${id}_glow.png`)), mob.glow);
  });
}
console.log(`${n} Prüfungen bestanden`);
