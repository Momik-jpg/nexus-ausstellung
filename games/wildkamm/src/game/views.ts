// Darstellung von Tieren und Spielfigur im Blockstil. Die Spiellogik kennt nur CreatureModel; hier entsteht es
// aus den Block-Gestalten in voxel.ts.
import * as THREE from 'three';
import { SPECIES, BODY_SCALE, type SpeciesId } from '../logic/creatures.ts';
import { buildVoxel, type AnimLike } from './voxel.ts';
import { roundify } from './roundfigure.ts';
import type { CreatureModel } from './models.ts';

/**
 * Eigene Tiere sind auf Grösse 1 gebaut und werden mit ihrer Grösse skaliert; Dinos und Sagenwesen in gebauter
 * Grösse. Beide sind mit BODY_SCALE verkleinert (in SPECIES[].size schon enthalten).
 */
const UNIT: SpeciesId[] = ['moosbock', 'stelzhuhn', 'grathund', 'panzerschnecke', 'glutmaehne'];

export function modelScale(id: SpeciesId): number {
  return UNIT.includes(id) ? SPECIES[id].size : BODY_SCALE;
}

/** Die Spielfigur ist gebaut 2,1 m gross (ohne Feder); verkleinert auf 1,8 m */
export const PLAYER_SCALE = 0.85;
/** Hüfte der verkleinerten Figur über dem Boden (Sitzpunkt beim Reiten) */
export const PLAYER_HIP = 0.875 * PLAYER_SCALE;

/** Tier aus Blöcken mit Animation, Sattel und Sitzpunkt */
export function voxelCreature(id: SpeciesId): CreatureModel {
  const v = buildVoxel(id);
  v.root.scale.setScalar(modelScale(id));
  // Zufälliger Startpunkt, damit Herden nicht im Gleichschritt atmen
  v.anim.update(Math.random() * 2);
  return { root: v.root, body: v.body, legs: [], eyes: v.eyes, mane: v.mane, saddle: v.saddle, seat: v.seat, mouth: v.mouth, anim: v.anim, seatObj: v.seatObj };
}

/** Sichtbare Spielfigur für die Ansicht von hinten */
export class Avatar {
  readonly root = new THREE.Group();
  readonly anim: AnimLike;
  readonly hand: THREE.Object3D;
  constructor() {
    const v = buildVoxel('spieler');
    // Runde Formen statt Würfel, gleiche Gelenke und Animationen
    roundify(v.parts, v.pivots);
    v.root.scale.setScalar(PLAYER_SCALE);
    this.root.add(v.root);
    this.anim = v.anim;
    // Hand am rechten Arm: dort hängt das Werkzeug
    this.hand = new THREE.Object3D();
    // Hand am rechten Unterarm (Drehpunkt am Ellbogen): dort hängt das Werkzeug
    const fore = v.parts.get('handR');
    this.hand.position.set(0, fore ? -0.31 : -0.62, 0.04);
    (fore ?? v.parts.get('armR')!).add(this.hand);
  }
}
