// Bewegungen der Blockwesen (Spielfigur, Tiere, Sagenwesen), ganz ohne Knochen: jedes Teil hängt an einem Gelenk
// und bekommt pro Bild eine Drehung und eine kleine Verschiebung. Die Bewegungen sind Funktionen der Zeit; dazu
// kommen Schichten, die aus der echten Bewegung des Tiers entstehen (in Kurven neigen, Schwanz schleift nach,
// Atem nach dem Rennen, Blick in die Kurve). Alles bleibt in harten Blöcken: nur Teile drehen, nichts verformt sich.
import type * as THREE from 'three';

/**
 * Rollen der Teile. Die letzten vier sind freiwillig: ein Modell kann sie anhängen, dann knicken Knie und
 * Ellbogen, Füsse bleiben flach und Ohren zucken.
 */
export type AnimRole =
  | 'body' | 'head' | 'neck' | 'jaw' | 'tail' | 'seg' | 'leg' | 'arm' | 'wing' | 'wingtip' | 'stalk'
  | 'shin' | 'foot' | 'ear' | 'hand';

/** Gemeinsame Schnittstelle der Animation (Spielfigur und Tiere) */
export interface AnimLike {
  current: string;
  loop(name: string, timeScale?: number, fade?: number): void;
  once(name: string, timeScale?: number): void;
  has(name: string): boolean;
  update(dt: number): void;
}

export interface Joint { obj: THREE.Object3D; role: AnimRole; side: number; front: boolean; i: number; rest: THREE.Vector3; name: string }
export interface AnimSpec { anims: string[]; biped?: boolean; foldBack?: boolean }

/** Grundtempo der Schleifen (Bogenmass pro Sekunde bei Tempo 1) */
const SPEED: Record<string, number> = { stehen: 1.6, gehen: 7, rennen: 11, fliegen: 6.5, fressen: 2.2, schwimmen: 4.5, reiten: 1.5, fallen: 5, liegen: 1, sterben: 1 };
/** Dauer der Einmal-Bewegungen in Sekunden */
const ONCE: Record<string, number> = { angriff: 0.75, bruellen: 1.6, feuer: 1.1, schlag: 0.5, abbauen: 0.6, sprung: 0.45, landen: 0.38, treffer: 0.32 };
/** Schleifen, die eine gemeinsame Schrittphase haben: beim Wechsel bleibt der Tritt erhalten */
const GAIT = new Set(['stehen', 'gehen', 'rennen']);
/** Jedes Wesen kann umfallen, bewusstlos liegen und zusammenzucken */
const ALWAYS = ['sterben', 'liegen', 'treffer'];
/** Wesen mit Armen und Schlag (die Spielfigur) können dazu abbauen, landen und fallen */
const HANDS = ['abbauen', 'landen', 'fallen'];

const N = 7; // rx, ry, rz, dx, dy, dz, Atem (Skalierung des Rumpfs)
const TAU = Math.PI * 2;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const sat = (v: number) => clamp(v, 0, 1);
const ease = (t: number) => { const x = sat(t); return x * x * (3 - 2 * x); };
const easeOut = (t: number) => 1 - (1 - sat(t)) ** 3;
const fract = (v: number) => v - Math.floor(v);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Glattes Rauschen aus drei Sinuswellen mit krummen Frequenzen */
const wob = (t: number, s: number) => (Math.sin(t * 1.31 + s) + Math.sin(t * 0.73 + s * 2.1) * 0.6 + Math.sin(t * 2.17 + s * 0.7) * 0.3) / 1.9;
/** 0 → 1 → 0 mit weichem Anfang und Ende, für Teilstücke einer Bewegung */
const bump = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : Math.sin(Math.PI * ((t - a) / (b - a))));

/**
 * Schrittkurve eines Beins: lange Stützphase, in der der Fuss nach hinten wandert, kurze Schwungphase, in der er
 * angehoben und schnell nach vorn geführt wird. Liefert Winkel (-1 vorn … 1 hinten) und Hub (0 … 1).
 */
function stride(theta: number, stance: number): [number, number] {
  const u = fract(theta / TAU);
  if (u < stance) {
    const k = u / stance;
    return [-1 + 2 * (k * 0.85 + ease(k) * 0.15), 0];
  }
  const k = (u - stance) / (1 - stance);
  return [1 - 2 * ease(k), Math.sin(Math.PI * k)];
}

type Idle = { kind: 'schauen' | 'schnuppern' | 'schuetteln' | 'strecken' | 'ohr'; t: number; len: number; dir: number };

export class VoxelAnim implements AnimLike {
  current = '';
  private prev = '';
  private ph = Math.random() * 10;
  private prevPh = 0;
  private ts = 1;
  private tsWant = 1;
  private fade = 0;
  private fadeLen = 0.25;
  /** Bei schnellen Wechseln mitten in einer Überblendung: von der eingefrorenen Haltung aus überblenden */
  private fromSnap = false;
  private shot = '';
  private shotT = 0;
  private shotTs = 1;
  private T = Math.random() * 100;
  private stateT = 0;
  private seed = Math.random() * 50;
  // Bewegung des ganzen Wesens, aus der Lage der Wurzel gemessen
  private top: THREE.Object3D | null = null;
  private lastYaw = NaN;
  private lastX = 0;
  private lastY = 0;
  private lastZ = 0;
  private yawRate = 0;
  private tailLag = 0;
  private tailVel = 0;
  private hSpeed = 0;
  private accel = 0;
  private vy = 0;
  private exert = 0;
  private look = 0;
  private lookUp = 0;
  private idle: Idle | null = null;
  private idleIn = 2 + Math.random() * 4;
  private a: Float32Array;
  private b: Float32Array;
  private o: Float32Array;
  private snap: Float32Array;
  private base: Float32Array;
  private parentIdx: Int16Array;
  private hip: number;
  private bird: boolean;
  private quad: boolean;
  private heavy: boolean;
  private bodyMesh: THREE.Object3D | undefined;

