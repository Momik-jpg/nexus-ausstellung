// Unit-Tests der Spiellogik (ohne Browser): node --experimental-strip-types tests/logic.test.mts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heightAt, heightField, islets, generateNodes, findSpawn, biomeAt, mountainPaths, pathAt, WORLD_SIZE, CLIMB_STEP } from '../src/logic/terrain.ts';
import { Inventory } from '../src/logic/inventory.ts';
import { ITEMS, RECIPES, harvestYield, type ItemId } from '../src/logic/items.ts';
import { freshVitals, tickVitals, eat, isNight, clockLabel } from '../src/logic/survival.ts';
import { spawnCreature, think, hurt, feed, stats, tickUnconscious, tameBonus } from '../src/logic/creatures.ts';
import { freshProgress, gainXp, spendPoint, derived, xpToNext, MAX_LEVEL } from '../src/logic/progress.ts';
import { snap, colliders, WALL_H, type Structure } from '../src/logic/building.ts';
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

test('Passives Zähmen durch Füttern, Verletzen setzt zurück', () => {
  const r = rng(2);
  const hen = spawnCreature('stelzhuhn', 0, 0);
  assert.equal(feed(hen, 'koeder'), 'falsches_futter');
  assert.equal(feed(hen, 'beeren'), 'fortschritt');
  hurt(hen, 1);
  assert.equal(hen.tame, 0);
  assert.equal(feed(hen, 'beeren'), 'unruhig', 'fliehendes Huhn frisst nicht');
  const calm = spawnCreature('stelzhuhn', 0, 0);
  const need = stats(calm).feeds;
  for (let i = 0; i < need - 1; i++) assert.equal(feed(calm, 'beeren'), 'fortschritt');
  assert.equal(feed(calm, 'beeren'), 'gezaehmt');
  assert.ok(calm.tamed);
  const intent = think(calm, { px: 20, pz: 0, night: false }, 0.1, r);
  assert.equal(calm.mode, 'folgen');
  assert.ok(intent.dx > 0, 'folgt dem Spieler');
  calm.mode = 'warten';
  assert.equal(think(calm, { px: 20, pz: 0, night: false }, 0.1, r).speed, 0);
});

test('Betäubungszähmen: bewusstlos schlagen, Vorrat füttern, Wirksamkeit', () => {
  const buck = spawnCreature('moosbock', 0, 0, 10);
  assert.equal(feed(buck, 'koeder'), 'erst_betaeuben');
  let res = null;
  let hits = 0;
  while (res !== 'bewusstlos' && hits < 50) {
    res = hurt(buck, 1, ITEMS.knueppel.tool!.torpor!);
    hits++;
  }
  assert.equal(buck.mode, 'bewusstlos');
  assert.ok(hits > 2, `nach ${hits} Schlägen bewusstlos`);
  assert.ok(buck.health > 0);
  const need = stats(buck).feeds;
  for (let i = 0; i < need; i++) assert.equal(feed(buck, 'koeder'), 'eingelagert');
  hurt(buck, 10);
  assert.ok(buck.eff < 1, 'Schaden senkt die Wirksamkeit');
  let out = null;
  for (let t = 0; t < 60 && out === null; t += 0.5) out = tickUnconscious(buck, 0.5);
  assert.equal(out, 'gezaehmt');
  assert.ok(buck.level > 10 && buck.level < 15, `Bonusstufen: ${buck.level}`);
  assert.equal(buck.health, stats(buck).health);
});

test('Bewusstlose Tiere wachen ohne Futter wieder auf', () => {
  const dog = spawnCreature('grathund', 0, 0);
  hurt(dog, 0, 1000);
  assert.equal(dog.mode, 'bewusstlos');
  let out = null;
  for (let t = 0; t < 300 && out === null; t += 1) out = tickUnconscious(dog, 1);
  assert.equal(out, 'aufgewacht');
  assert.equal(dog.mode, 'jagen');
});

test('Höhere Stufen sind stärker und brauchen mehr Futter', () => {
  const low = stats({ species: 'glutmaehne', level: 1 });
  const high = stats({ species: 'glutmaehne', level: 30 });
  assert.ok(high.health > low.health * 2);
  assert.ok(high.torpor > low.torpor && high.feeds > low.feeds && high.damage > low.damage);
  assert.equal(tameBonus(30, 1), 15);
  assert.equal(tameBonus(30, 0.5), 7);
});

