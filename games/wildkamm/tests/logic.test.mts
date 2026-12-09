// Unit-Tests der Spiellogik (ohne Browser): node --experimental-strip-types tests/logic.test.mts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heightAt, generateNodes, findSpawn, biomeAt, WORLD_SIZE } from '../src/logic/terrain.ts';
import { Inventory } from '../src/logic/inventory.ts';
import { ITEMS, RECIPES, harvestYield, type ItemId } from '../src/logic/items.ts';
import { freshVitals, tickVitals, eat, isNight, clockLabel } from '../src/logic/survival.ts';
import { spawnCreature, think, hurt, feed, SPECIES } from '../src/logic/creatures.ts';
import { snap, type Structure } from '../src/logic/building.ts';
import { parseSave, serialize, SAVE_VERSION, type SaveData } from '../src/logic/save.ts';
import { rng } from '../src/logic/rng.ts';

const SEED = 1337;

test('Gelände ist deterministisch und eine Insel', () => {
  assert.equal(heightAt(10, 20, SEED), heightAt(10, 20, SEED));
  // Ränder liegen unter Wasser, irgendwo im Inneren gibt es Land über 10 m
  const edge = WORLD_SIZE / 2;
  for (const [x, z] of [[edge, 0], [-edge, 0], [0, edge], [0, -edge]]) assert.ok(heightAt(x, z, SEED) < 0, `Rand ${x},${z} sollte Wasser sein`);
  let peak = -Infinity;
  for (let x = -150; x <= 150; x += 10) for (let z = -150; z <= 150; z += 10) peak = Math.max(peak, heightAt(x, z, SEED));
  assert.ok(peak > 10, `höchster Punkt ${peak.toFixed(1)} m`);
});

test('Startpunkt liegt trocken am Strand', () => {
  const s = findSpawn(SEED);
  const h = heightAt(s.x, s.z, SEED);
  assert.ok(h > 1 && h < 4, `Höhe ${h}`);
});

test('Rohstoffe sind verteilt und passen zum Biom', () => {
  const nodes = generateNodes(SEED);
  assert.ok(nodes.length > 400, `nur ${nodes.length} Knoten`);
  const kinds = new Set(nodes.map((n) => n.kind));
  for (const k of ['baum', 'busch', 'stein', 'erz', 'faser']) assert.ok(kinds.has(k as never), `kein ${k}`);
  for (const n of nodes) assert.notEqual(biomeAt(n.x, n.z, SEED), 'wasser');
  assert.deepEqual(generateNodes(SEED).slice(0, 5), nodes.slice(0, 5));
});

test('Inventar stapelt, entfernt und meldet Überlauf', () => {
  const inv = new Inventory(2);
  assert.equal(inv.add('holz', 150), 0);
  assert.equal(inv.count('holz'), 150);
  assert.equal(inv.add('stein', 5), 5, 'kein Platz mehr');
  assert.ok(inv.remove('holz', 120));
  assert.equal(inv.count('holz'), 30);
  assert.ok(!inv.remove('holz', 31));
  assert.equal(inv.count('holz'), 30);
});

test('Fertigung verbraucht Zutaten und gibt Werkzeug mit Haltbarkeit', () => {
  const inv = new Inventory();
  const axe = RECIPES.find((r) => r.out === 'steinaxt')!;
  assert.ok(!inv.craft(axe));
  inv.add('holz', 3);
  inv.add('stein', 2);
  inv.add('faser', 4);
  assert.ok(inv.craft(axe));
  assert.equal(inv.count('holz'), 0);
  const slot = inv.slots.find((s) => s?.id === 'steinaxt')!;
  assert.equal(slot.dur, ITEMS.steinaxt.tool!.durability);
  const i = inv.slots.indexOf(slot);
  assert.ok(inv.wear(i, 1000), 'zerbricht');
  assert.equal(inv.count('steinaxt'), 0);
});