  constructor(private joints: Joint[], private names: Set<string>, private spec: AnimSpec) {
    const n = joints.length * N;
    this.a = new Float32Array(n);
    this.b = new Float32Array(n);
    this.o = new Float32Array(n);
    this.snap = new Float32Array(n);
    this.base = new Float32Array(n);
    for (const x of ALWAYS) names.add(x);
    if (names.has('schlag')) for (const x of HANDS) names.add(x);
    this.parentIdx = new Int16Array(joints.length).fill(-1);
    joints.forEach((j, k) => {
      this.parentIdx[k] = joints.findIndex((p) => p.obj === j.obj.parent);
    });
    const legs = joints.filter((j) => j.role === 'leg');
    const body = joints.find((j) => j.role === 'body');
    this.hip = legs.length ? Math.max(...legs.map((l) => l.rest.y + (l.obj.parent && body && l.obj.parent === body.obj ? body.rest.y : 0))) : (body?.rest.y ?? 1);
    this.hip = Math.max(0.3, this.hip);
    this.bird = !!spec.biped && joints.some((j) => j.role === 'wing');
    this.quad = !spec.biped && legs.length >= 4;
    this.heavy = this.hip > 1.9;
    this.bodyMesh = body?.obj.children.find((c) => (c as THREE.Mesh).isMesh);
  }

  has(name: string): boolean {
    return this.names.has(name);
  }

  loop(name: string, timeScale = 1, fade = 0.25): void {
    if (!this.names.has(name)) name = 'stehen';
    this.tsWant = timeScale;
    if (name === this.current) return;
    if (!this.current) this.ts = timeScale;
    // Umfallen und Liegen brauchen etwas mehr Zeit zum Hineingleiten
    if (name === 'sterben' || name === 'liegen') fade = Math.max(fade, 0.3);
    this.fromSnap = this.fade > 0 && !!this.prev;
    if (this.fromSnap) this.snap.set(this.base);
    this.prev = this.current;
    this.prevPh = this.ph;
    this.current = name;
    this.stateT = 0;
    this.fade = fade;
    this.fadeLen = Math.max(1e-3, fade);
    if (name !== 'stehen') this.idle = null;
  }

  once(name: string, timeScale = 1): void {
    if (!this.names.has(name)) return;
    // Ein laufender Schlag wird nicht von einem neuen abgeschnitten, solange er noch zuschlägt
    if (this.shot === name && this.shotT < 0.35 && name !== 'treffer') return;
    this.shot = name;
    this.shotT = 0;
    this.shotTs = timeScale;
  }

  update(dt: number): void {
    this.T += dt;
    this.stateT += dt;
    this.ts += (this.tsWant - this.ts) * Math.min(1, dt * 6);
    this.sense(Math.min(dt, 0.1));

    // Schrittphase: zwischen Gehen und Rennen gleitet das Tempo mit, damit kein Fuss springt
    const cur = this.current || 'stehen';
    const k = this.fade > 0 ? ease(this.fade / this.fadeLen) : 0;
    const shared = this.fade > 0 && GAIT.has(cur) && GAIT.has(this.prev) && !this.fromSnap;
    const sp = SPEED[cur] ?? 2;
    const spPrev = SPEED[this.prev] ?? 2;
    this.ph += dt * (shared ? sp * (1 - k) + spPrev * k : sp) * this.ts;
    if (!shared) this.prevPh += dt * spPrev * this.ts;
    this.pose(cur, this.ph, this.stateT, this.a);
    if (this.fade > 0 && this.prev) {
      this.fade = Math.max(0, this.fade - dt);
      if (this.fromSnap) this.b.set(this.snap);
      else this.pose(this.prev, shared ? this.ph : this.prevPh, this.stateT + 1, this.b);
      for (let i = 0; i < this.a.length; i++) this.a[i] = this.a[i] * (1 - k) + this.b[i] * k;
    }
    this.base.set(this.a);

    if (this.shot) {
      const dur = ONCE[this.shot] ?? 0.6;
      this.shotT += (dt * this.shotTs) / dur;
      if (this.shotT >= 1) this.shot = '';
      else {
        this.o.fill(0);
        this.oncePose(this.shot, this.shotT, this.o);
        // Einmal-Bewegungen setzen weich ein und klingen weich aus
        const w = this.shot === 'treffer' ? 1 : Math.min(1, ease(this.shotT / 0.08), ease((1 - this.shotT) / 0.2));
        for (let i = 0; i < this.a.length; i++) this.a[i] += this.o[i] * w;
      }
    }
    this.layers(dt, cur);

    for (let j = 0; j < this.joints.length; j++) {
      const jt = this.joints[j];
      const o = j * N;
      const v = this.a;
      jt.obj.rotation.set(v[o], v[o + 1], v[o + 2]);
      jt.obj.position.set(jt.rest.x + v[o + 3], jt.rest.y + v[o + 4], jt.rest.z + v[o + 5]);
    }
    const bi = this.joints.findIndex((j) => j.role === 'body');
    if (this.bodyMesh && bi >= 0) {
      const s = this.a[bi * N + 6];
      this.bodyMesh.scale.set(1 + s * 0.6, 1 + s, 1 + s * 0.4);
    }
  }