test('Glutmähne speit Feuer auf mittlere Entfernung', () => {
  const r = rng(4);
  const cat = spawnCreature('glutmaehne', 0, 0, 5);
  const i = think(cat, { px: 7, pz: 0, night: false }, 0.1, r);
  assert.equal(i.breath, 'spieler');
  const again = think(cat, { px: 7, pz: 0, night: false }, 0.1, r);
  assert.equal(again.breath, undefined, 'Abklingzeit');
});

test('Spielerstufen und Punkte', () => {
  const p = freshProgress();
  assert.equal(gainXp(p, xpToNext(1) - 1), 0);
  assert.equal(gainXp(p, 1), 1);
  assert.equal(p.level, 2);
  assert.ok(spendPoint(p, 'gewicht'));
  assert.ok(!spendPoint(p, 'gewicht'), 'keine Punkte mehr');
  assert.equal(derived(p).maxWeight, 165);
  assert.ok(gainXp(p, 1e9) > 0);
  assert.equal(p.level as number, MAX_LEVEL);
});

test('Mehr Leben heisst weniger Prozentschaden, Kälteschutz bremst das Auskühlen', () => {
  const a = freshVitals();
  const b = freshVitals();
  a.hunger = b.hunger = 0;
  tickVitals(a, { dt: 1, sprinting: false, moving: false, cold: false, nearFire: false, inWater: false });
  tickVitals(b, { dt: 1, sprinting: false, moving: false, cold: false, nearFire: false, inWater: false, healthScale: 2 });
  assert.ok(b.health > a.health);
  const c1 = freshVitals();
  const c2 = freshVitals();
  for (let i = 0; i < 30; i++) {
    tickVitals(c1, { dt: 1, sprinting: false, moving: false, cold: true, nearFire: false, inWater: false });
    tickVitals(c2, { dt: 1, sprinting: false, moving: false, cold: true, nearFire: false, inWater: false, coldResist: 0.5 });
  }
  assert.ok(c2.warmth > c1.warmth);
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

test('Fensterwand, Treppe und Dach', () => {
  const flat = () => 2;
  const built: Structure[] = [];
  const f = snap('fundament', { x: 0, z: 0 }, 0, 0, flat, built);
  built.push({ uid: 1, kind: 'fundament', x: f.x, y: f.y, z: f.z, rot: 0 });
  const top = f.y + 0.25;
  assert.ok(!snap('dach', { x: 0, z: 0 }, 0, 0, flat, built).ok, 'Dach braucht Wände');
  const fe = snap('fenster', { x: 1.9, z: 0 }, 0, 0, flat, built);
  assert.ok(fe.ok);
  built.push({ uid: 2, kind: 'fenster', x: fe.x, y: fe.y, z: fe.z, rot: fe.rot });
  assert.ok(!snap('wand', { x: 1.9, z: 0 }, 0, 0, flat, built).ok, 'Kante schon belegt');
  const w = snap('wand', { x: 0, z: 1.9 }, 0, 0, flat, built);
  built.push({ uid: 3, kind: 'wand', x: w.x, y: w.y, z: w.z, rot: w.rot });
  const d = snap('dach', { x: 0, z: 0 }, 0, 0, flat, built);
  assert.ok(d.ok);
  assert.ok(Math.abs(d.y - (top + WALL_H)) < 1e-6, 'Dach sitzt auf den Wänden');
  const t = snap('treppe', { x: 0.3, z: 0.2 }, 0, 0, flat, built);
  assert.ok(t.ok);
  const steps = colliders({ uid: 4, kind: 'treppe', x: t.x, y: t.y, z: t.z, rot: 1 });
  assert.equal(steps.length, 8);
  // Jede Stufe höchstens 0,6 m höher als die vorige, die oberste auf Wandhöhe
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i].y + steps[i].hy - (steps[i - 1].y + steps[i - 1].hy) <= 0.6);
  assert.ok(Math.abs(steps[7].y + steps[7].hy - (t.y + WALL_H)) < 1e-6);
  // Gedreht (rot 1) steigt die Treppe entlang x
  assert.ok(steps[7].x > steps[0].x && Math.abs(steps[7].z - steps[0].z) < 1e-6);
});

