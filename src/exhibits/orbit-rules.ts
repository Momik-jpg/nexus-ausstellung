// Spielregeln von Orbit Defender, Zeile für Zeile aus dem C#-Original übertragen (GameSettings, GameSession, PlayerShip,
// LaserShot, Asteroid, SpawnService, CollisionService und UpdatePlaying). Positionen sind Mittelpunkte, Kollisionen Kreise.

export const W = 1280, H = 720;
export const SHIP_W = 56, SHIP_H = 34, COOLDOWN = 0.22;
const SHIP_SPEED = 430, SHOT_SPEED = 650, SHOT_W = 6, SHOT_H = 18, ROCK_SPEED = 125, LEVEL_STEP = 350;

export interface Star { x: number; y: number; speed: number; size: number; light: number }
export interface Rock { x: number; y: number; vx: number; vy: number; size: number; points: number }
export interface Shot { x: number; y: number }
export interface Input { dx: number; dy: number; fire: boolean }
export interface Run { x: number; y: number; cooldown: number; score: number; lives: number; level: number; time: number; spawn: number; rocks: Rock[]; shots: Shot[] }
type Random = () => number;

export const newRun = (): Run => ({ x: W / 2, y: H - 90, cooldown: 0, score: 0, lives: 3, level: 1, time: 0, spawn: 0, rocks: [], shots: [] });

export const spawnInterval = (level: number) => Math.max(0.32, 1.1 - (level - 1) * 0.08);

export function createRock(level: number, random: Random = Math.random): Rock {
  const range = (a: number, b: number) => a + random() * (b - a);
  const size = range(30, 82), x = range(size * 0.55, W - size * 0.55);
  const vy = ROCK_SPEED * (1 + (level - 1) * 0.13) + range(25, 95);
  const vx = range(-70, 70) + (level - 1) * 3.2 * (random() < 0.5 ? -1 : 1);
  return { x, y: -size, vx, vy, size, points: Math.round(14 + size * 0.58 + (level - 1) * 4) };
}

export function createStar(anywhere: boolean, random: Random = Math.random): Star {
  const range = (a: number, b: number) => a + random() * (b - a);
  return { x: range(2, W - 2), y: anywhere ? range(0, H) : range(-120, -4), speed: range(20, 110), size: Math.max(1, Math.trunc(range(1, 3))), light: range(0.35, 0.92) };
}

/** Sterne ziehen nach unten; wer unten hinausläuft, kommt oben neu herein */
export function moveStars(stars: Star[], dt: number, random: Random = Math.random): void {
  stars.forEach((s, i) => { s.y += s.speed * dt; if (s.y > H + 2) stars[i] = createStar(false, random); });
}

const touch = (ax: number, ay: number, ar: number, r: Rock) => (ax - r.x) ** 2 + (ay - r.y) ** 2 <= (ar + r.size * 0.45) ** 2;

/** Ein Zeitschritt; gibt zurück, wie viele Leben er gekostet hat */
export function stepRun(run: Run, input: Input, dt: number, random: Random = Math.random): number {
  run.time += dt;
  const n = Math.max(1, Math.hypot(input.dx, input.dy));
  run.x = Math.min(W - SHIP_W / 2, Math.max(SHIP_W / 2, run.x + input.dx / n * SHIP_SPEED * dt));
  run.y = Math.min(H - SHIP_H / 2, Math.max(SHIP_H / 2, run.y + input.dy / n * SHIP_SPEED * dt));
  run.cooldown = Math.max(0, run.cooldown - dt);
  if (input.fire && run.cooldown <= 0) { run.cooldown = COOLDOWN; run.shots.push({ x: run.x, y: run.y - SHIP_H * 0.68 }); }
  for (const s of run.shots) s.y -= SHOT_SPEED * dt;
  run.shots = run.shots.filter((s) => s.y + SHOT_H >= 0);
  run.spawn += dt;
  if (run.spawn >= spawnInterval(run.level)) { run.spawn = 0; run.rocks.push(createRock(run.level, random)); }
  let lost = 0;
  run.rocks = run.rocks.filter((r) => {
    r.x += r.vx * dt; r.y += r.vy * dt;
    // Unten durchgelassen oder gerammt kostet ein Leben, seitlich hinausgeflogen nicht
    if (r.y - r.size > H + 10) { lost++; return false; }
    if (r.x + r.size < -20 || r.x - r.size > W + 20) return false;
    if (touch(run.x, run.y, SHIP_W * 0.42, r)) { lost++; return false; }
    return true;
  });
  run.lives = Math.max(0, run.lives - lost);
  if (run.lives <= 0) return lost;
  run.rocks = run.rocks.filter((r) => {
    const i = run.shots.findIndex((s) => touch(s.x, s.y, SHOT_W * 0.85, r));
    if (i < 0) return true;
    run.shots.splice(i, 1);
    run.score += r.points;
    run.level = Math.floor(run.score / LEVEL_STEP) + 1;
    return false;
  });
  return lost;
}

/** Steuerung der Vorführung: weicht aus, was gleich trifft, und zielt sonst auf den tiefsten Asteroiden */
export function autopilot(run: Run): Input {
  const aim = run.rocks.reduce<Rock | null>((best, r) => (!best || r.y > best.y ? r : best), null);
  if (!aim) return { dx: 0, dy: 0, fire: false };
  const flight = Math.max(0, (run.y - aim.y) / (SHOT_SPEED + aim.vy)), d = aim.x + aim.vx * flight - run.x;
  return { dx: Math.abs(d) < 8 ? 0 : Math.sign(d), dy: 0, fire: Math.abs(d) < aim.size * 0.45 };
}