  /** Misst, wie sich das ganze Wesen gerade bewegt: Drehen, Tempo, Beschleunigung, Steigen */
  private sense(dt: number): void {
    if (!this.top) {
      let t: THREE.Object3D | null = this.joints[0]?.obj ?? null;
      while (t && t.parent && !(t.parent as THREE.Scene).isScene) t = t.parent;
      if (t && t.parent) this.top = t;
      else return;
    }
    const r = this.top;
    const yaw = r.rotation.y;
    const p = r.position;
    const sc = Math.max(0.05, r.scale.x);
    if (Number.isNaN(this.lastYaw) || dt <= 0) {
      this.lastYaw = yaw;
      this.lastX = p.x;
      this.lastY = p.y;
      this.lastZ = p.z;
      return;
    }
    const dx = p.x - this.lastX, dy = p.y - this.lastY, dz = p.z - this.lastZ;
    const jump = dx * dx + dz * dz > 400;
    const rawYaw = jump ? 0 : clamp(wrap(yaw - this.lastYaw) / dt, -6, 6);
    const rawH = jump ? this.hSpeed : Math.hypot(dx, dz) / dt / sc;
    const rawV = jump ? 0 : dy / dt / sc;
    this.lastYaw = yaw;
    this.lastX = p.x;
    this.lastY = p.y;
    this.lastZ = p.z;
    const f = Math.min(1, dt * 6);
    this.yawRate += (rawYaw - this.yawRate) * f;
    const h0 = this.hSpeed;
    this.hSpeed += (rawH - this.hSpeed) * f;
    this.accel += (clamp((this.hSpeed - h0) / dt, -30, 30) - this.accel) * f;
    this.vy += (clamp(rawV, -20, 20) - this.vy) * f;
    // Schwanz als gedämpfte Feder: schleift in Kurven nach und pendelt aus
    const want = this.yawRate * 0.22;
    this.tailVel += ((want - this.tailLag) * 40 - this.tailVel * 7) * dt;
    this.tailLag = clamp(this.tailLag + this.tailVel * dt, -0.6, 0.6);
    // Anstrengung: steigt beim Rennen und Fliegen, sinkt im Stehen langsam
    const hard = this.current === 'rennen' || this.current === 'fliegen' || this.current === 'schwimmen' ? 1 : 0;
    this.exert += (hard - this.exert) * dt * (hard ? 0.25 : 0.08);
  }

