import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Bay } from '../world/hall';
import { HALL_END_Z, HALL_START_Z } from '../world/hall';
import { confineToBay, flightCurve, flightWaypoints, fovForAspect } from './space';
import { COMFORT_DEFAULT, type Comfort } from './comfort';
import { lookDir, stateFromDir, walkLook, walkStep, type Obstacle, type WalkInput, type WalkState } from './walk';

export type Mode = 'intro' | 'tour' | 'flying' | 'room' | 'walk';

const TOUR_Z0 = HALL_START_Z - 3;
const TOUR_Z1 = HALL_END_Z + 9;
const EYE = 1.72;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

interface Flight {
  /** Weg der Kamera: führt nur durch Türöffnungen und den Korridor */
  path: THREE.Curve<THREE.Vector3>;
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
  /** Bildwinkel für breite Fenster; der tatsächliche Winkel der Kamera folgt dem Seitenverhältnis */
  private baseFov: number;
  reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Blickwinkel beim freien Gehen (Taste Z) */
  readonly walkState: WalkState = { yaw: 0, pitch: 0 };
  private bob = 0;
  /** Regler aus den Einstellungen */
  private comfort: Comfort = COMFORT_DEFAULT;

  constructor(readonly camera: THREE.PerspectiveCamera, dom: HTMLElement) {
    this.baseFov = camera.fov;
    this.controls = new OrbitControls(camera, dom);
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.6;
    this.controls.zoomSpeed = 0.7;
    // Start im Eingang mit Blick durch die Halle
    camera.position.set(0, 2.6, 11.5);
    this.look.set(0, 2.5, -30);
    camera.lookAt(this.look);
  }

  tourZ(p = this.progress) { return THREE.MathUtils.lerp(TOUR_Z0, TOUR_Z1, p); }
  zToProgress(z: number) { return THREE.MathUtils.clamp((z - TOUR_Z0) / (TOUR_Z1 - TOUR_Z0), 0, 1); }

  private tourPose(p: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
    const z = this.tourZ(p);
    const sway = Math.sin(p * Math.PI * 5) * 0.35 * this.comfort.sway;
    outPos.set(sway, EYE, z);
    outLook.set(sway * 0.4 + this.parallax.x * 2.2, EYE - 0.1 + this.parallax.y * 1.2, z - 8);
  }

  setParallax(x: number, y: number) {
    if (this.reducedMotion) this.parallaxTarget.set(0, 0);
    else this.parallaxTarget.set(x, y).multiplyScalar(this.comfort.sway);
  }

  setComfort(c: Comfort) {
    this.comfort = { ...c };
    this.controls.rotateSpeed = 0.6 * c.look;
    this.parallaxTarget.multiplyScalar(c.sway);
  }

  get isFlying() { return this.mode === 'flying' && this.flight !== null; }

  /** Laufende Kamerafahrt sofort beenden */
  skipFlight() { if (this.flight) this.flight.time = this.flight.dur; }

  scroll(delta: number) {
    if (this.mode !== 'tour') return;
    this.progressTarget = THREE.MathUtils.clamp(this.progressTarget + delta, 0, 1);
  }

  setProgress(p: number) { this.progressTarget = THREE.MathUtils.clamp(p, 0, 1); }

  private fly(toPos: THREE.Vector3, toLook: THREE.Vector3, fov: number, fromBay: Bay | null, toBay: Bay | null, done: () => void) {
    const p0 = this.camera.position.clone();
    const t0 = this.mode === 'room' ? this.controls.target.clone() : this.look.clone();
    const path = flightCurve(flightWaypoints(p0, toPos, fromBay, toBay));
    const dist = path.getLength();
    this.controls.enabled = false;
    this.mode = 'flying';
    this.flight = {
      path,
      t0, t1: t0.clone().lerp(toLook, 0.5), t2: toLook.clone(),
      fov0: this.baseFov, fov1: fov,
      dur: this.reducedMotion ? 0.01 : THREE.MathUtils.clamp(1.4 + dist * 0.045, 1.6, 3.4),
      time: 0,
      done
    };
  }

  enterTour(onDone?: () => void) {
    const pos = new THREE.Vector3(), look = new THREE.Vector3();
    this.progress = this.progressTarget = this.activeBay ? this.zToProgress(this.activeBay.z) : 0;
    this.tourPose(this.progress, pos, look);
    const from = this.activeBay;
    this.activeBay = null;
    this.fly(pos, look, 52, from, null, () => { this.mode = 'tour'; this.look.copy(look); onDone?.(); });
  }

