// Ich-Perspektive: Maus-Blick (Pointer Lock), Laufen, Sprinten, Springen, Schwimmen und Kollision mit Bauteilen.
import * as THREE from 'three';
import { WATER_LEVEL, WORLD_SIZE } from '../logic/terrain.ts';
import { settings } from './settings.ts';

export interface Box { x: number; y: number; z: number; hx: number; hy: number; hz: number }

/** Augenhöhe: die Figur ist rund 1,8 m gross (Kopf bis 1,8 m, Augen auf 1,6 m) */
export const EYE = 1.6;
const RADIUS = 0.32;
const GRAVITY = 22;
/** Ein Block wird von selbst erstiegen, höhere Stufen sind Wände */
const STEP_UP = 1.05;

export class Player {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  onGround = false;
  sprinting = false;
  moving = false;
  inWater = false;
  readonly keys = new Set<string>();
  /** Ansicht: von hinten über die Schulter oder aus den Augen; V oder die Einstellungen (Zahnrad) schalten um */
  view: 'third' | 'first' = settings.view;
  /** Abstand der Kamera hinter der Figur (Mausrad im Spiel ändert ihn nicht, damit die Schnellleiste bleibt) */
  camDist = 3.2;
  private groundFn: ((x: number, z: number) => number) | null = null;
  /** Bodenhöhe beim letzten Bodenkontakt: im Sprung kommt man nicht höher hinauf als eine Stufe darüber */
  private lastGround = 0;
  /** Kamera gleitet nach einer Blockstufe weich nach (negativ = Kamera noch unten) */
  private stepLag = 0;
  /** Für die Kamera von hinten: steckt dieser Punkt in einem Hindernis (Felsen, Stamm, Bauteil)? */
  camSolid: ((x: number, y: number, z: number) => boolean) | null = null;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  look(dx: number, dy: number, sens: number): void {
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.5, 1.5);
  }

  forward(): THREE.Vector3 {
    return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  eye(): THREE.Vector3 {
    return this.pos.clone().setY(this.pos.y + EYE);
  }

  update(dt: number, ground: (x: number, z: number) => number, boxes: Box[], stamina: number, speedMul = 1, solid?: (x: number, z: number, r: number) => boolean): void {
    this.groundFn = ground;
    const k = this.keys;
    const f = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    const s = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    this.moving = f !== 0 || s !== 0;
    const g = ground(this.pos.x, this.pos.z);
    this.inWater = this.pos.y + 1.0 < WATER_LEVEL && g < WATER_LEVEL - 0.6;
    this.sprinting = k.has('ShiftLeft') && stamina > 2 && f > 0 && !this.inWater;
    const speed = (this.inWater ? 3 : this.sprinting ? 8.5 : 4.8) * speedMul;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const wish = new THREE.Vector3(-sin * f + cos * s, 0, -cos * f - sin * s);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speed);
    // Am Boden direkt steuern, in der Luft nur sanft
    const control = this.onGround || this.inWater ? 12 : 2;
    this.vel.x += (wish.x - this.vel.x) * Math.min(1, control * dt);
    this.vel.z += (wish.z - this.vel.z) * Math.min(1, control * dt);

    if (this.inWater) {
      // Auftrieb: zur Wasseroberfläche treiben, Leertaste schwimmt nach oben
      const target = WATER_LEVEL - 1.25 + (k.has('Space') ? 0.6 : 0);
      this.vel.y += (target - this.pos.y) * 4 * dt - this.vel.y * 3 * dt;
    } else {
      this.vel.y -= GRAVITY * dt;
      if (k.has('Space') && this.onGround) {
        this.vel.y = 7.2;
        this.onGround = false;
      }
    }

    // Horizontal getrennt nach Achsen bewegen, damit man an Wänden entlanggleitet
    const next = this.pos.clone();
    next.x += this.vel.x * dt;
    if (this.blocked(next, boxes) || solid?.(next.x, next.z, RADIUS) || this.wall(next, ground)) next.x = this.pos.x;
    next.z += this.vel.z * dt;
    if (this.blocked(next, boxes) || solid?.(next.x, next.z, RADIUS) || this.wall(next, ground)) next.z = this.pos.z;
    next.y += this.vel.y * dt;

    // Boden: höchste Blocksäule unter dem Körper (man steht auch auf einer Kante) oder ein Bauteil
    let floor = this.footFloor(next.x, next.z, ground);
    for (const b of boxes) {
      if (Math.abs(next.x - b.x) < b.hx + RADIUS * 0.5 && Math.abs(next.z - b.z) < b.hz + RADIUS * 0.5) {
        const top = b.y + b.hy;
        if (top <= this.pos.y + 0.6 && top > floor) floor = top;
      }
    }
    const wasOnGround = this.onGround;
    this.onGround = false;
    if (next.y <= floor) {
      // Stufe hinauf: Körper springt auf den Block, die Kamera folgt weich
      if (wasOnGround && floor - this.pos.y > 0.2) this.stepLag -= floor - Math.max(next.y, this.pos.y);
      next.y = floor;
      if (this.vel.y < 0) this.vel.y = 0;
      this.onGround = true;
      this.lastGround = floor;
    }
    // Decke über dem Kopf
    for (const b of boxes) {
      if (Math.abs(next.x - b.x) < b.hx && Math.abs(next.z - b.z) < b.hz) {
        const bottom = b.y - b.hy;
        if (bottom > this.pos.y + 0.5 && next.y + EYE + 0.15 > bottom) {
          next.y = bottom - EYE - 0.15;
          if (this.vel.y > 0) this.vel.y = 0;
        }
      }
    }
    const lim = WORLD_SIZE * 0.7;
    next.x = THREE.MathUtils.clamp(next.x, -lim, lim);
    next.z = THREE.MathUtils.clamp(next.z, -lim, lim);
    this.pos.copy(next);
    this.stepLag *= Math.exp(-dt * 14);
    this.syncCamera();
  }

  /** Höchste Säule unter dem Körper (Quadrat mit halber Breite RADIUS) */
  private footFloor(x: number, z: number, ground: (x: number, z: number) => number): number {
    const r = RADIUS * 0.85;
    return Math.max(ground(x - r, z - r), ground(x + r, z - r), ground(x - r, z + r), ground(x + r, z + r));
  }

  /** Steht an der neuen Stelle eine Blockwand, die höher als eine Stufe über den Füssen ist? */
  private wall(p: THREE.Vector3, ground: (x: number, z: number) => number): boolean {
    // Aus dem Wasser kommt man auf jede Uferstufe bis einen Block über dem Wasserspiegel
    if (this.inWater) return this.footFloor(p.x, p.z, ground) > Math.max(p.y + 1.6, WATER_LEVEL + 1.1);
    // Im Sprung zählt die Stufe ab dem Boden, von dem man abgesprungen ist: Felswände lassen sich so nicht
    // hinaufhüpfen (früher reichte ein Sprung plus Stufe für über 2 m)
    const from = this.onGround ? Math.max(this.pos.y, p.y) : Math.min(Math.max(this.pos.y, p.y), this.lastGround);
    return this.footFloor(p.x, p.z, ground) > from + STEP_UP;
  }

  syncCamera(): void {
    this.camera.position.copy(this.eye());
    this.camera.position.y += this.stepLag;
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    if (this.view === 'third') this.pullBack(this.camDist, 0.4, 0.22);
  }

  /** Kamera hinter die Figur setzen: Abstand, seitlicher Versatz (Schulter), Höhe; nie unter den Boden */
  pullBack(dist: number, side: number, up: number): void {
    const f = this.forward();
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const p = this.camera.position;
    const from = p.clone();
    const to = p.clone().addScaledVector(f, -dist).addScaledVector(right, side);
    to.y += up;
    // Nicht in Blöcke oder Felsen: vom Kopf aus zurückgehen, bis etwas im Weg ist
    let t = 1;
    if (this.groundFn || this.camSolid) {
      const q = new THREE.Vector3();
      for (let k = 1; k <= 24; k++) {
        const s = k / 24;
        q.lerpVectors(from, to, s);
        const g = this.groundFn ? this.groundFn(q.x, q.z) : -Infinity;
        if (q.y < g + 0.25 || this.camSolid?.(q.x, q.y, q.z)) {
          t = Math.max(0.08, (k - 1.5) / 24);
          break;
        }
      }
    }
    p.lerpVectors(from, to, t);
  }

  /** Steht der Spielerkörper an dieser Stelle in einem Bauteil? Stufen bis 0,6 m werden überstiegen. */
  private blocked(p: THREE.Vector3, boxes: Box[]): boolean {
    for (const b of boxes) {
      if (Math.abs(p.x - b.x) > b.hx + RADIUS || Math.abs(p.z - b.z) > b.hz + RADIUS) continue;
      const top = b.y + b.hy;
      const bottom = b.y - b.hy;
      if (top <= p.y + 0.6 || bottom >= p.y + EYE + 0.1) continue;
      return true;
    }
    return false;
  }
}
