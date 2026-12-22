import * as THREE from 'three';
import type { Materials } from '../world/materials';
import { model, place } from '../world/models';
import { contactShadow } from './kit';

/** Zahnräder: Zähne und Teilkreisradius (Modul 12 mm, siehe modelle/uhr.sculta) */
const wheel = (teeth: number) => ({ teeth, r: teeth * 0.012 / 2 });
const GREAT = wheel(96), MIDDLE = wheel(72), PINION = wheel(16);
const TAU = Math.PI * 2;

/** Drehwinkel von Rad B, sodass seine Zähne in die Lücken von Rad A greifen; `line` ist die Richtung von A nach B */
function mesh(a: number, zA: number, zB: number, line: number): number {
  const phase = ((line - a) * zA) / TAU;
  return line + Math.PI - ((0.5 - phase) * TAU) / zB;
}

/** Standuhr mit offenem Räderwerk, 2,9 m hoch. @returns null ohne die Modelle */
export function createClock(mats: Materials): { root: THREE.Group; update(t: number): void } | null {
  const root = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xc8452f, roughness: 0.4 });
  if (!place(root, 'uhr/gestell', mats, {}, 0, 0, 0)) return null;
  root.add(contactShadow(2.3, 1.3, 0.6));
  place(root, 'uhr/gewicht', mats, {}, 0, 0, 0);
  place(root, 'uhr/ziffer', mats, {}, 0, 2.12, 0.05);
  const hand = (n: string, z: number) => place(root, `uhr/zeiger_${n}`, mats, { accent: red }, 0, 2.12, z)!;
  const hour = hand('stunde', 0.085), minute = hand('minute', 0.105), second = hand('sekunde', 0.125);
  const pendulum = place(root, 'uhr/pendel', mats, {}, 0, 1.62, 0)!;

  // Drei Wellen hinter dem Gestell. Auf den oberen zwei sitzt je ein Trieb in der Ebene des Rads, das ihn dreht.
  const up1 = 1.005, up2 = 2.76; // Richtung zur nächsten Welle (Bogenmass)
  const d1 = GREAT.r + PINION.r, d2 = MIDDLE.r + PINION.r;
  const axes = [new THREE.Vector3(-0.06, 1.0, -0.17), new THREE.Vector3(), new THREE.Vector3()];
  axes[1].set(axes[0].x + Math.cos(up1) * d1, axes[0].y + Math.sin(up1) * d1, -0.225);
  axes[2].set(axes[1].x + Math.cos(up2) * d2, axes[1].y + Math.sin(up2) * d2, -0.28);
  const wheels = ['gross', 'mittel', 'klein'].map((n, i) => place(root, `uhr/rad_${n}`, mats, {}, axes[i].x, axes[i].y, axes[i].z)!);
  const pinions = [1, 2].map((i) => { const p = model('uhr/trieb', mats)!; p.position.copy(axes[i]).setZ(axes[i - 1].z); root.add(p); return p; });

  return {
    root,
    update(t) {
      const now = new Date();
      const s = now.getSeconds(), m = now.getMinutes() + s / 60, h = (now.getHours() % 12) + m / 60;
      hour.rotation.z = -(h / 12) * TAU;
      minute.rotation.z = -(m / 60) * TAU;
      second.rotation.z = -(s / 60) * TAU;
      // Schwingt einmal in zwei Sekunden hin und her
      pendulum.rotation.z = 0.075 * Math.sin(t * Math.PI);
      const a = -t * 0.012, b = mesh(a, GREAT.teeth, PINION.teeth, up1), c = mesh(b, MIDDLE.teeth, PINION.teeth, up2);
      wheels[0].rotation.z = a;
      wheels[1].rotation.z = pinions[0].rotation.z = b;
      wheels[2].rotation.z = pinions[1].rotation.z = c;
    }
  };
}
