// Ich-Perspektive: Maus-Blick (Pointer Lock), Laufen, Sprinten, Springen, Schwimmen und Kollision mit Bauteilen.
import * as THREE from 'three';
import { WATER_LEVEL, WORLD_SIZE } from '../logic/terrain.ts';

export interface Box { x: number; y: number; z: number; hx: number; hy: number; hz: number }

const EYE = 1.65;
const RADIUS = 0.35;
const GRAVITY = 22;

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
  /** Ansicht: von hinten über die Schulter (Standard) oder aus den Augen; V schaltet um */
  view: 'third' | 'first' = 'third';
  /** Abstand der Kamera hinter der Figur (Mausrad im Spiel ändert ihn nicht, damit die Schnellleiste bleibt) */
  camDist = 3.6;
  private groundFn: ((x: number, z: number) => number) | null = null;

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
    if (this.blocked(next, boxes) || solid?.(next.x, next.z, RADIUS)) next.x = this.pos.x;
    next.z += this.vel.z * dt;
    if (this.blocked(next, boxes) || solid?.(next.x, next.z, RADIUS)) next.z = this.pos.z;
    next.y += this.vel.y * dt;

    // Boden: Gelände oder Oberseite eines Bauteils unter den Füssen
    let floor = ground(next.x, next.z);
    for (const b of boxes) {
      if (Math.abs(next.x - b.x) < b.hx + RADIUS * 0.5 && Math.abs(next.z - b.z) < b.hz + RADIUS * 0.5) {
        const top = b.y + b.hy;
        if (top <= this.pos.y + 0.6 && top > floor) floor = top;
      }
    }
    this.onGround = false;
    if (next.y <= floor) {
      next.y = floor;
      if (this.vel.y < 0) this.vel.y = 0;
      this.onGround = true;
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
    this.syncCamera();
  }

  syncCamera(): void {
    this.camera.position.copy(this.eye());
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    if (this.view === 'third') this.pullBack(this.camDist, 0.45, 0.25);
  }

  /** Kamera hinter die Figur setzen: Abstand, seitlicher Versatz (Schulter), Höhe; nie unter den Boden */
  pullBack(dist: number, side: number, up: number): void {
    const f = this.forward();
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const p = this.camera.position;
    p.addScaledVector(f, -dist).addScaledVector(right, side);
    p.y += up;
    const g = this.groundFn ? this.groundFn(p.x, p.z) : -Infinity;
    if (p.y < g + 0.4) p.y = g + 0.4;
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
