import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Bay } from '../world/hall';
import { HALL_END_Z, HALL_START_Z } from '../world/hall';

export type Mode = 'intro' | 'tour' | 'flying' | 'room';

const TOUR_Z0 = HALL_START_Z - 3;
const TOUR_Z1 = HALL_END_Z + 9;
const EYE = 1.72;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

interface Flight {
  p0: THREE.Vector3; p1: THREE.Vector3; p2: THREE.Vector3;
  t0: THREE.Vector3; t1: THREE.Vector3; t2: THREE.Vector3;
  fov0: number; fov1: number;
  dur: number; time: number;
  done: () => void;
}

/** Kameraführung: Intro-Einstellung, Gang durch die Halle, Flüge zwischen Räumen, freie Kamera im Raum. */
export class Director {
  mode: Mode = 'intro';
  controls: OrbitControls;
  /** 0 = Eingang, 1 = Ende der Halle */
  progress = 0;
  private progressTarget = 0;
  private flight: Flight | null = null;
  private look = new THREE.Vector3();
  private parallax = new THREE.Vector2();
  private parallaxTarget = new THREE.Vector2();
  activeBay: Bay | null = null;
  reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(readonly camera: THREE.PerspectiveCamera, dom: HTMLElement) {
    this.controls = new OrbitControls(camera, dom);
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.6;
    this.controls.zoomSpeed = 0.7;
    camera.position.set(-6, 3.4, 34);
    this.look.set(0, 3.2, -10);
    camera.lookAt(this.look);
  }

  tourZ(p = this.progress) { return THREE.MathUtils.lerp(TOUR_Z0, TOUR_Z1, p); }
  zToProgress(z: number) { return THREE.MathUtils.clamp((z - TOUR_Z0) / (TOUR_Z1 - TOUR_Z0), 0, 1); }

  private tourPose(p: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
    const z = this.tourZ(p);
    const sway = Math.sin(p * Math.PI * 5) * 0.35;
    outPos.set(sway, EYE, z);
    outLook.set(sway * 0.4 + this.parallax.x * 2.2, EYE - 0.1 + this.parallax.y * 1.2, z - 8);
  }

  setParallax(x: number, y: number) {
    if (this.reducedMotion) this.parallaxTarget.set(0, 0);
    else this.parallaxTarget.set(x, y);
  }

  get isFlying() { return this.mode === 'flying' && this.flight !== null; }

  /** Laufende Kamerafahrt sofort beenden */
  skipFlight() { if (this.flight) this.flight.time = this.flight.dur; }

  scroll(delta: number) {
    if (this.mode !== 'tour') return;
    this.progressTarget = THREE.MathUtils.clamp(this.progressTarget + delta, 0, 1);
  }

  setProgress(p: number) { this.progressTarget = THREE.MathUtils.clamp(p, 0, 1); }

  private fly(toPos: THREE.Vector3, toLook: THREE.Vector3, fov: number, via: THREE.Vector3 | null, done: () => void) {
    const p0 = this.camera.position.clone();
    const t0 = this.mode === 'room' ? this.controls.target.clone() : this.look.clone();
    const dist = p0.distanceTo(toPos);
    const p1 = via ? via.clone() : p0.clone().lerp(toPos, 0.5).add(new THREE.Vector3(0, Math.min(2.5, dist * 0.12), 0));
    this.controls.enabled = false;
    this.mode = 'flying';
    this.flight = {
      p0, p1, p2: toPos.clone(),
      t0, t1: t0.clone().lerp(toLook, 0.5), t2: toLook.clone(),
      fov0: this.camera.fov, fov1: fov,
      dur: this.reducedMotion ? 0.01 : THREE.MathUtils.clamp(1.4 + dist * 0.045, 1.6, 3.4),
      time: 0,
      done
    };
  }

  enterTour(onDone?: () => void) {
    const pos = new THREE.Vector3(), look = new THREE.Vector3();
    this.progress = this.progressTarget = this.activeBay ? this.zToProgress(this.activeBay.z) : 0;
    this.tourPose(this.progress, pos, look);
    const via = this.activeBay ? new THREE.Vector3(this.activeBay.side * 1.5, 2.4, this.activeBay.z + 1.5) : null;
    this.activeBay = null;
    this.fly(pos, look, 52, via, () => { this.mode = 'tour'; this.look.copy(look); onDone?.(); });
  }

  enterBay(bay: Bay, onDone?: () => void) {
    const from = this.activeBay;
    let via: THREE.Vector3 | null = null;
    if (from && from !== bay) {
      via = new THREE.Vector3(0, 2.6, (from.z + bay.z) / 2);
    } else if (!from) {
      via = new THREE.Vector3(bay.side * 0.6, 2.1, bay.z + 2.5);
    }
    this.activeBay = bay;
    this.fly(bay.worldView, bay.worldFocus, 50, via, () => {
      this.mode = 'room';
      const c = this.controls;
      c.target.copy(bay.worldFocus);
      const off = bay.worldView.clone().sub(bay.worldFocus);
      const theta = Math.atan2(off.x, off.z);
      c.minAzimuthAngle = theta - 0.95;
      c.maxAzimuthAngle = theta + 0.95;
      c.minPolarAngle = 0.35;
      c.maxPolarAngle = Math.PI / 2 - 0.04;
      c.minDistance = 2.2;
      c.maxDistance = Math.max(7, off.length() * 1.3);
      c.enabled = true;
      c.update();
      onDone?.();
    });
  }

  update(dt: number, t: number) {
    this.parallax.lerp(this.parallaxTarget, 1 - Math.exp(-3 * dt));
    if (this.mode === 'intro') {
      const a = this.reducedMotion ? 0.6 : t * 0.05;
      this.camera.position.set(-6 + Math.sin(a) * 2.5, 3.4 + Math.sin(a * 0.7) * 0.3, 34 - Math.sin(a * 0.5));
      this.look.set(this.parallax.x * 3, 3.0 + this.parallax.y, -10);
      this.camera.lookAt(this.look);
      return;
    }
    if (this.mode === 'flying' && this.flight) {
      const f = this.flight;
      f.time += dt;
      const k = easeInOut(Math.min(1, f.time / f.dur));
      const q = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, out: THREE.Vector3) =>
        out.set(0, 0, 0).addScaledVector(a, (1 - k) * (1 - k)).addScaledVector(b, 2 * (1 - k) * k).addScaledVector(c, k * k);
      q(f.p0, f.p1, f.p2, this.camera.position);
      q(f.t0, f.t1, f.t2, this.look);
      this.camera.fov = THREE.MathUtils.lerp(f.fov0, f.fov1, k);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.look);
      if (k >= 1) { this.flight = null; f.done(); }
      return;
    }
    if (this.mode === 'tour') {
      this.progress = THREE.MathUtils.lerp(this.progress, this.progressTarget, 1 - Math.exp(-4 * dt));
      const pos = new THREE.Vector3(), look = new THREE.Vector3();
      this.tourPose(this.progress, pos, look);
      this.camera.position.lerp(pos, 1 - Math.exp(-8 * dt));
      this.look.lerp(look, 1 - Math.exp(-6 * dt));
      this.camera.lookAt(this.look);
      return;
    }
    if (this.mode === 'room') this.controls.update();
  }

  /** Punkt, an dem Licht- und Schattenauflösung konzentriert werden */
  focusPoint(out: THREE.Vector3) {
    if (this.mode === 'room' && this.activeBay) return out.copy(this.activeBay.worldFocus);
    return out.copy(this.camera.position).add(new THREE.Vector3(0, 0, -6).applyQuaternion(this.camera.quaternion));
  }
}
