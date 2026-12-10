// Begehbarer Raum der Ausstellung: Korridor, Türöffnungen und Räume als einfache Quader.
// Reine Geometrie ohne DOM, damit Kamerawege testbar sind. Die Masse müssen zu world/hall.ts passen.
import * as THREE from 'three';

export const SPACE = {
  corridorHalf: 5,
  /** Dicke der Korridorwand, in der die Türöffnung sitzt */
  wall: 0.6,
  bayDepth: 11,
  bayHalf: 6,
  ceilHall: 9.4,
  ceilBay: 7.6,
  portalH: 5.4,
  hallStartZ: 14,
  hallEndZ: -82,
  /** Abstand, den die Kamera zu Wänden, Decke und Boden hält */
  margin: 0.4
} as const;

export interface BayPose { side: 1 | -1; z: number }

/** Welt → Raumkoordinaten (Öffnung bei z = 0, Raum bei z < 0, Korridor bei z > 0) */
export function toLocal(b: BayPose, w: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(b.side * (w.z - b.z), w.y, SPACE.corridorHalf - b.side * w.x);
}
export function toWorld(b: BayPose, l: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(b.side * (SPACE.corridorHalf - l.z), l.y, b.z + b.side * l.x);
}

/** Liegt der Punkt (Raumkoordinaten) im Raum oder in dessen Türöffnung? */
export function insideBayLocal(l: THREE.Vector3, m: number = SPACE.margin): boolean {
  if (l.y < m) return false;
  if (Math.abs(l.x) > SPACE.bayHalf - m) return false;
  // Band um den Sturz: hier gilt die Höhe der Türöffnung
  if (l.z > -SPACE.wall - m && l.z <= m) return l.y <= SPACE.portalH - m;
  return l.z <= -SPACE.wall - m && l.z >= -SPACE.bayDepth + m && l.y <= SPACE.ceilBay - m;
}

export function insideCorridor(w: THREE.Vector3, m: number = SPACE.margin): boolean {
  return Math.abs(w.x) <= SPACE.corridorHalf - m && w.y >= m && w.y <= SPACE.ceilHall - m && w.z >= SPACE.hallEndZ + m;
}

/** Vor dem Eingang gibt es keine Wände, die eine Kamera durchdringen könnte */
const outside = (w: THREE.Vector3) => w.z > SPACE.hallStartZ + 1 && w.y >= SPACE.margin;

const tmp = new THREE.Vector3();
/** Liegt der Punkt in begehbarem Raum (Korridor, Vorplatz oder einer der Räume)? */
export function insideWorld(w: THREE.Vector3, bays: readonly BayPose[], m: number = SPACE.margin): boolean {
  if (insideCorridor(w, m) || outside(w)) return true;
  for (const b of bays) if (insideBayLocal(toLocal(b, w, tmp), m)) return true;
  return false;
}

/**
 * Hält die freie Kamera im Raum: liegt sie ausserhalb, rückt sie auf der Linie zum Blickziel heran,
 * bis sie wieder im Raum oder im Korridor davor ist. Die Blickrichtung bleibt dabei gleich.
 * @returns true, wenn die Position korrigiert wurde
 */
export function confineToBay(b: BayPose, target: THREE.Vector3, pos: THREE.Vector3): boolean {
  // Im Korridor nur unterhalb des Sturzes, sonst verdeckt die Wand über der Öffnung den Blick in den Raum
  const ok = (p: THREE.Vector3) => insideBayLocal(toLocal(b, p, tmp)) || (insideCorridor(p) && p.y <= SPACE.portalH - SPACE.margin);
  if (ok(pos)) return false;
  const off = new THREE.Vector3().subVectors(pos, target);
  const p = new THREE.Vector3();
  let lo = 0, hi = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (ok(p.copy(target).addScaledVector(off, mid))) lo = mid; else hi = mid;
  }
  pos.copy(target).addScaledVector(off, lo);
  return true;
}

/** Punkte in und vor der Türöffnung, über die jede Fahrt in den Raum oder hinaus führt */
function doorPoints(b: BayPose, near: THREE.Vector3): { inner: THREE.Vector3; outer: THREE.Vector3; inRoom: boolean } {
  const l = toLocal(b, near);
  const x = THREE.MathUtils.clamp(l.x * 0.5, -3.5, 3.5);
  return {
    inner: toWorld(b, new THREE.Vector3(x, 2.3, -1.9)),
    outer: toWorld(b, new THREE.Vector3(x * 0.6, 2.2, 2.4)),
    inRoom: l.z < -SPACE.wall - SPACE.margin
  };
}

/**
 * Wegpunkte einer Kamerafahrt, die nur durch Türöffnungen und den Korridor führt.
 * Gerade Stücke zwischen den Punkten liegen jeweils in einem konvexen Bereich und schneiden keine Wand.
 */
export function flightWaypoints(from: THREE.Vector3, to: THREE.Vector3, fromBay: BayPose | null, toBay: BayPose | null): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [from.clone()];
  const push = (p: THREE.Vector3) => { if (pts[pts.length - 1].distanceTo(p) > 0.6) pts.push(p); };
  // Vom Vorplatz zuerst mittig durch den Eingang
  if (from.z > SPACE.hallStartZ + 1) push(new THREE.Vector3(0, 2.2, SPACE.hallStartZ + 1.5));
  const sameBay = fromBay && toBay && fromBay.side === toBay.side && fromBay.z === toBay.z;
  if (sameBay) {
    // Innerhalb desselben Raums: direkt, ausser ein Ende liegt im Korridor
    const a = doorPoints(fromBay, from), b = doorPoints(toBay, to);
    if (a.inRoom !== b.inRoom) { push(a.inRoom ? a.inner : a.outer); push(b.inRoom ? b.inner : b.outer); }
  } else {
    if (fromBay) {
      const d = doorPoints(fromBay, from);
      if (d.inRoom) push(d.inner);
      push(d.outer);
    }
    if (toBay) {
      const d = doorPoints(toBay, to);
      push(d.outer);
      if (d.inRoom) push(d.inner);
    }
  }
  if (pts[pts.length - 1].distanceTo(to) > 0.6) pts.push(to.clone()); else pts[pts.length - 1].copy(to);
  return pts;
}

/** Glatte Kurve durch die Wegpunkte; zentripetal, damit sie in den Ecken nicht ausschwingt */
export function flightCurve(points: THREE.Vector3[]): THREE.Curve<THREE.Vector3> {
  if (points.length < 2) return new THREE.LineCurve3(points[0], points[0]);
  if (points.length === 2) return new THREE.LineCurve3(points[0], points[1]);
  return new THREE.CatmullRomCurve3(points, false, 'centripetal');
}

/**
 * Senkrechter Bildwinkel für ein Seitenverhältnis. Three.js hält den senkrechten Winkel fest; in schmalen und hohen
 * Fenstern wird das Bild dadurch waagrecht so eng, dass Exponat und Wandziffer angeschnitten sind. Unter einem
 * Seitenverhältnis von 1,3 bleibt darum der waagrechte Winkel erhalten und der senkrechte wächst, höchstens bis 80°.
 */
export function fovForAspect(baseFov: number, aspect: number): number {
  const WIDE = 1.3, MAX = 80;
  if (!(aspect > 0) || aspect >= WIDE) return baseFov;
  const half = Math.tan((baseFov * Math.PI) / 360) * WIDE;
  return Math.min(MAX, (Math.atan(half / aspect) * 360) / Math.PI);
}