  /** Grundhaltung einer Schleife */
  private pose(name: string, ph: number, T: number, out: Float32Array): void {
    out.fill(0);
    const biped = !!this.spec.biped;
    const fold = this.spec.foldBack;
    const H = this.hip;
    const walk = name === 'gehen' ? 1 : name === 'rennen' ? 1.55 : 0;
    const run = name === 'rennen';
    const stance = run ? 0.42 : 0.6;
    // Fliegen: Abschlag schnell und kräftig, Aufschlag ruhiger; dazwischen Gleitstrecken
    const fu = fract(ph / TAU);
    const down = fu < 0.42 ? ease(fu / 0.42) : 1 - ease((fu - 0.42) / 0.58);
    const glide = name === 'fliegen' ? ease((Math.sin(T * 0.33 + this.seed) - 0.35) / 0.4) * (this.ts < 1.25 ? 1 : 0.3) : 0;
    const flap = 1 - glide * 0.85;
    const legLift = new Float32Array(this.joints.length);

    for (let k = 0; k < this.joints.length; k++) {
      const j = this.joints[k];
      const o = k * N;
      const s = j.side || 1;
      // Fussfolge: Zweibeiner links/rechts gegengleich; Vierbeiner im Schritt der Reihe nach, im Galopp paarweise
      let legPh = s >= 0 ? 0 : Math.PI;
      if (!biped) {
        if (run && !this.heavy) legPh = (j.front ? Math.PI * 0.95 : 0) + (s >= 0 ? 0 : Math.PI * 0.28);
        else if (run) legPh += j.front ? 0 : Math.PI;
        else legPh += j.front ? Math.PI / 2 : 0;
      }
      switch (j.role) {
        case 'body':
          if (walk) {
            // Zwei Tiefpunkte pro Schrittfolge, jeweils beim Aufsetzen eines Fusses
            const bob = biped || this.heavy || !run ? 0.5 - 0.5 * Math.cos(2 * ph) : 0.5 - 0.5 * Math.cos(ph + 0.4);
            out[o + 4] = (bob - 0.5) * H * (run ? 0.07 : 0.035);
            if (biped) {
              out[o + 2] = Math.sin(ph) * (run ? 0.03 : 0.045);
              out[o + 1] = Math.sin(ph) * (run ? 0.09 : 0.05);
              out[o] = run ? 0.14 : 0.03;
            } else {
              out[o + 1] = Math.sin(ph) * 0.025;
              out[o + 2] = Math.sin(ph + 0.5) * 0.02;
              if (run) out[o] = this.heavy ? 0.02 : Math.sin(ph + 0.9) * 0.07;
            }
          } else if (name === 'schwimmen') {
            if (biped) {
              out[o] = 1.2;
              out[o + 1] = Math.sin(ph) * 0.18;
              out[o + 2] = Math.sin(ph) * 0.25;
            } else {
              out[o + 4] = -H * 0.25 + Math.sin(ph) * H * 0.03;
              out[o] = -0.08;
            }
          } else if (name === 'fliegen') {
            out[o + 4] = (down - 0.5) * H * 0.08 * flap;
            out[o] = -0.05 * flap;
          } else if (name === 'reiten') {
            out[o] = 0.1;
            out[o + 2] = Math.sin(ph * 2) * 0.02;
          } else if (name === 'fallen') {
            out[o] = -0.08;
          } else if (name === 'liegen') {
            out[o + 4] = -H * 0.06;
            out[o + 6] = Math.sin(T * 1.4) * 0.035;
          } else if (name === 'sterben') {
            const kk = ease(T / 0.7);
            out[o + 4] = -H * 0.28 * kk;
            out[o] = this.quad ? 0.12 * kk : 0.25 * kk;
          } else if (name === 'fressen') {
            out[o] = 0.04;
            out[o + 4] = Math.sin(T * 0.9) * H * 0.004;
          } else {
            // Stehen: ruhiges Gewicht-Verlagern
            out[o + 4] = Math.sin(T * 0.8) * H * 0.006;
            if (biped) {
              out[o + 2] = wob(T * 0.35, this.seed) * 0.025;
              out[o + 3] = wob(T * 0.35, this.seed) * 0.02;
            }
          }
          break;
        case 'leg': {
          if (name === 'reiten') {
            out[o] = -1.45;
            out[o + 2] = s * 0.35;
          } else if (name === 'fliegen') out[o] = this.bird ? 1.3 : 0.9 + Math.sin(ph * 0.5 + s) * 0.05;
          else if (name === 'schwimmen') {
            if (biped && !this.bird) out[o] = 1.3 + Math.sin(ph * 2.5 + (s > 0 ? 0 : Math.PI)) * 0.28;
            else out[o] = Math.sin(ph + legPh) * 0.55 - 0.15;
          } else if (name === 'fallen') {
            out[o] = (s > 0 ? -0.55 : 0.25) + Math.sin(ph + (s > 0 ? 0 : Math.PI)) * 0.15;
            out[o + 2] = s * 0.08;
          } else if (name === 'liegen') {
            out[o] = (j.front ? -0.35 : 0.4) + (s > 0 ? 0.08 : -0.06);
            out[o + 2] = s * 0.12;
          } else if (name === 'sterben') {
            const kk = ease(T / 0.6);
            const tw = T > 0.8 && T < 1.8 ? Math.sin(T * 26 + s) * 0.08 * (1.8 - T) : 0;
            out[o] = ((j.front || biped) && !(biped && s < 0) ? -0.9 : 0.75) * kk + tw;
            out[o + 2] = s * 0.15 * kk;
            out[o + 4] = -H * 0.2 * kk;
          } else if (walk) {
            const [ang, lift] = stride(ph + legPh, stance);
            out[o] = ang * (run ? 0.62 : 0.42) * (this.heavy ? 0.8 : 1);
            out[o + 4] = lift * H * (run ? 0.12 : 0.07);
            legLift[k] = lift;
          } else if (name === 'fressen' && j.front) out[o] = -0.12;
          break;
        }
        case 'shin': {
          const pl = this.parentIdx[k] >= 0 ? legLift[this.parentIdx[k]] : 0;
          if (name === 'reiten') out[o] = 1.4;
          else if (name === 'sterben' || name === 'liegen') out[o] = 0.9 * ease(T / 0.6);
          else if (name === 'fallen') out[o] = s > 0 ? 0.9 : 0.3;
          else if (name === 'schwimmen') out[o] = 0.2 + Math.max(0, Math.sin(ph * 2.5 + (s > 0 ? 0 : Math.PI))) * 0.3;
          else if (walk) out[o] = pl * (run ? 1.3 : 0.85) + 0.08;
          else out[o] = 0.04;
          if (!biped && !j.front) out[o] = -out[o] * 0.8;
          break;
        }
        case 'arm': {
          const opp = (s >= 0 ? Math.PI : 0) + 0;
          if (name === 'reiten') {
            out[o] = -0.75;
            out[o + 2] = -s * 0.1;
          } else if (name === 'schwimmen') {
            // Kraulen: ganzer Kreis, ein Arm vorn, einer hinten
            const a = fract((ph + (s > 0 ? 0 : Math.PI)) / TAU);
            out[o] = -a * TAU;
            out[o + 2] = s * (0.12 + Math.max(0, Math.sin(a * TAU)) * 0.25);
          } else if (name === 'fallen') {
            out[o] = -1.6 + Math.sin(ph * 1.3 + s) * 0.4;
            out[o + 2] = s * (0.9 + Math.sin(ph + s * 2) * 0.25);
          } else if (name === 'liegen') {
            out[o] = 0.3;
            out[o + 2] = s * 0.35;
          } else if (name === 'sterben') {
            out[o] = -0.7 * ease(T / 0.5);
            out[o + 2] = s * 0.4 * ease(T / 0.5);
          } else if (walk) {
            const [ang] = stride(ph + opp, stance);
            out[o] = run ? ang * 0.95 - 0.35 : ang * 0.5;
            out[o + 2] = s * (run ? 0.1 : 0.05);
          } else {
            out[o] = Math.sin(T * 0.8 + s) * 0.03;
            out[o + 2] = s * (0.04 + Math.sin(T * 0.8) * 0.01);
          }
          break;
        }
        case 'hand':
          if (name === 'reiten') out[o] = -0.6;
          else if (name === 'rennen') out[o] = -1.1;
          else if (name === 'gehen') out[o] = -0.25;
          else if (name === 'fallen') out[o] = -0.4;
          else out[o] = -0.12;
          break;
        case 'foot':
          break; // wird unten gegen die Beindrehung ausgeglichen
        case 'head':
        case 'neck': {
          const w = j.role === 'neck' ? 0.6 : 1;
          if (name === 'fressen') out[o] = (0.85 + Math.sin(ph) * 0.06) * w;
          else if (walk) {
            out[o] = Math.sin(ph * 2 + 0.6) * (this.quad ? 0.05 : 0.025) * w;
            // Vögel schieben den Kopf bei jedem Schritt vor und zurück
            if (this.bird && j.role === 'head') out[o + 5] = (fract(ph / Math.PI) < 0.5 ? ease(fract(ph / Math.PI) * 2) : 1 - ease(fract(ph / Math.PI) * 2 - 1)) * 0.08 - 0.04;
            if (run) out[o] += this.quad ? -0.08 : 0.05;
          } else if (name === 'schwimmen') out[o] = biped && !this.bird ? -1.0 : -0.25;
          else if (name === 'fliegen') out[o] = -0.06 + (down - 0.5) * 0.06;
          else if (name === 'liegen') out[o] = 0.3 + Math.sin(T * 1.4) * 0.02;
          else if (name === 'sterben') out[o] = 0.55 * ease((T - 0.2) / 0.6) * w;
          else if (name === 'fallen') out[o] = -0.2;
          else out[o] = Math.sin(T * 0.6 + this.seed) * 0.04;
          break;
        }
        case 'jaw':
          if (name === 'fressen') out[o] = Math.max(0, Math.sin(ph * 3)) * 0.25;
          else if (name === 'sterben' || name === 'liegen') out[o] = 0.2 * ease(T / 0.8);
          break;
        case 'tail': {
          const chain = 1 + j.i * 0.6;
          if (name === 'sterben' || name === 'liegen') {
            out[o] = -0.15 * ease(T / 0.6);
            out[o + 1] = Math.sin(T * 0.7 + j.i) * 0.03;
          } else if (name === 'fliegen') {
            out[o] = Math.sin(ph - j.i * 0.9) * 0.07 * flap;
            out[o + 1] = Math.sin(T * 0.8 - j.i) * 0.08;
          } else if (walk) {
            out[o + 1] = Math.sin(ph - j.i * 0.9) * (run ? 0.14 : 0.18) * chain * 0.7;
            out[o] = (biped ? 0.03 : run ? 0.14 : 0.05) + Math.sin(ph * 2 - j.i) * 0.03;
          } else if (name === 'schwimmen') out[o + 1] = Math.sin(ph * 1.5 - j.i * 1.1) * 0.35;
          else {
            out[o + 1] = Math.sin(T * 0.9 - j.i * 0.9 + this.seed) * 0.12 * chain * 0.7;
            out[o] = -0.04 + Math.sin(T * 0.5 - j.i) * 0.025;
          }
          break;
        }
        case 'seg': {
          // Schlangenleib: Welle läuft vom Kopf zum Schwanz und wird nach hinten grösser
          const amp = 0.12 + j.i * 0.04;
          if (name === 'fliegen') {
            out[o] = Math.sin(ph * 0.8 - j.i * 0.85) * 0.14 * flap;
            out[o + 1] = Math.sin(T * 1.1 - j.i * 0.7) * 0.1;
          } else if (name === 'sterben' || name === 'liegen') out[o + 1] = (j.i % 2 ? 0.25 : -0.2) * ease(T / 0.8);
          else if (walk) out[o + 1] = Math.sin(ph - j.i * 0.95) * amp * (run ? 2.2 : 2.6);
          else out[o + 1] = Math.sin(T * 0.8 - j.i * 0.9 + this.seed) * amp * 0.9;
          break;
        }
        case 'stalk':
          out[o] = Math.sin(T * 1.3 + s) * 0.18;
          out[o + 2] = s * (0.1 + Math.sin(T * 0.9) * 0.08);
          if (name === 'sterben' || name === 'liegen') out[o] = 0.9 * ease(T / 0.6);
          break;
        case 'ear':
          out[o] = walk ? Math.sin(ph * 2) * 0.08 : 0;
          out[o + 2] = s * (run ? -0.35 : 0);
          break;
        case 'wing':
          if (name === 'fliegen') {
            const glideAng = 0.12 + Math.sin(T * 3.1 + s) * 0.03;
            out[o + 2] = s * ((0.85 - down * 1.45) * flap + glideAng * (1 - flap));
            // Beim Abschlag nach vorn gezogen, beim Aufschlag leicht nach hinten gekippt
            out[o + 1] = s * (down - 0.5) * 0.18 * flap;
            out[o] = (0.5 - down) * 0.12 * flap;
          } else if (name === 'sterben' || name === 'liegen') {
            const kk = ease(T / 0.7);
            out[o + 2] = s * -0.5 * kk;
            if (fold) out[o + 1] = s * 0.6 * kk;
          } else if (fold) {
            out[o + 1] = s * 1.3;
            out[o + 2] = s * (-0.2 + Math.sin(T * 0.8) * 0.02);
          } else if (run) out[o + 2] = s * (0.35 + Math.abs(Math.sin(ph * 2)) * 0.35);
          else if (walk) out[o + 2] = s * Math.max(0, Math.sin(ph * 2)) * 0.08;
          else out[o + 2] = s * Math.sin(T * 0.8) * 0.02;
          break;
        case 'wingtip':
          if (name === 'fliegen') {
            // Die Spitze folgt dem Flügel verspätet: beim Aufschlag knickt sie ab, beim Abschlag streckt sie sich
            const lag = fract((ph - 0.9) / TAU);
            const d2 = lag < 0.42 ? ease(lag / 0.42) : 1 - ease((lag - 0.42) / 0.58);
            out[o + 2] = s * ((0.35 - d2 * 0.7) * flap + Math.sin(T * 4.3 + s) * 0.02 * (1 - flap));
          } else if (name === 'sterben' || name === 'liegen') out[o + 2] = s * -0.4 * ease(T / 0.7);
          else if (fold) {
            out[o + 1] = s * 2.9;
            out[o + 2] = s * 0.12;
          }
          break;
      }
    }
    // Füsse bleiben flach am Boden: sie heben die Drehung von Bein und Knie wieder auf
    for (let k = 0; k < this.joints.length; k++) {
      if (this.joints[k].role !== 'foot') continue;
      let sum = 0;
      for (let p = this.parentIdx[k]; p >= 0 && (this.joints[p].role === 'leg' || this.joints[p].role === 'shin'); p = this.parentIdx[p]) sum += out[p * N];
      out[k * N] = -sum * (name === 'gehen' || name === 'rennen' || name === 'stehen' ? 0.85 : 0.3);
    }
  }

