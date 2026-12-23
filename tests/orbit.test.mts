// Raum 04: Die Spielregeln stimmen mit dem C#-Original überein (Werte aus GameSettings, SpawnService und CollisionService)
import assert from 'node:assert/strict';
import { autopilot, createRock, H, newRun, spawnInterval, stepRun, W, type Input } from '../src/exhibits/orbit-rules.ts';

const still: Input = { dx: 0, dy: 0, fire: false };
assert.equal(spawnInterval(1), 1.1);
assert.equal(spawnInterval(99), 0.32);
// Zufall 0: kleinster Asteroid, Fall 125 + 25, Drift −70; Punkte 14 + 30 × 0,58 = 31,4
assert.deepEqual(createRock(1, () => 0), { x: 16.5, y: -30, vx: -70, vy: 150, size: 30, points: 31 });
assert.equal(createRock(3, () => 0).points, 39);

const rock = (x: number, y: number, vx = 0, vy = 0) => ({ x, y, vx, vy, size: 40, points: 37 });
// Kreise: Schiff 56 × 0,42 = 23,52 und Asteroid 40 × 0,45 = 18 berühren sich bis 41,52
let run = newRun(); run.rocks = [rock(run.x + 41, run.y)];
assert.equal(stepRun(run, still, 0.001), 1); assert.equal(run.lives, 2);
run = newRun(); run.rocks = [rock(run.x + 42, run.y)];
assert.equal(stepRun(run, still, 0.001), 0);
// Durchgelassen kostet ein Leben, seitlich hinaus nicht
run = newRun(); run.rocks = [rock(100, H + 51)]; assert.equal(stepRun(run, still, 0.001), 1);
run = newRun(); run.rocks = [rock(W + 61, 100)]; assert.equal(stepRun(run, still, 0.001), 0); assert.equal(run.rocks.length, 0);
// Treffer gibt Punkte, ab 350 Punkten Level 2
run = newRun(); run.score = 340; run.shots = [{ x: 300, y: 300 }]; run.rocks = [rock(300, 290)];
stepRun(run, still, 0.001); assert.deepEqual([run.score, run.level, run.shots.length, run.rocks.length], [377, 2, 0, 0]);
// Diagonal ist nicht schneller, und der nächste Schuss braucht 0,22 Sekunden
run = newRun(); const x0 = run.x, y0 = run.y; stepRun(run, { dx: 1, dy: -1, fire: true }, 0.1);
assert.ok(Math.abs(Math.hypot(run.x - x0, run.y - y0) - 43) < 1e-9);
stepRun(run, { dx: 0, dy: 0, fire: true }, 0.1); assert.equal(run.shots.length, 1);
stepRun(run, { dx: 0, dy: 0, fire: true }, 0.13); assert.equal(run.shots.length, 2);
// Die Vorführung hält eine Weile durch
let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
run = newRun(); for (let i = 0; i < 1200; i++) stepRun(run, autopilot(run), 1 / 60, random);
assert.ok(run.lives > 0 && run.score > 200, `${run.lives} Leben, ${run.score} Punkte`);
console.log('orbit ok');