test('Spielstand: Hin und zurück, kaputte Stände werden verworfen', () => {
  const inv = new Inventory();
  inv.add('holz', 7);
  const data: SaveData = {
    v: SAVE_VERSION, seed: SEED, savedAt: 0, time: 0.3, day: 2,
    player: { x: 1, y: 2, z: 3, yaw: 0.5 }, vitals: freshVitals(), inv: inv.slots, hot: 1, bed: null,
    structures: [], creatures: [spawnCreature('stelzhuhn', 1, 1)], depleted: [[3, 40]], bags: [], progress: freshProgress()
  };
  const back = parseSave(serialize(data));
  assert.ok(back);
  assert.equal(back!.inv[0]?.n, 7);
  assert.equal(back!.creatures.length, 1);
  assert.equal(parseSave('{kaputt'), null);
  assert.equal(parseSave(JSON.stringify({ ...data, v: 99 })), null);
  assert.equal(parseSave(JSON.stringify({ ...data, inv: [{ id: 'gibtsnicht', n: 1 }] })), null);
  // Stand aus Version 1 (ohne Stufen) wird ergänzt
  const old = { ...data, v: 1, progress: undefined, creatures: [{ uid: 5, species: 'moosbock', x: 1, z: 2, heading: 0, health: 50, mode: 'folgen', feeds: 3, tamed: true, tx: 0, tz: 0, attackCd: 0, calm: 0 }] };
  const up = parseSave(JSON.stringify(old))!;
  assert.equal(up.v, SAVE_VERSION);
  assert.equal(up.progress.level, 1);
  assert.equal(up.creatures[0].level, 1);
  assert.equal(up.creatures[0].health, 50);
  assert.equal(up.creatures[0].saddled, false);
});

test('Herden: Flucht vor Raubtieren, Alarm und Verteidigung', () => {
  const r = () => 0.5;
  // Stelzhuhn flieht vor einem Grathund, weg von ihm
  const hen = spawnCreature('stelzhuhn', 0, 0);
  const i1 = think(hen, { px: 100, pz: 100, night: false, threat: { x: 5, z: 0, d: 5 } }, 0.1, r);
  assert.equal(hen.mode, 'fliehen');
  assert.ok(i1.dx < 0, 'weg vom Raubtier');
  // Ein fliehender Artgenosse steckt die Herde an
  const hen2 = spawnCreature('stelzhuhn', 2, 2);
  think(hen2, { px: 100, pz: 100, night: false, herd: { x: 0, z: 0, n: 1, alarm: { x: 5, z: 0, fight: false } } }, 0.1, r);
  assert.equal(hen2.mode, 'fliehen');
  // Wehrhafte Herde verteidigt sich gemeinsam
  const bock = spawnCreature('moosbock', 0, 0);
  const i3 = think(bock, { px: 10, pz: 0, night: false, herd: { x: 1, z: 0, n: 2, alarm: { x: 10, z: 0, fight: true } } }, 0.1, r);
  assert.equal(bock.mode, 'jagen');
  assert.ok(i3.dx > 0, 'auf den Spieler zu');
  // Rennender Spieler erschreckt scheue Tiere, langsamer nicht
  const h3 = spawnCreature('stelzhuhn', 0, 0);
  think(h3, { px: 6, pz: 0, night: false }, 0.1, r);
  assert.equal(h3.mode, 'wandern');
  think(h3, { px: 6, pz: 0, night: false, loud: true }, 0.1, r);
  assert.equal(h3.mode, 'fliehen');
  // Weit von der Herde: aufschliessen
  const lone = spawnCreature('moosbock', 0, 0);
  lone.tx = 0.5; lone.tz = 30;
  const i4 = think(lone, { px: 200, pz: 200, night: false, herd: { x: 30, z: 0, n: 3 } }, 0.001, () => 0.9);
  assert.ok(i4.dx > 0.9, 'zur Herde');
});