  /** Einmal-Bewegungen, als Zusatz auf die laufende Haltung (t läuft von 0 bis 1) */
  private oncePose(name: string, t: number, out: Float32Array): void {
    const H = this.hip;
    const e = Math.sin(Math.PI * t);
    for (let k = 0; k < this.joints.length; k++) {
      const j = this.joints[k];
      const o = k * N;
      const s = j.side || 1;
      switch (name) {
        case 'angriff': {
          // Ausholen (zurück, Kopf hoch), Vorstoss mit offenem Maul, Zuschnappen, zurückfedern
          const f = t < 0.35 ? -ease(t / 0.35) : t < 0.5 ? -1 + 2.2 * easeOut((t - 0.35) / 0.15) : 1.2 * (1 - ease((t - 0.5) / 0.5));
          const jaw = t < 0.48 ? ease((t - 0.12) / 0.36) * 0.95 : Math.max(0, 0.95 - ((t - 0.48) / 0.06) * 0.95) + bump(t, 0.6, 0.8) * 0.15;
          if (j.role === 'body') {
            out[o + 5] = f * H * 0.1;
            out[o] = f * 0.07;
            out[o + 4] = -Math.abs(f) * H * 0.02;
          }
          if (j.role === 'head') out[o] = f * 0.32;
          if (j.role === 'neck') out[o] = f * 0.22;
          if (j.role === 'jaw') out[o] = jaw;
          if (j.role === 'leg' && j.front) out[o] = -f * 0.18;
          if (j.role === 'leg' && !j.front) out[o] = f * 0.1;
          if (j.role === 'arm') out[o] = -0.8 * bump(t, 0.25, 0.75);
          if (j.role === 'tail') out[o + 1] = Math.sin(t * TAU * 1.5 - j.i) * 0.25 * e;
          if (j.role === 'wing') out[o + 2] = s * 0.9 * bump(t, 0, 0.8);
          if (j.role === 'seg') {
            out[o + 1] = Math.sin(t * TAU - j.i * 0.9) * 0.35 * e;
            out[o] = f * 0.05;
          }
          if (j.role === 'ear') out[o + 2] = s * -0.5 * e;
          break;
        }
        case 'bruellen':
        case 'feuer': {
          const roar = name === 'bruellen';
          // Erst Luft holen (Brust weitet sich), dann mit offenem Maul brüllen und den Kopf schütteln
          const inh = bump(t, 0, 0.3);
          const env = ease((t - 0.15) / 0.15) * (1 - ease((t - 0.82) / 0.18));
          const shake = Math.sin(t * (roar ? 70 : 90)) * env;
          if (j.role === 'body') {
            out[o + 6] = inh * 0.05 - env * 0.01;
            out[o] = roar ? -0.12 * env - inh * 0.04 : 0.04 * env;
            out[o + 5] = roar ? -0.04 * H * env : -0.05 * H * env + shake * 0.004 * H;
            out[o + 4] = roar && this.quad ? H * 0.05 * env : 0;
          }
          if (j.role === 'head' || j.role === 'neck') {
            out[o] = roar ? -0.5 * env + inh * 0.2 + shake * 0.03 : 0.12 * env - inh * 0.25;
            out[o + 1] = roar ? Math.sin(t * 18) * 0.1 * env : Math.sin(t * 7) * 0.12 * env;
          }
          if (j.role === 'jaw') out[o] = (roar ? 0.95 : 0.75) * env + shake * 0.05;
          if (j.role === 'leg' && j.front && this.quad && roar) out[o] = -0.25 * env;
          if (j.role === 'tail') out[o] = 0.25 * env;
          if (j.role === 'wing') out[o + 2] = s * 0.9 * env;
          if (j.role === 'wingtip') out[o + 2] = s * 0.2 * env;
          if (j.role === 'seg') out[o] = -0.06 * env;
          if (j.role === 'arm') out[o] = -0.5 * env;
          if (j.role === 'ear') out[o + 2] = s * -0.6 * env;
          break;
        }
        case 'schlag': {
          // Seitlicher Hieb mit dem rechten Arm: ausholen, durchziehen, nachschwingen
          const wind = t < 0.3 ? ease(t / 0.3) : 1 - easeOut((t - 0.3) / 0.15);
          const thr = t < 0.3 ? 0 : t < 0.45 ? easeOut((t - 0.3) / 0.15) : 1 - ease((t - 0.45) / 0.55);
          if (j.role === 'arm' && s < 0) {
            out[o] = -1.9 * wind - 1.1 * thr;
            out[o + 2] = -0.9 * wind + 0.6 * thr;
            out[o + 1] = 0.5 * thr;
          }
          if (j.role === 'arm' && s > 0) out[o] = -0.45 * wind + 0.25 * thr;
          if (j.role === 'hand' && s < 0) out[o] = -0.9 * wind - 0.2 * thr;
          if (j.role === 'body') {
            out[o + 1] = -0.4 * wind + 0.45 * thr;
            out[o] = 0.08 * thr;
          }
          if (j.role === 'head') out[o + 1] = 0.25 * wind - 0.2 * thr;
          if (j.role === 'leg') out[o] = (s > 0 ? -0.18 : 0.12) * (wind + thr) * 0.7;
          break;
        }
        case 'abbauen': {
          // Hieb von oben: weit über den Kopf ausholen, schnell herunter, Rückstoss beim Auftreffen
          const up = t < 0.38 ? ease(t / 0.38) : 1 - easeOut((t - 0.38) / 0.12);
          const hit = t < 0.5 ? 0 : 1 - ease((t - 0.5) / 0.5);
          const jolt = bump(t, 0.5, 0.62) * Math.sin(t * 120) * 0.08;
          if (j.role === 'arm' && s < 0) out[o] = -2.85 * up - 0.75 * hit + jolt;
          if (j.role === 'arm' && s > 0) out[o] = -2.2 * up - 0.6 * hit + jolt;
          if (j.role === 'arm') out[o + 2] = -s * 0.25 * up;
          if (j.role === 'hand') out[o] = -0.5 * up;
          if (j.role === 'body') {
            out[o] = -0.14 * up + 0.3 * hit;
            out[o + 4] = -H * 0.03 * hit;
          }
          if (j.role === 'head') out[o] = -0.15 * up + 0.12 * hit;
          if (j.role === 'leg') out[o] = (s > 0 ? -0.22 : 0.18) * Math.max(up, hit);
          break;
        }
        case 'sprung':
          if (j.role === 'leg') out[o] = (s > 0 ? -0.75 : 0.45) * e;
          if (j.role === 'shin') out[o] = (s > 0 ? 1.0 : 0.3) * e;
          if (j.role === 'arm') {
            out[o] = -1.3 * e;
            out[o + 2] = s * 0.25 * e;
          }
          if (j.role === 'body') out[o] = 0.1 * e;
          if (j.role === 'head') out[o] = -0.12 * e;
          break;
        case 'landen': {
          // Abfedern: kurz in die Knie, Arme fangen nach vorn ab
          const sq = t < 0.25 ? easeOut(t / 0.25) : 1 - ease((t - 0.25) / 0.75);
          if (j.role === 'body') {
            out[o + 4] = -H * 0.2 * sq;
            out[o] = 0.3 * sq;
          }
          if (j.role === 'leg') out[o] = -0.4 * sq;
          if (j.role === 'shin') out[o] = 0.8 * sq;
          if (j.role === 'arm') {
            out[o] = -0.6 * sq;
            out[o + 2] = s * 0.3 * sq;
          }
          if (j.role === 'head') out[o] = -0.15 * sq;
          break;
        }
        case 'treffer': {
          // Getroffen: kurz zurückzucken
          const hit = t < 0.15 ? easeOut(t / 0.15) : 1 - ease((t - 0.15) / 0.85);
          if (j.role === 'body') {
            out[o] = -0.1 * hit;
            out[o + 5] = -H * 0.06 * hit;
            out[o + 2] = (this.seed % 2 > 1 ? 1 : -1) * 0.06 * hit;
          }
          if (j.role === 'head' || j.role === 'neck') out[o] = -0.3 * hit;
          if (j.role === 'jaw') out[o] = 0.3 * hit;
          if (j.role === 'tail') out[o] = 0.2 * hit;
          if (j.role === 'ear') out[o + 2] = s * -0.6 * hit;
          if (j.role === 'wing') out[o + 2] = s * 0.5 * hit;
          if (j.role === 'seg') out[o + 1] = Math.sin(j.i * 1.3) * 0.25 * hit;
          break;
        }
      }
    }
  }

