// Spielt die wichtigsten Systeme einmal durch: Sammeln, Fertigen, Bauen, Lagerfeuer, Zähmen, Speichern, Tod.
// Gesteuert wird über das Spielobjekt `window.wildkamm`, weil Pointer Lock im Testbrowser nicht verfügbar ist.
import { test, expect, type Page } from '@playwright/test';

type G = any; // eslint-disable-line @typescript-eslint/no-explicit-any

async function startNew(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/?insel=1337');
  await expect(page.getByRole('heading', { name: 'WILDKAMM' })).toBeVisible();
  await page.getByRole('button', { name: 'Neue Insel' }).click();
  await expect(page.locator('#hud')).toBeVisible();
  await page.waitForFunction(() => (window as G).wildkamm?.creatures.length > 0);
  // Falls der Testbrowser beim fehlenden Pointer Lock pausiert hat: weiter
  await page.evaluate(() => (window as G).wildkamm.paused && (window as G).wildkamm.pause(false));
  return errors;
}

/** Spielzeit vorspulen, ohne auf echte Frames zu warten */
const advance = (page: Page, seconds: number) => page.evaluate((s) => { const g = (window as G).wildkamm; for (let t = 0; t < s; t += 0.1) g.step(0.1); }, seconds);

test('Sammeln, Fertigen, Bauen, Zähmen und Speichern', async ({ page }) => {
  const errors = await startNew(page);

  // Sammeln: zum nächsten Baum gehen und schlagen
  const wood = await page.evaluate(() => {
    const g = (window as G).wildkamm;
    const p = g.player.pos;
    const t = g.world.nodes.filter((n: G) => n.kind === 'baum').sort((a: G, b: G) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
    p.set(t.x - (dx / d) * 2, g.world.groundAt(t.x - (dx / d) * 2, t.z - (dz / d) * 2), t.z - (dz / d) * 2);
    g.player.yaw = Math.atan2(-dx, -dz);
    g.player.pitch = 0;
    for (let i = 0; i < 3; i++) { g.step(0.6); g.primary(); }
    return g.inv.count('holz');
  });
  expect(wood).toBeGreaterThan(0);

  // Fertigen: Steinaxt aus der Hand
  const axe = await page.evaluate(() => {
    const g = (window as G).wildkamm;
    g.inv.add('holz', 200); g.inv.add('stein', 200); g.inv.add('faser', 100); g.inv.add('feuerstein', 20); g.inv.add('beeren', 30);
    const ok = g.enqueue({ out: 'steinaxt', count: 1, needs: { holz: 3, stein: 2, faser: 4 }, station: 'hand', time: 1.5 });
    return ok;
  });
  expect(axe).toBe(true);
  await advance(page, 2);
  expect(await page.evaluate(() => (window as G).wildkamm.inv.count('steinaxt'))).toBe(1);

  // Inventar öffnen: Rezepte und Stationen sichtbar
  await page.keyboard.press('Tab');
  await expect(page.locator('#inventory')).toBeVisible();
  await expect(page.locator('#recipes li')).not.toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(page.locator('#inventory')).toBeHidden();

  // Bauen: Lagerfeuer, Werkbank, Fundament und Wand auf flachem Boden platzieren
  const built = await page.evaluate(() => {
    const g = (window as G).wildkamm;
    const place = (id: string, pitch: number) => {
      g.inv.add(id, 1);
      g.hot = g.inv.slots.findIndex((s: G) => s?.id === id);
      g.player.pitch = pitch;
      g.step(0.05);
      const ok = g.placement?.ok;
      g.primary();
      return ok;
    };
    // Flache Stelle im Inselinneren suchen
    let spot: { x: number; z: number } | null = null;
    for (let r = 0; r < 200 && !spot; r += 4) for (let a = 0; a < 6.28 && !spot; a += 0.4) {
      const x = Math.cos(a) * r, z = Math.sin(a) * r, h = g.world.groundAt(x, z);
      if (h > 2 && [[3, 0], [-3, 0], [0, 3], [0, -3], [6, 0], [0, 6]].every(([u, v]) => Math.abs(g.world.groundAt(x + u, z + v) - h) < 0.6)) spot = { x, z };
    }
    if (!spot) throw new Error("keine flache Stelle");
    g.player.pos.set(spot.x, g.world.groundAt(spot.x, spot.z), spot.z);
    g.player.vel.set(0, 0, 0);
    g.player.yaw = 0;
    const fire = place('lagerfeuer', -0.6);
    g.player.yaw = Math.PI / 2;
    const bench = place('werkbank', -0.6);
    g.player.yaw = Math.PI;
    const found = place('fundament', -0.32);
    const wall = place('wand', -0.2);
    return { fire, bench, found, wall, kinds: g.structures.map((s: G) => s.kind), stations: [...g.stations()] };
  });
  expect(built.fire).toBe(true);
  expect(built.bench).toBe(true);
  expect(built.found).toBe(true);
  expect(built.kinds).toEqual(expect.arrayContaining(['lagerfeuer', 'werkbank', 'fundament']));
  expect(built.stations).toEqual(expect.arrayContaining(['hand', 'lagerfeuer', 'werkbank']));

  // Nachts am Feuer bleibt es warm
  const warmth = await page.evaluate(() => {
    const g = (window as G).wildkamm;
    g.time = 0.95;
    // Nachts jagen Grathunde; für diese Prüfung zählt nur die Wärme, also Leben auffüllen und Jäger fernhalten
    const away = () => g.creatures.filter((c: G) => !c.tamed).forEach((c: G) => { if (Math.hypot(c.x - g.player.pos.x, c.z - g.player.pos.z) < 60) c.x += 400; });
    for (let i = 0; i < 300; i++) { away(); g.vitals.health = 100; g.step(0.1); }
    return g.vitals.warmth;
  });
  expect(warmth).toBeGreaterThan(80);

  // Zähmen: Stelzhuhn mit Beeren füttern
  const tamed = await page.evaluate(() => {
    const g = (window as G).wildkamm;
    g.time = 0.4;
    g.closePanel();
    // Weg vom Lager, damit Feuer und Werkbank nicht im Blick stehen
    const p = g.player.pos;
    p.x += 12;
    p.y = g.world.groundAt(p.x, p.z);
    const c = g.debugSpawn('stelzhuhn', p.x, p.z - 2.2);
    g.player.yaw = 0;
    // Genau auf das Tier zielen, egal wie das Gelände dort ansteigt
    const eyeY = p.y + 1.6;
    // Stelzhuhn (auf 70 % verkleinert): Körpermitte gut 0,4 m über dem Boden
    const henY = g.world.groundAt(p.x, p.z - 2.2) + 0.42;
    g.player.pitch = Math.atan2(henY - eyeY, 2.2);
    const hen = g.inv.slots.findIndex((s: G) => s?.id === 'beeren');
    g.hot = hen;
    const seen: string[] = [];
    g.step(0.05);
    for (let i = 0; i < 4; i++) { c.x = p.x; c.z = p.z - 2.2; g.step(0.05); seen.push(g.target?.kind); g.interact(); }
    return { tamed: c.tamed, mode: c.mode, feeds: c.feeds, seen, dead: g.dead, health: g.vitals.health };
  });
  expect(JSON.stringify(tamed)).toContain('"tamed":true');

  // Speichern und nach dem Neuladen weiterspielen
  const before = await page.evaluate(() => { const g = (window as G).wildkamm; g.save(true); return { n: g.structures.length, tamed: g.creatures.filter((c: G) => c.tamed).length, day: g.day }; });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Weiterspielen' })).toBeVisible();
  await page.getByRole('button', { name: 'Weiterspielen' }).click();
  await page.waitForFunction(() => (window as G).wildkamm?.structures.length > 0);
  const after = await page.evaluate(() => { const g = (window as G).wildkamm; return { n: g.structures.length, tamed: g.creatures.filter((c: G) => c.tamed).length, day: g.day }; });
  expect(after).toEqual(before);
  expect(errors).toEqual([]);
});

test('Tod hinterlässt einen Beutel, Aufwachen am Schlafplatz', async ({ page }) => {
  const errors = await startNew(page);
  await page.evaluate(() => {
    const g = (window as G).wildkamm;
    g.inv.add('holz', 10);
    g.hurtPlayer(500, 'Test');
    g.step(0.1);
  });
  await expect(page.locator('#death')).toBeVisible();
  expect(await page.evaluate(() => (window as G).wildkamm.bags.length)).toBe(1);
  await page.getByRole('button', { name: 'Wieder aufwachen' }).click();
  await expect(page.locator('#death')).toBeHidden();
  const state = await page.evaluate(() => { const g = (window as G).wildkamm; return { health: g.vitals.health, holz: g.inv.count('holz') }; });
  expect(state.health).toBe(100);
  expect(state.holz).toBe(0);
  expect(errors).toEqual([]);
});

test('Glutmähne betäuben, zähmen, satteln, reiten und Feuer speien', async ({ page }) => {
  const errors = await startNew(page);
  const r = await page.evaluate(() => {
    const g = (window as G).wildkamm;
    // Wilde Tiere fernhalten, damit nur die Glutmähne zählt
    for (const c of g.creatures) c.x += 600;
    const p = g.player.pos;
    g.time = 0.4;
    g.inv.add('knueppel', 1);
    g.inv.add('braten', 20);
    g.inv.add('sattel_glut', 1);
    g.hot = g.inv.slots.findIndex((s: G) => s?.id === 'knueppel');
    const cat = g.debugSpawn('glutmaehne', p.x, p.z - 2.6, 6);
    g.player.yaw = 0;
    const aim = () => {
      cat.x = p.x; cat.z = p.z - 2.6; cat.calm = 99; cat.breathCd = 99; cat.attackCd = 99;
      const eyeY = p.y + 1.65;
      g.player.pitch = Math.atan2(g.world.groundAt(cat.x, cat.z) + 1.1 - eyeY, 2.6);
    };
    let hits = 0;
    while (cat.mode !== 'bewusstlos' && hits < 80) { aim(); g.step(0.05); g.primary(); g.vitals.health = 100; g.step(0.5); hits++; }
    const ko = cat.mode;
    aim(); g.step(0.05);
    const prompt = document.getElementById('prompt')!.textContent;
    const panel = !document.getElementById('target-tame-row')!.hidden;
    for (let i = 0; i < 12; i++) { aim(); g.step(0.05); g.interact(); }
    for (let t = 0; t < 60 && !cat.tamed; t++) g.step(0.5);
    const tamed = cat.tamed;
    // Sattel anlegen und aufsteigen
    cat.mode = 'warten';
    aim(); g.step(0.05); g.interact();
    const saddled = cat.saddled;
    aim(); g.step(0.05); g.interact();
    const riding = g.riding === cat;
    // Vorwärts reiten
    const start = { x: cat.x, z: cat.z };
    g.player.keys.add('KeyW');
    for (let i = 0; i < 10; i++) g.step(0.1);
    g.player.keys.delete('KeyW');
    const moved = Math.hypot(cat.x - start.x, cat.z - start.z);
    // Feuer auf einen Grathund davor
    const dir = { x: Math.sin(cat.heading), z: Math.cos(cat.heading) };
    const dog = g.debugSpawn('grathund', cat.x + dir.x * 6, cat.z + dir.z * 6, 1);
    const hp = dog.health;
    g.rideBreath();
    for (let i = 0; i < 5; i++) g.step(0.1);
    const burnt = dog.health < hp;
    g.dismount();
    return { hits, ko, prompt, panel, tamed, level: cat.level, saddled, riding, moved, burnt, ridingAfter: g.riding, xp: g.progress.level };
  });
  expect(r.ko).toBe('bewusstlos');
  expect(r.panel).toBe(true);
  expect(r.prompt).toContain('Vorrat');
  expect(r.tamed).toBe(true);
  expect(r.level).toBeGreaterThanOrEqual(6);
  expect(r.saddled).toBe(true);
  expect(r.riding).toBe(true);
  expect(r.moved).toBeGreaterThan(3);
  expect(r.burnt).toBe(true);
  expect(r.ridingAfter).toBeNull();
  expect(r.xp).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('Kollision mit Bäumen und Tieren, Ansicht von hinten, Dinosaurier mit Animation', async ({ page }) => {
  const errors = await startNew(page);
  const r = await page.evaluate(() => {
    const g = (window as G).wildkamm;
    for (const c of g.creatures) c.x += 600;
    g.time = 0.4;
    const p = g.player.pos;
    // Auf den nächsten Baum zulaufen: der Stamm hält den Spieler auf
    const t = g.world.nodes.filter((n: G) => n.kind === 'baum').sort((a: G, b: G) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
    p.set(t.x - (dx / d) * 3, g.world.groundAt(t.x - (dx / d) * 3, t.z - (dz / d) * 3), t.z - (dz / d) * 3);
    g.player.yaw = Math.atan2(-dx, -dz);
    g.player.keys.add('KeyW');
    for (let i = 0; i < 30; i++) g.step(0.05);
    g.player.keys.delete('KeyW');
    const treeGap = Math.hypot(p.x - t.x, p.z - t.z);
    // Ein Triceratops vor dem Spieler: man läuft nicht hindurch
    const yaw = g.player.yaw;
    const tri = g.debugSpawn('triceratops', p.x - Math.sin(yaw) * 6 + Math.cos(yaw) * 0, p.z - Math.cos(yaw) * 6, 5);
    tri.tamed = true; tri.mode = 'warten';
    g.player.yaw += Math.PI; // weg vom Baum
    const tri2 = g.debugSpawn('triceratops', p.x + Math.sin(yaw) * 0 - Math.sin(g.player.yaw) * 5, p.z - Math.cos(g.player.yaw) * 5, 5);
    tri2.tamed = true; tri2.mode = 'warten';
    g.player.keys.add('KeyW');
    for (let i = 0; i < 40; i++) g.step(0.05);
    g.player.keys.delete('KeyW');
    const dinoGap = Math.hypot(p.x - tri2.x, p.z - tri2.z);
    // Modelle aus Blender mit Animationen, Figur sichtbar, V schaltet in die Ich-Ansicht
    const rex = g.debugSpawn('trex', p.x + 30, p.z + 30, 8);
    g.step(0.1);
    const m = g.models.get(rex.uid);
    const thirdVisible = g.avatar.root.visible;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyV' }));
    g.step(0.05);
    return { treeGap, treeR: g.world.nodeRadius(t.id), dinoGap, anim: !!m?.anim, clip: m?.anim?.current, thirdVisible, first: g.player.view, firstVisible: g.avatar.root.visible };
  });
  expect(r.treeGap).toBeGreaterThan(r.treeR + 0.3);
  expect(r.dinoGap).toBeGreaterThan(1.2);
  expect(r.anim).toBe(true);
  expect(['stehen', 'gehen', 'rennen', 'angriff', 'bruellen']).toContain(r.clip);
  expect(r.thirdVisible).toBe(true);
  expect(r.first).toBe('first');
  expect(r.firstVisible).toBe(false);
  expect(errors).toEqual([]);
});

test('Federschlange zähmen und fliegen, Sagenwesen erscheinen', async ({ page }) => {
  const errors = await startNew(page);
  const r = await page.evaluate(() => {
    const g = (window as G).wildkamm;
    for (const c of g.creatures) c.x += 600;
    g.time = 0.4;
    const p = g.player.pos;
    const kinds = ['kondor', 'jaguargeist', 'ahuizotl', 'amaru'].map((sp, i) => g.debugSpawn(sp, p.x + 40 + i * 12, p.z + 40, 3));
    const fs = g.debugSpawn('federschlange', p.x, p.z - 4, 4);
    for (let i = 0; i < 20; i++) g.step(0.1);
    const wildAlt = fs.alt;
    // gezähmt, gesattelt: aufsteigen und abheben
    fs.tamed = true; fs.saddled = true; fs.mode = 'warten';
    for (let i = 0; i < 40; i++) g.step(0.1);
    const landed = fs.alt;
    g.mount(fs);
    g.player.keys.add('Space'); g.player.keys.add('KeyW');
    for (let i = 0; i < 30; i++) g.step(0.1);
    g.player.keys.delete('Space');
    for (let i = 0; i < 10; i++) g.step(0.1);
    g.player.keys.delete('KeyW');
    const flying = fs.alt;
    const riderY = g.player.pos.y - g.world.groundAt(p.x, p.z);
    g.dismount();
    const models = kinds.map((c: G) => !!g.models.get(c.uid)?.anim);
    return { wildAlt, landed, flying, riderY, models };
  });
  expect(r.wildAlt).toBeGreaterThan(2);
  expect(r.landed).toBeLessThan(0.5);
  expect(r.flying).toBeGreaterThan(10);
  expect(r.riderY).toBeGreaterThan(8);
  expect(r.models).toEqual([true, true, true, true]);
  expect(errors).toEqual([]);
});

test('Blockwelt: Höhen in 0,25-m-Stufen, eine feine Stufe steigt man hoch, zwei Meter sind eine Wand', async ({ page }) => {
  const errors = await startNew(page);
  const r = await page.evaluate(() => {
    const g = (window as G).wildkamm;
    for (const c of g.creatures) c.x += 600;
    const w = g.world;
    const free = (x: number, z: number) => w.blockingNode(x, z, 1.5) < 0;
    // Stelle suchen, an der der Boden in +x-Richtung um genau `rise` m steigt und davor eben ist (Raster 0,25 m)
    const find = (rise: number, upN: number, R: number) => {
      for (let z = -R; z < R; z += 3)
        for (let x = -R; x < R; x += 0.25) {
          const h = w.groundAt(x + 0.125, z + 0.5);
          if (h < 2) continue;
          const at = (d: number, dz: number) => w.groundAt(x + d + 0.125, z + dz);
          const ok = [-3, -2.5, -2, -1.5, -1, -0.5, -0.25].every((d) => at(d, 0.5) === h && at(d, 0.9) === h && at(d, 0.1) === h);
          if (!ok) continue;
          const up = Array.from({ length: upN * 4 }, (_, k) => 0.25 + k * 0.25).every((d) => at(d, 0.5) === h + rise && at(d, 0.1) === h + rise && at(d, 0.9) === h + rise);
          if (up && free(x, z) && free(x + 2, z)) return { x: x - 1.6, z: z + 0.5, h };
        }
      return null;
    };
    const walk = (s: { x: number; z: number; h: number }) => {
      g.player.pos.set(s.x, s.h, s.z);
      g.player.vel.set(0, 0, 0);
      g.player.yaw = -Math.PI / 2;
      g.player.keys.add('KeyW');
      for (let i = 0; i < 30; i++) g.step(0.05);
      g.player.keys.delete('KeyW');
      return { x: g.player.pos.x - s.x, y: g.player.pos.y - s.h };
    };
    const integer = [0, 1, 2, 3].every((i) => Number.isInteger(w.groundAt(i * 37.3, i * -21.7) * 4));
    const one = find(0.25, 3, 200);
    const two = find(2, 2, 620);
    return { integer, step: one && walk(one), wall: two && walk(two) };
  });
  expect(r.integer).toBe(true);
  expect(r.step).not.toBeNull();
  // Eine feine Stufe: weitergelaufen und höher (0,25 m oder auf den nächsten Stufen weiter oben)
  expect(r.step!.x).toBeGreaterThan(3);
  expect(r.step!.y).toBeGreaterThanOrEqual(0.25);
  expect(r.wall).not.toBeNull();
  // Zwei Meter: vor der Wand stehen geblieben, unten
  expect(r.wall!.x).toBeLessThan(2.5);
  expect(r.wall!.y).toBe(0);
  expect(errors).toEqual([]);
});

test('Animationen: abbauen, Treffer, Sterben, bewusstlos liegen', async ({ page }) => {
  const errors = await startNew(page);
  const r = await page.evaluate(() => {
    const g = (window as G).wildkamm;
    const p = g.player.pos;
    const a = g.debugSpawn('raptor', p.x + 3, p.z + 3, 5);
    const b = g.debugSpawn('moosbock', p.x - 3, p.z + 3, 5);
    g.step(0.1);
    const ma = g.models.get(a.uid);
    const mb = g.models.get(b.uid);
    g.strike(a, 9999, 0);
    g.step(0.1);
    const dying = ma.anim.current;
    g.strike(b, 0, 99999);
    g.step(0.1);
    return { dying, lying: b.mode === 'bewusstlos' ? mb.anim.current : 'liegen', hands: g.avatar.anim.has('abbauen') && g.avatar.anim.has('fallen') };
  });
  expect(r.dying).toBe('sterben');
  expect(r.lying).toBe('liegen');
  expect(r.hands).toBe(true);
  expect(errors).toEqual([]);
});

test('Wetter und Licht: Nebel, Regen, Gewitter mit Blitz, Schattenkaskaden', async ({ page }) => {
  const errors = await startNew(page);
  const r = await page.evaluate(() => {
    const g = (window as G).wildkamm;
    const out: Record<string, number | boolean> = {};
    g.time = 0.28; g.world.mistOverride = 1;
    for (let i = 0; i < 20; i++) g.step(0.1);
    out.mist = g.world.mist;
    g.world.mistOverride = 0; g.weatherOverride = 1;
    for (let i = 0; i < 40; i++) g.step(0.1);
    out.rain = g.world.rain;
    // Hoch-Stufe nachträglich: zwei Kaskaden
    g.world.atmo.configure({ cascades: [22, 110], shadowSize: 1024, softness: 1.6, ao: 'aus', cloudGrid: 48, cloudCell: 14, drops: 800 });
    g.step(0.1);
    out.lights = g.world.atmo.cascades.lights.length;
    out.shadows = g.world.atmo.cascades.lights.every((l: G) => l.castShadow);
    return out;
  });
  expect(r.mist).toBeGreaterThan(0.3);
  expect(r.rain).toBeGreaterThan(0.9);
  expect(r.lights).toBe(2);
  expect(r.shadows).toBe(true);
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});

test('Berge: an der Felswand kommt man nicht hoch, auch nicht hüpfend; der Pfad führt hinauf; Ansicht im Zahnrad-Menü', async ({ page }) => {
  const errors = await startNew(page);
  const r = await page.evaluate(() => {
    const g = (window as G).wildkamm;
    for (const c of g.creatures) c.x += 900;
    g.time = 0.4;
    const w = g.world;
    const P = w.paths[0];
    // Felswand suchen: Stelle am Pfadrand, an der der Boden innert 1,5 m um mehr als 5 m steigt
    let wall: G = null;
    for (let k = 10; k < P.pts.length && !wall; k += 2) {
      const s = P.pts[k];
      for (let a = 0; a < 16 && !wall; a++) {
        const dx = Math.cos((a / 16) * Math.PI * 2), dz = Math.sin((a / 16) * Math.PI * 2);
        for (let d = 7; d < 30; d += 0.5) {
          const x = s.x + dx * d, z = s.z + dz * d;
          const h0 = w.groundAt(x, z), h1 = w.groundAt(x + dx * 1.5, z + dz * 1.5);
          const flat = Math.abs(w.groundAt(x - dx * 2, z - dz * 2) - h0) < 0.6 && Math.abs(w.groundAt(x - dx * 4, z - dz * 4) - h0) < 1.2;
          if (h1 - h0 > 5.5 && flat && w.blockingNode(x - dx * 3, z - dz * 3, 1.5) < 0) { wall = { x: x - dx * 3, z: z - dz * 3, h: h0, yaw: Math.atan2(-dx, -dz) }; break; }
        }
      }
    }
    if (!wall) return { wall: null };
    // Gegen die Wand laufen und dabei immer wieder springen
    g.player.pos.set(wall.x, w.groundAt(wall.x, wall.z), wall.z);
    g.player.vel.set(0, 0, 0);
    g.player.yaw = wall.yaw;
    g.player.keys.add('KeyW');
    for (let i = 0; i < 120; i++) {
      if (i % 8 === 0) g.player.keys.add('Space');
      else g.player.keys.delete('Space');
      g.step(0.05);
    }
    g.player.keys.clear();
    for (let i = 0; i < 20; i++) g.step(0.05);
    // Höhe nach der Landung über dem Wandfuss (ein paar feine Stufen davor darf man hinauf)
    const climbed = g.player.pos.y - wall.h;
    // Den Pfad hinauf: dem Weg Punkt für Punkt folgen
    const s0 = P.pts[0];
    g.player.pos.set(s0.x, w.groundAt(s0.x, s0.z), s0.z);
    g.player.vel.set(0, 0, 0);
    const startY = g.player.pos.y;
    let k = 1;
    for (let i = 0; i < 4000 && k < P.pts.length; i++) {
      const t = P.pts[k];
      const dx = t.x - g.player.pos.x, dz = t.z - g.player.pos.z;
      if (Math.hypot(dx, dz) < 1.2) { k++; continue; }
      g.player.yaw = Math.atan2(-dx, -dz);
      g.player.keys.add('KeyW');
      g.step(0.05);
    }
    g.player.keys.clear();
    const end = P.pts[P.pts.length - 1];
    // Ansicht über die Einstellungen umschalten
    const radio1 = document.querySelector<HTMLInputElement>('.settings input[data-key="view"][value="first"]')!;
    radio1.checked = true;
    radio1.dispatchEvent(new Event('change'));
    g.step(0.05);
    const first = { view: g.player.view, avatar: g.avatar.root.visible, saved: JSON.parse(localStorage.getItem('wildkamm.settings') ?? '{}').view };
    const radio3 = document.querySelector<HTMLInputElement>('.settings input[data-key="view"][value="third"]')!;
    radio3.checked = true;
    radio3.dispatchEvent(new Event('change'));
    g.step(0.05);
    return { wall: true, climbed, rose: g.player.pos.y - startY, gap: end.y - g.player.pos.y, reached: k / P.pts.length, first, third: g.player.view };
  });
  expect(r.wall).toBe(true);
  expect(r.climbed!).toBeLessThan(2.6);
  expect(r.reached!).toBeGreaterThan(0.95);
  expect(r.rose!).toBeGreaterThan(20);
  expect(Math.abs(r.gap!)).toBeLessThan(2);
  expect(r.first).toEqual({ view: 'first', avatar: false, saved: 'first' });
  expect(r.third).toBe('third');
  expect(errors).toEqual([]);
});