test('Fertigung bei vollem Inventar verbraucht nichts', () => {
  const inv = new Inventory(3);
  inv.add('holz', 3);
  inv.add('stein', 2);
  inv.add('faser', 4);
  // Holz wird verbraucht, Slot frei – Axt passt. Daher drei volle Fremdstapel erzwingen:
  const full = new Inventory(3);
  full.add('beeren', 50);
  full.add('stein', 100);
  full.add('holz', 100);
  const r = { out: 'speer' as ItemId, count: 1, needs: { beeren: 1 }, station: 'hand' as const, time: 1 };
  assert.ok(!full.craft(r));
  assert.equal(full.count('beeren'), 50);
});

test('Alle Rezepte verweisen auf bekannte Gegenstände', () => {
  for (const r of RECIPES) {
    assert.ok(r.out in ITEMS);
    for (const id of Object.keys(r.needs)) assert.ok(id in ITEMS, `${r.out} braucht unbekanntes ${id}`);
  }
});

test('Werkzeug erhöht den Ertrag', () => {
  assert.ok((harvestYield('baum', ITEMS.steinaxt.tool).holz ?? 0) > (harvestYield('baum', undefined).holz ?? 0));
  assert.equal(harvestYield('erz', undefined).erz, undefined, 'Erz nur mit Hacke');
  assert.ok((harvestYield('erz', ITEMS.metallhacke.tool).erz ?? 0) > (harvestYield('erz', ITEMS.steinhacke.tool).erz ?? 0));
});

test('Hunger, Durst und Kälte schaden, Essen hilft', () => {
  const v = freshVitals();
  v.hunger = 0;
  v.thirst = 0;
  const dmg = tickVitals(v, { dt: 1, sprinting: false, moving: false, cold: false, nearFire: false, inWater: false });
  assert.ok(dmg > 0);
  eat(v, ITEMS.braten.food!);
  assert.ok(v.hunger >= 32);
  const cold = freshVitals();
  for (let i = 0; i < 120; i++) tickVitals(cold, { dt: 1, sprinting: false, moving: false, cold: true, nearFire: false, inWater: false });
  assert.ok(cold.warmth < 25 && cold.health < 100, 'Nachts ohne Feuer friert man');
  for (let i = 0; i < 20; i++) tickVitals(cold, { dt: 1, sprinting: false, moving: false, cold: true, nearFire: true, inWater: false });
  assert.ok(cold.warmth > 90, 'Feuer wärmt');
});

test('Tageszeit', () => {
  assert.ok(isNight(0));
  assert.ok(!isNight(0.5));
  assert.equal(clockLabel(0.5), '12:00');
});

test('Jäger greifen an, passive Tiere fliehen', () => {
  const r = rng(1);
  const dog = spawnCreature('grathund', 0, 0);
  let intent = think(dog, { px: 5, pz: 0, night: false }, 0.1, r);
  assert.equal(dog.mode, 'jagen');
  assert.ok(intent.dx > 0);
  intent = think(dog, { px: 1, pz: 0, night: false }, 0.1, r);
  assert.equal(intent.attack, 'spieler');
  const hen = spawnCreature('stelzhuhn', 0, 0);
  hurt(hen, 5);
  assert.equal(hen.mode, 'fliehen');
  intent = think(hen, { px: 5, pz: 0, night: false }, 0.1, r);
  assert.ok(intent.dx < 0, 'flieht vom Spieler weg');
});

