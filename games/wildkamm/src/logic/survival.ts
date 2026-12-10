// Lebenswerte, Tageszeit und Temperatur. Alle Raten pro Sekunde Spielzeit.
import type { ItemDef } from './items.ts';

export interface Vitals {
  health: number;
  hunger: number; // 100 = satt
  thirst: number; // 100 = kein Durst
  stamina: number;
  warmth: number; // 100 = warm, unter 25 friert man
}

export const MAX = 100;

export function freshVitals(): Vitals {
  return { health: MAX, hunger: 80, thirst: 80, stamina: MAX, warmth: MAX };
}

export interface SurvivalInput {
  dt: number;
  sprinting: boolean;
  moving: boolean;
  /** Nacht ist kalt, ausser man steht am Feuer oder unter einer Decke */
  cold: boolean;
  nearFire: boolean;
  inWater: boolean;
  /** Spielerwerte: Kälteschutz 0..0.75, maximales Leben und Ausdauer relativ zu 100 */
  coldResist?: number;
  healthScale?: number;
  staminaScale?: number;
  /** Brennt der Spieler gerade (Feueratem)? */
  burning?: boolean;
}

/** Ein Simulationsschritt. Gibt den erlittenen Schaden in diesem Schritt zurück. */
export function tickVitals(v: Vitals, inp: SurvivalInput): number {
  const { dt } = inp;
  v.hunger = clamp(v.hunger - dt * (inp.sprinting ? 0.32 : 0.16), 0, MAX);
  v.thirst = clamp(v.thirst - dt * (inp.sprinting ? 0.45 : 0.24), 0, MAX);

  if (inp.sprinting && inp.moving) v.stamina = clamp(v.stamina - (dt * 14) / (inp.staminaScale ?? 1), 0, MAX);
  else v.stamina = clamp(v.stamina + dt * (v.hunger > 10 ? 10 : 3), 0, MAX);

  const target = inp.nearFire || inp.burning ? MAX : inp.inWater ? 20 : inp.cold ? 15 : MAX;
  const cooling = target < v.warmth ? 1 - (inp.coldResist ?? 0) : 1;
  v.warmth += (target - v.warmth) * Math.min(1, dt * (inp.nearFire || inp.burning ? 0.5 : 0.08) * cooling);

  let damage = 0;
  if (v.hunger <= 0) damage += 1.2 * dt;
  if (v.thirst <= 0) damage += 1.8 * dt;
  if (v.warmth < 25) damage += 0.8 * dt;
  if (inp.burning) damage += 4 * dt;
  // Mehr maximales Leben heisst: derselbe Schaden kostet einen kleineren Anteil
  damage /= inp.healthScale ?? 1;
  // Gut versorgt heilt man langsam
  if (damage === 0 && v.health > 0 && v.hunger > 50 && v.thirst > 50 && v.warmth > 50) v.health = clamp(v.health + dt * 0.6, 0, MAX);
  v.health = clamp(v.health - damage, 0, MAX);
  return damage;
}

export function eat(v: Vitals, food: NonNullable<ItemDef['food']>): void {
  v.hunger = clamp(v.hunger + food.hunger, 0, MAX);
  v.thirst = clamp(v.thirst + food.thirst, 0, MAX);
  v.health = clamp(v.health + food.health, 0, MAX);
}

/** Dauer eines Tages in Sekunden Echtzeit */
export const DAY_LENGTH = 600;

/** Tageszeit 0..1 (0 = Mitternacht, 0.25 = Sonnenaufgang, 0.5 = Mittag, 0.75 = Sonnenuntergang) */
export function sunElevation(time: number): number {
  return Math.sin((time - 0.25) * Math.PI * 2);
}

export function isNight(time: number): boolean {
  return sunElevation(time) < -0.08;
}

export function clockLabel(time: number): string {
  const mins = Math.floor(time * 24 * 60);
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
}

export function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}