  /** Schichten aus der echten Bewegung: Kurvenlage, Blick, Schwanz, Atem, kleine Gewohnheiten im Stehen */
  private layers(dt: number, cur: string): void {
    const out = this.a;
    const H = this.hip;
    const moving = cur === 'gehen' || cur === 'rennen' || cur === 'fliegen';
    const still = cur === 'sterben' || cur === 'liegen';
    // Blick: im Gehen in die Kurve hinein, im Stehen ab und zu umherschauen
    this.tickIdle(dt, cur);
    const id = this.idle;
    const idK = id ? ease(id.t / 0.35) * ease((id.len - id.t) / 0.45) : 0;
    let lookWant = moving ? clamp(this.yawRate * 0.18, -0.4, 0.4) : wob(this.T * 0.25, this.seed) * 0.12;
    let upWant = 0;
    if (id?.kind === 'schauen') lookWant += id.dir * 0.75 * idK;
    if (id?.kind === 'schnuppern') upWant = 0.4 * idK;
    if (still) lookWant = upWant = 0;
    this.look += (lookWant - this.look) * Math.min(1, dt * 5);
    this.lookUp += (upWant - this.lookUp) * Math.min(1, dt * 4);
    const speedN = clamp(this.hSpeed / (H * 3), 0, 1.5);
    // In Kurven neigen sich Zweibeiner und Flieger hinein, Vierbeiner nur ein wenig
    const lean = still ? 0 : clamp(-this.yawRate * speedN * (this.spec.biped || cur === 'fliegen' ? 0.16 : 0.06), -0.35, 0.35);
    const pitchAcc = still ? 0 : clamp(-this.accel / (H * 25), -0.08, 0.08);
    const climb = cur === 'fliegen' ? clamp(-this.vy * 0.05, -0.35, 0.35) : 0;
    const breathRate = 1.5 + this.exert * 4.5;
    const breath = Math.sin(this.T * breathRate) * (0.012 + this.exert * 0.035);

    for (let k = 0; k < this.joints.length; k++) {
      const j = this.joints[k];
      const o = k * N;
      const s = j.side || 1;
      switch (j.role) {
        case 'body': {
          out[o + 2] += lean;
          out[o] += pitchAcc + climb;
          if (!still) out[o + 6] += breath;
          if (id?.kind === 'schuetteln') {
            out[o + 2] += Math.sin(id.t * 34) * 0.1 * idK;
            out[o + 1] += Math.sin(id.t * 34 + 1) * 0.04 * idK;
          }
          if (id?.kind === 'strecken') {
            out[o] -= 0.1 * idK;
            out[o + 6] += 0.03 * idK;
          }
          break;
        }
        case 'head':
        case 'neck': {
          const w = j.role === 'neck' ? 0.55 : this.joints.some((x) => x.role === 'neck') ? 0.45 : 1;
          out[o + 1] += this.look * w;
          out[o] += this.lookUp * w;
          // Kopf hält die Waagrechte: gleicht Neigung des Rumpfs teilweise aus
          const bi = this.parentIdx[k];
          if (bi >= 0 && this.joints[bi].role === 'body' && cur !== 'schwimmen') out[o] -= (pitchAcc + climb) * 0.7;
          if (id?.kind === 'schnuppern') out[o] += Math.max(0, Math.sin(id.t * 9)) * 0.05 * idK;
          if (id?.kind === 'schuetteln') out[o + 1] += Math.sin(id.t * 34 + 2) * 0.25 * idK;
          if (cur !== 'stehen' || !id) out[o] += breath * 0.5;
          break;
        }
        case 'jaw':
          // Nach dem Rennen hecheln
          if (!still && this.exert > 0.25) out[o] += (this.exert - 0.25) * 0.4 * (0.5 + 0.5 * Math.sin(this.T * breathRate));
          break;
        case 'tail':
          out[o + 1] += this.tailLag * (1 + j.i * 0.8);
          if (id?.kind === 'schuetteln') out[o + 1] += Math.sin(id.t * 34 + 3) * 0.3 * idK;
          break;
        case 'seg':
          out[o + 1] += this.tailLag * (0.5 + j.i * 0.5);
          break;
        case 'arm':
          if (id?.kind === 'strecken') {
            out[o] -= 2.7 * idK;
            out[o + 2] += s * 0.3 * idK;
          }
          break;
        case 'ear': {
          const tw = id?.kind === 'ohr' && Math.sign(id.dir) === Math.sign(s) ? Math.max(0, Math.sin(id.t * 30)) * idK : 0;
          out[o + 2] += s * 0.45 * tw;
          out[o] += this.look * 0.2;
          break;
        }
        case 'wing':
          if (cur === 'fliegen') out[o + 2] += -lean * 0.6;
          break;
      }
    }
  }