test('Grosse Insel: Höhenfeld passt zu heightAt, Nebeninseln liegen im Meer', () => {
  const size = 512;
  const field = heightField(77, size);
  // Prüfen auf einem kleineren Ausschnitt-Raster: Abweichung fast überall nur Zentimeter
  const half = size / 2;
  let close = 0, n = 0;
  for (let j = 3; j < size; j += 37)
    for (let i = 5; i < size; i += 29) {
      n++;
      if (Math.abs(field.h[j * size + i] - heightAt(i + 0.5 - half, j + 0.5 - half, 77)) < 0.3) close++;
    }
  assert.ok(close / n > 0.97, `${close}/${n} nahe`);
  assert.equal(WORLD_SIZE, 3072);
  for (const isl of islets(77)) {
    assert.ok(Math.hypot(isl.x, isl.z) > WORLD_SIZE * 0.4, 'vor der Küste');
    assert.ok(heightAt(isl.x, isl.z, 77) > 0, 'Nebeninsel ragt aus dem Wasser');
  }
});

test('Berge: Felswände ringsum, hinauf nur über die Serpentinenpfade', () => {
  const seed = 1337;
  const paths = mountainPaths(seed);
  assert.ok(paths.length >= 3, `${paths.length} Pfade`);
  const p = paths[0];
  // Der Pfad ist überall begehbar: kein Sprung über 0,3 m auf 25 cm Weg, und er endet nahe am Gipfel
  let worst = 0;
  for (let k = 0; k + 1 < p.pts.length; k++) {
    const a = p.pts[k], b = p.pts[k + 1];
    for (let t = 0; t < 8; t++) {
      const f0 = t / 8, f1 = (t + 1) / 8;
      worst = Math.max(worst, Math.abs(heightAt(a.x + (b.x - a.x) * f1, a.z + (b.z - a.z) * f1, seed) - heightAt(a.x + (b.x - a.x) * f0, a.z + (b.z - a.z) * f0, seed)));
    }
  }
  assert.ok(worst < 0.3, `steilste Pfadstelle ${worst.toFixed(2)} m`);
  const end = p.pts[p.pts.length - 1];
  assert.ok(end.y > heightAt(p.peak.x, p.peak.z, seed) - 6, 'Pfad reicht bis unter den Gipfel');
  // Ausschnitt um den Gipfel: von unten ohne Pfad nicht hinauf, mit Pfad schon
  const R = 200, N = R * 2, x0 = p.peak.x - R, z0 = p.peak.z - R;
  const h = new Float32Array(N * N), near = new Uint8Array(N * N);
  let walls = 0;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = x0 + i + 0.5, z = z0 + j + 0.5;
      h[j * N + i] = heightAt(x, z, seed);
      const pa = pathAt(x, z, seed);
      near[j * N + i] = pa && pa.d < 5 ? 1 : 0;
      if (i > 0 && Math.abs(h[j * N + i] - h[j * N + i - 1]) > 5) walls++;
    }
  assert.ok(walls > 500, `${walls} Wandstellen`);
  const climb = (start: number, usePath: boolean) => {
    const seen = new Uint8Array(N * N);
    const q = [start];
    seen[start] = 1;
    let best = -99;
    while (q.length) {
      const k = q.pop()!;
      best = Math.max(best, h[k]);
      const i = k % N, j = (k / N) | 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + a, jj = j + b;
        if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
        const n = jj * N + ii;
        if (seen[n] || (!usePath && near[n]) || h[n] - h[k] > CLIMB_STEP) continue;
        seen[n] = 1;
        q.push(n);
      }
    }
    return best;
  };
  let low = 0, lowH = Infinity;
  for (let i = 0; i < N; i++) for (const k of [i, (N - 1) * N + i, i * N, i * N + N - 1]) if (h[k] > 2 && h[k] < lowH && !near[k]) { lowH = h[k]; low = k; }
  const summit = heightAt(p.peak.x, p.peak.z, seed);
  assert.ok(climb(low, false) < summit - 25, 'ohne Pfad bleibt man weit unter dem Gipfel');
  const s0 = Math.floor(p.pts[0].z - z0) * N + Math.floor(p.pts[0].x - x0);
  assert.ok(climb(s0, true) > summit - 6, 'über den Pfad bis auf den Gipfel');
});