  enterBay(bay: Bay, onDone?: () => void) {
    const from = this.activeBay;
    this.activeBay = bay;
    this.fly(bay.worldView, bay.worldFocus, 50, from, bay, () => {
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

  /** Freies Gehen beginnen: die Kamera wird zur Spielfigur, Blickrichtung bleibt erhalten */
  enterWalk() {
    if (this.flight) this.skipFlight();
    this.flight = null;
    this.controls.enabled = false;
    const dir = this.mode === 'room' ? this.controls.target.clone().sub(this.camera.position) : this.camera.getWorldDirection(new THREE.Vector3());
    const s = stateFromDir(dir);
    // Nicht zu steil starten: Im Raum blickt die Kamera oft von oben auf das Exponat
    this.walkState.yaw = s.yaw;
    this.walkState.pitch = THREE.MathUtils.clamp(s.pitch, -0.35, 0.35);
    this.activeBay = null;
    this.baseFov = 56;
    this.mode = 'walk';
  }

  /** Vom freien Gehen in die Führung durch den Gang, an der Stelle, an der man steht */
  leaveWalk(onDone?: () => void) {
    this.progress = this.progressTarget = this.zToProgress(this.camera.position.z + 3);
    const pos = new THREE.Vector3(), look = new THREE.Vector3();
    this.tourPose(this.progress, pos, look);
    this.fly(pos, look, 52, null, null, () => { this.mode = 'tour'; this.look.copy(look); onDone?.(); });
  }

  walkLook(dx: number, dy: number) { if (this.mode === 'walk') walkLook(this.walkState, dx * this.comfort.look, dy * this.comfort.look); }

  /** Eingabe fürs freie Gehen; wird pro Bild gesetzt */
  walkInput: WalkInput = { forward: 0, strafe: 0, turn: 0, run: false };
  walkBays: readonly { side: 1 | -1; z: number }[] = [];
  walkObstacles: readonly Obstacle[] = [];

  /** Kamera-Bildwinkel an Seitenverhältnis und Zielwinkel angleichen */
  private applyFov() {
    const fov = fovForAspect(this.baseFov + (this.mode === 'intro' ? 0 : this.comfort.fov), this.camera.aspect);
    if (Math.abs(this.camera.fov - fov) > 1e-3) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
  }

  update(dt: number, t: number) {
    this.applyFov();
    this.parallax.lerp(this.parallaxTarget, 1 - Math.exp(-3 * dt));
    if (this.mode === 'intro') {
      const a = this.reducedMotion ? 0.6 : t * 0.05;
      // Ruhiges Schweben im Eingang; der Blick folgt leicht dem Zeiger
      this.camera.position.set(Math.sin(a) * 0.7, 2.6 + Math.sin(a * 0.7) * 0.15, 11.5 - Math.sin(a * 0.5) * 0.6);
      this.look.set(this.parallax.x * 3, 2.5 + this.parallax.y, -30);
      this.camera.lookAt(this.look);
      return;
    }
    if (this.mode === 'flying' && this.flight) {
      const f = this.flight;
      f.time += dt;
      const k = easeInOut(Math.min(1, f.time / f.dur));
      const q = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, out: THREE.Vector3) =>
        out.set(0, 0, 0).addScaledVector(a, (1 - k) * (1 - k)).addScaledVector(b, 2 * (1 - k) * k).addScaledVector(c, k * k);
      f.path.getPointAt(k, this.camera.position);
      q(f.t0, f.t1, f.t2, this.look);
      this.baseFov = THREE.MathUtils.lerp(f.fov0, f.fov1, k);
      this.applyFov();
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
    if (this.mode === 'walk') {
      const cam = this.camera.position;
      const before = cam.clone();
      walkStep(cam, this.walkState, this.walkInput, dt, this.walkBays, this.walkObstacles);
      // Leichtes Wippen beim Gehen; mit «Bewegung reduzieren» aus
      const moved = before.distanceTo(cam);
      if (!this.reducedMotion && moved > 1e-4) this.bob += moved * 2.4;
      const bobY = this.reducedMotion ? 0 : Math.sin(this.bob) * 0.025 * this.comfort.sway;
      cam.y += bobY;
      this.camera.lookAt(this.look.copy(cam).add(lookDir(this.walkState)));
      return;
    }
    if (this.mode === 'room') {
      this.controls.update();
      // Die freie Kamera bleibt vor Wänden, Decke und Boden stehen
      if (this.activeBay && confineToBay(this.activeBay, this.controls.target, this.camera.position)) this.camera.lookAt(this.controls.target);
    }
  }

  /** Punkt, an dem Licht- und Schattenauflösung konzentriert werden */
  focusPoint(out: THREE.Vector3) {
    if (this.mode === 'room' && this.activeBay) return out.copy(this.activeBay.worldFocus);
    return out.copy(this.camera.position).add(new THREE.Vector3(0, 0, -6).applyQuaternion(this.camera.quaternion));
  }
}
