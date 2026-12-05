// Transformationskette eines Knochens: Die Lage eines Knochens im Modell ist das Produkt der Drehungen
// aller Knochen von der Wurzel bis zu ihm. Reine Rechnung, ohne DOM und ohne Szene (Tests).
import * as THREE from 'three';

const DEG = 180 / Math.PI;

/** Weg von der Wurzel bis zum Knochen (beide eingeschlossen). `parents[i]` ist der Elternknochen von i, -1 für die Wurzel. */
export function chainOf(parents: readonly number[], index: number): number[] {
  const out: number[] = [];
  // Ein fehlerhafter Ring in den Daten darf nicht endlos laufen
  for (let i = index, guard = 0; i >= 0 && i < parents.length && guard <= parents.length; i = parents[i], guard++) out.push(i);
  return out.reverse();
}

export interface ChainLink { rest: THREE.Quaternion; now: THREE.Quaternion }
export interface ChainRotation {
  /** Je Glied: Winkel zwischen eigener Ruhedrehung und eigener Drehung jetzt, in Grad */
  own: number[];
  /** Winkel zwischen Bindepose und jetziger Lage des letzten Glieds im Modell, in Grad */
  total: number;
  /** Derselbe Winkel, wenn nur die Vorfahren bewegt wären und das letzte Glied in Ruhe bliebe */
  inherited: number;
}

/** Vergleicht die Kette in Ruhe und jetzt. Reihenfolge der Glieder: Wurzel zuerst. */
export function chainRotation(links: readonly ChainLink[]): ChainRotation {
  const rest = new THREE.Quaternion(), now = new THREE.Quaternion(), parentsNow = new THREE.Quaternion();
  const own: number[] = [];
  links.forEach((l, i) => {
    own.push(l.rest.angleTo(l.now) * DEG);
    rest.multiply(l.rest);
    if (i < links.length - 1) parentsNow.multiply(l.now);
    now.multiply(l.now);
  });
  const last = links[links.length - 1];
  const inherited = last ? rest.angleTo(parentsNow.multiply(last.rest)) * DEG : 0;
  return { own, total: rest.angleTo(now) * DEG, inherited };
}

/** Ein Satz dazu, was die eigene Drehung des letzten Glieds an der geerbten ändert (Winkel in Grad) */
export function chainVerdict(total: number, inherited: number, own: number): string {
  const EPS = 0.05;
  if (own < EPS) return 'Er dreht sich in diesem Bild selbst nicht.';
  if (total < inherited - EPS) return total < EPS
    ? 'Seine eigene Drehung hebt die geerbte ganz auf.'
    : 'Seine eigene Drehung gleicht einen Teil der geerbten aus.';
  if (total > inherited + EPS) return 'Seine eigene Drehung kommt zur geerbten dazu.';
  return 'Seine eigene Drehung ändert den Winkel zur Bindepose nicht, nur die Richtung.';
}