test('Zähmen durch Füttern, Verletzen setzt zurück', () => {
  const r = rng(2);
  const buck = spawnCreature('moosbock', 0, 0);
  assert.equal(feed(buck, 'beeren'), 'falsches_futter');
  assert.equal(feed(buck, 'koeder'), 'fortschritt');
  hurt(buck, 1);
  assert.equal(buck.feeds, 0);
  assert.equal(feed(buck, 'koeder'), 'unruhig', 'gereizter Bock frisst nicht');
  const calm = spawnCreature('moosbock', 0, 0);
  for (let i = 0; i < SPECIES.moosbock.tameFeeds - 1; i++) assert.equal(feed(calm, 'koeder'), 'fortschritt');
  assert.equal(feed(calm, 'koeder'), 'gezaehmt');
  assert.ok(calm.tamed);
  const intent = think(calm, { px: 20, pz: 0, night: false }, 0.1, r);
  assert.equal(calm.mode, 'folgen');
  assert.ok(intent.dx > 0, 'folgt dem Spieler');
  calm.mode = 'warten';
  assert.equal(think(calm, { px: 20, pz: 0, night: false }, 0.1, r).speed, 0);
});

test('Gezähmte Begleiter greifen Gegner an', () => {
  const r = rng(3);
  const pet = spawnCreature('grathund', 0, 0);
  pet.tamed = true;
  pet.mode = 'folgen';
  const foe = spawnCreature('grathund', 1, 0);
  const intent = think(pet, { px: 0, pz: 5, night: false, enemy: foe }, 0.1, r);
  assert.equal(intent.attack, foe);
});

test('Bauteile rasten im Raster ein', () => {
  const flat = () => 2;
  const built: Structure[] = [];
  const f = snap('fundament', { x: 4.6, z: -1.2 }, 0, 0, flat, built);
  assert.ok(f.ok);
  assert.deepEqual([f.x, f.z], [4, 0]);
  assert.ok(!snap('wand', { x: 9, z: 9 }, 0, 0, flat, built).ok, 'Wand ohne Fundament');
  built.push({ uid: 1, kind: 'fundament', x: f.x, y: f.y, z: f.z, rot: 0 });
  assert.ok(!snap('fundament', { x: 4.2, z: 0.3 }, 0, 0, flat, built).ok, 'belegt');
  const w = snap('wand', { x: 5.8, z: 0.2 }, 0, 0, flat, built);
  assert.ok(w.ok);
  assert.deepEqual([w.x, w.z, w.rot], [6, 0, 1]);
  built.push({ uid: 2, kind: 'wand', x: w.x, y: w.y, z: w.z, rot: w.rot });
  assert.ok(!snap('decke', { x: 4, z: 0 }, 0, 0, flat, built).ok, 'Decke braucht zwei Wände');
  const w2 = snap('wand', { x: 4, z: 1.9 }, 0, 0, flat, built);
  built.push({ uid: 3, kind: 'wand', x: w2.x, y: w2.y, z: w2.z, rot: w2.rot });
  assert.ok(snap('decke', { x: 4, z: 0 }, 0, 0, flat, built).ok);
  const steep = (x: number) => x * 2;
  assert.ok(!snap('fundament', { x: 40, z: 0 }, 0, 0, steep, []).ok, 'zu steil');
});

test('Spielstand: Hin und zurück, kaputte Stände werden verworfen', () => {
  const inv = new Inventory();
  inv.add('holz', 7);
  const data: SaveData = {
    v: SAVE_VERSION, seed: SEED, savedAt: 0, time: 0.3, day: 2,
    player: { x: 1, y: 2, z: 3, yaw: 0.5 }, vitals: freshVitals(), inv: inv.slots, hot: 1, bed: null,
    structures: [], creatures: [spawnCreature('stelzhuhn', 1, 1)], depleted: [[3, 40]], bags: []
  };
  const back = parseSave(serialize(data));
  assert.ok(back);
  assert.equal(back!.inv[0]?.n, 7);
  assert.equal(back!.creatures.length, 1);
  assert.equal(parseSave('{kaputt'), null);
  assert.equal(parseSave(JSON.stringify({ ...data, v: 99 })), null);
  assert.equal(parseSave(JSON.stringify({ ...data, inv: [{ id: 'gibtsnicht', n: 1 }] })), null);
});