  /** Kleine Gewohnheiten im Stehen: umschauen, schnuppern, schütteln, strecken, Ohr zucken */
  private tickIdle(dt: number, cur: string): void {
    if (cur !== 'stehen' || this.shot) {
      if (this.idle) this.idle.t = Math.max(this.idle.t, this.idle.len - 0.45);
    }
    if (this.idle) {
      this.idle.t += dt;
      if (this.idle.t >= this.idle.len) this.idle = null;
      return;
    }
    if (cur !== 'stehen') return;
    this.idleIn -= dt;
    if (this.idleIn > 0) return;
    this.idleIn = 2.5 + fract(Math.sin(this.T * 12.9898 + this.seed) * 43758.5) * 6;
    const r = fract(Math.sin(this.T * 78.233 + this.seed * 3) * 12345.678);
    const hasEar = this.joints.some((j) => j.role === 'ear');
    const human = this.names.has('schlag');
    let kind: Idle['kind'] = 'schauen';
    if (human) kind = r < 0.8 ? 'schauen' : 'strecken';
    else if (this.quad && r > 0.55 && r < 0.8) kind = 'schnuppern';
    else if (this.quad && r >= 0.8 && r < 0.9 && !this.heavy) kind = 'schuetteln';
    else if (hasEar && r >= 0.9) kind = 'ohr';
    const len = kind === 'schuetteln' ? 0.9 : kind === 'ohr' ? 0.6 : kind === 'strecken' ? 2.2 : 1.6 + r * 1.6;
    this.idle = { kind, t: 0, len, dir: r < 0.5 ? -1 : 1 };
  }
}
