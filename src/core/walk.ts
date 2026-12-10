// Freies Gehen (Taste Z): Bewegung wie eine Spielfigur auf Augenhöhe, mit Kollision an Wänden und Türöffnungen.
// Reine Rechnung ohne DOM, damit sie ohne Browser prüfbar ist.
import * as THREE from 'three';
import { insideWorld, SPACE, type BayPose } from './space.ts';

export const WALK = {
  eye: 1.72,
  /** Gehgeschwindigkeit in m/s; mit Umschalt schneller */
  speed: 3.2,
  run: 6.4,
  /** Drehung mit den Pfeiltasten in rad/s */
  turn: 1.9,
  /** Abstand des Körpers zu Wänden */
  radius: 0.5,
  /** Wie weit man vor den Eingang treten darf: bis ans Ende des Stegs über dem Wasserbecken */
  frontLimit: SPACE.hallStartZ + 14,
  /** Halbe lichte Breite des Eingangsportals und des Stegs (world/hall.ts) */
  portalHalf: 3.3,
  pathHalf: 1.8,
  /** Blick nach oben und unten begrenzen */
  pitchMax: 1.2
} as const;

export interface WalkInput {
  /** +1 vorwärts, -1 rückwärts */
  forward: number;
  /** +1 nach rechts, -1 nach links */
  strafe: number;
  /** +1 nach rechts drehen, -1 nach links */
  turn: number;
  run: boolean;
}

export interface WalkState { yaw: number; pitch: number }

/** Begehbar für die Spielfigur: Korridor, Räume, Türöffnungen und ein Stück Vorplatz */
export function walkable(p: THREE.Vector3, bays: readonly BayPose[], obstacles: readonly Obstacle[] = []): boolean {
  if (p.z > WALK.frontLimit || Math.abs(p.x) > 12) return false;
  // Durch das Portal in der Fassade und draussen nur auf dem Steg, nicht durch Wände oder übers Wasser
  if (p.z > SPACE.hallStartZ - 0.1 && Math.abs(p.x) > WALK.portalHalf - WALK.radius) return false;
  if (p.z > SPACE.hallStartZ + 1.2 && Math.abs(p.x) > WALK.pathHalf - WALK.radius) return false;
  for (const o of obstacles) if ((p.x - o.x) ** 2 + (p.z - o.z) ** 2 < (o.r + WALK.radius) ** 2) return false;
  return insideWorld(p, bays, WALK.radius);
}

/** Runde Sperrfläche am Boden, z. B. der Sockel eines Exponats */
export interface Obstacle { x: number; z: number; r: number }

const step = new THREE.Vector3();
const probe = new THREE.Vector3();

/** Blickrichtung aus Gier- und Nickwinkel (yaw 0 = Blick in −z, also den Gang hinunter) */
export function lookDir(s: WalkState, out = new THREE.Vector3()): THREE.Vector3 {
  const c = Math.cos(s.pitch);
  return out.set(-Math.sin(s.yaw) * c, Math.sin(s.pitch), -Math.cos(s.yaw) * c);
}

/** Winkel aus einer Blickrichtung zurückgewinnen */
export function stateFromDir(dir: THREE.Vector3): WalkState {
  const d = dir.clone().normalize();
  return { yaw: Math.atan2(-d.x, -d.z), pitch: THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)), -WALK.pitchMax, WALK.pitchMax) };
}

/**
 * Einen Schritt gehen. Trifft die Figur auf eine Wand, gleitet sie an ihr entlang (Achsen einzeln prüfen).
 * Liegt die Figur bereits ausserhalb (z. B. nach dem Umschalten aus einer Kamerafahrt), darf sie sich frei bewegen,
 * bis sie wieder im begehbaren Bereich ist.
 */
export function walkStep(pos: THREE.Vector3, s: WalkState, input: WalkInput, dt: number, bays: readonly BayPose[], obstacles: readonly Obstacle[] = []): void {
  s.yaw -= input.turn * WALK.turn * dt;
  const speed = (input.run ? WALK.run : WALK.speed) * dt;
  const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw);
  // vorwärts = (−sin, −cos), rechts = (cos, −sin)
  step.set(-sin * input.forward + cos * input.strafe, 0, -cos * input.forward - sin * input.strafe);
  if (step.lengthSq() > 1) step.normalize();
  step.multiplyScalar(speed);
  pos.y = WALK.eye;
  if (step.lengthSq() === 0) return;
  const was = walkable(pos, bays, obstacles);
  probe.copy(pos).add(step);
  if (!was || walkable(probe, bays, obstacles)) { pos.copy(probe); return; }
  probe.set(pos.x + step.x, pos.y, pos.z);
  if (walkable(probe, bays, obstacles)) { pos.copy(probe); return; }
  probe.set(pos.x, pos.y, pos.z + step.z);
  if (walkable(probe, bays, obstacles)) pos.copy(probe);
}

/** Maus oder Finger ziehen: Pixel in Winkel */
export function walkLook(s: WalkState, dx: number, dy: number, sensitivity = 0.0034): void {
  s.yaw -= dx * sensitivity;
  s.pitch = THREE.MathUtils.clamp(s.pitch - dy * sensitivity, -WALK.pitchMax, WALK.pitchMax);
}

/** In welchem Raum steht die Figur? −1 = im Gang */
export function bayAt(pos: THREE.Vector3, bays: readonly BayPose[]): number {
  for (let i = 0; i < bays.length; i++) {
    const b = bays[i];
    const lz = SPACE.corridorHalf - b.side * pos.x;
    const lx = b.side * (pos.z - b.z);
    if (lz < -SPACE.wall && Math.abs(lx) <= SPACE.bayHalf) return i;
  }
  return -1;
}
