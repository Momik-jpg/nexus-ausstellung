import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { Exhibit } from '../exhibits/types';
import type { Project } from '../data/projects';
import type { Materials } from './materials';
import { fixUV, slab } from './materials';
import { createDust, createShaftMaterial } from '../shaders/atmosphere';
import type { TierSettings } from '../core/quality';

export const CORRIDOR_HALF = 5;
export const BAY_DEPTH = 11;
const CEIL_HALL = 9.4;
const CEIL_BAY = 7.6;
const PORTAL_H = 5.4;
export const HALL_START_Z = 14;
export const HALL_END_Z = -82;

export interface Bay {
  project: Project;
  /** Wird erst bei Annäherung oder Auswahl gebaut */
  exhibit: Exhibit | null;
  group: THREE.Group;
  side: 1 | -1;
  z: number;
  hit: THREE.Mesh;
  worldFocus: THREE.Vector3;
  worldView: THREE.Vector3;
  worldLight: { pos: THREE.Vector3; target: THREE.Vector3 };
  /** Punkt im Korridor vor dem Raum, für Kamerafahrten */
  doorstep: THREE.Vector3;
}

export interface Hall {
  group: THREE.Group;
  bays: Bay[];
  sun: THREE.DirectionalLight;
  update(dt: number, t: number, focus: THREE.Vector3): void;
  applyTier(s: TierSettings): void;
  /** Hängt einen fertig gebauten Raum in seine Nische */
  attach(index: number, ex: Exhibit): void;
}

function engraving(lines: { text: string; font: string; y: number; color: string; tracking?: number }[], w: number, h: number, px: number): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = Math.round(w * px);
  c.height = Math.round(h * px);
  const g = c.getContext('2d')!;
  g.textBaseline = 'alphabetic';
  for (const l of lines) {
    g.font = l.font;
    g.fillStyle = l.color;
    if (l.tracking) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${l.tracking}px`;
    g.fillText(l.text, 0, l.y);
    (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, metalness: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}

export function buildHall(projects: Project[], mats: Materials, settings: TierSettings): Hall {
  const group = new THREE.Group();
  group.name = 'hall';
  const shafts: THREE.ShaderMaterial[] = [];

  // ---------- Boden ----------
  const floorW = 40, floorZ0 = 44, floorZ1 = HALL_END_Z - 6;
  const floorLen = floorZ0 - floorZ1;
  const floorGeo = new THREE.PlaneGeometry(floorW, floorLen);
  const fuv = floorGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * floorW / 6, fuv.getY(i) * floorLen / 6);
  const floor = new THREE.Mesh(floorGeo, mats.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, (floorZ0 + floorZ1) / 2);
  floor.receiveShadow = true;
  group.add(floor);

  let mirror: Reflector | null = null;
  const makeMirror = () => {
    const m = new Reflector(new THREE.PlaneGeometry(floorW, floorLen), {
      textureWidth: Math.round(window.innerWidth * 0.5),
      textureHeight: Math.round(window.innerHeight * 0.5),
      color: 0x8a8a8a,
      clipBias: 0.003
    });
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, -0.004, (floorZ0 + floorZ1) / 2);
    return m;
  };

  // ---------- Korridor ----------
  const add = (m: THREE.Mesh) => { group.add(m); fixUV(m); return m; };
  const cw = CORRIDOR_HALF;
  // Decke mit durchgehendem Oberlicht-Schlitz
  const ceilLen = HALL_START_Z - HALL_END_Z;
  const ceilZ = (HALL_START_Z + HALL_END_Z) / 2;
  for (const s of [-1, 1]) {
    const m = slab(cw - 0.45 + 0.6, 0.7, ceilLen, mats.concrete);
    m.position.set(s * ((cw + 0.6 + 0.45) / 2), CEIL_HALL + 0.35, ceilZ);
    add(m);
  }
  // Querbalken über dem Schlitz (rhythmisieren das Licht)
  for (let z = HALL_START_Z - 4; z > HALL_END_Z; z -= 7) {
    const b = slab(0.9, 0.5, 0.35, mats.concrete);
    b.position.set(0, CEIL_HALL + 0.25, z);
    add(b);
  }
  // Lichtband in der Schlitzkante
  for (const s of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, ceilLen - 2), mats.lightStrip);
    strip.position.set(s * 0.47, CEIL_HALL + 0.02, ceilZ);
    group.add(strip);
  }

  // Seitenwände des Korridors mit Öffnungen zu den Räumen
  const bayZ: { side: 1 | -1; z: number }[] = projects.map((_, i) => ({
    side: (i % 2 === 0 ? -1 : 1) as 1 | -1,
    z: -Math.floor(i / 2) * 14 - (i % 2 === 1 ? 7 : 0)
  }));
  for (const side of [-1, 1] as const) {
    const openings = bayZ.filter((b) => b.side === side).map((b) => [b.z - 6, b.z + 6]).sort((a, b) => b[0] - a[0]);
    let cursor = HALL_START_Z;
    const x = side * (cw + 0.3);
    const wallPiece = (z0: number, z1: number, y0: number, y1: number) => {
      if (z0 - z1 < 0.05) return;
      const m = slab(0.6, y1 - y0, z0 - z1, mats.concrete);
      m.position.set(x, (y0 + y1) / 2, (z0 + z1) / 2);
      add(m);
    };
    for (const [lo, hi] of openings) {
      wallPiece(cursor, hi, 0, CEIL_HALL);
      wallPiece(hi, lo, PORTAL_H, CEIL_HALL); // Sturz über der Öffnung
      cursor = lo;
    }
    wallPiece(cursor, HALL_END_Z, 0, CEIL_HALL);
  }
  // Stirnwand am Ende mit grosser Gravur
  const endWall = slab(cw * 2 + 1.2, CEIL_HALL, 0.8, mats.concrete);
  endWall.position.set(0, CEIL_HALL / 2, HALL_END_Z - 0.4);
  add(endWall);
  const endText = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), engraving([
    { text: 'NEXUS', font: 'italic 420px "Instrument Serif"', y: 380, color: 'rgba(20,20,20,0.78)' },
    { text: 'ELF PROJEKTE · EINE AUSSTELLUNG', font: '500 44px "JetBrains Mono"', y: 470, color: 'rgba(30,30,30,0.7)', tracking: 10 }
  ], 9, 2.2, 230));
  endText.position.set(0, 3.6, HALL_END_Z + 0.02);
  group.add(endText);

  // Eingangsfassade mit hohem Portal
  const facadeZ = HALL_START_Z + 0.4;
  for (const s of [-1, 1]) {
    const m = slab(4.6, CEIL_HALL + 0.7, 0.8, mats.concrete);
    m.position.set(s * 5.6, (CEIL_HALL + 0.7) / 2, facadeZ);
    add(m);
    const wing = slab(10, CEIL_HALL + 0.7, 0.8, mats.concrete);
    wing.position.set(s * 12.9, (CEIL_HALL + 0.7) / 2, facadeZ);
    add(wing);
  }
  const lintel = slab(7.2, 2.6, 0.8, mats.concrete);
  lintel.position.set(0, CEIL_HALL + 0.7 - 1.3, facadeZ);
  add(lintel);
  // Glasflügel im Portal (offen)
  for (const s of [-1, 1]) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.03, 6.6, 1.6), mats.glass);
    pane.position.set(s * 3.35, 3.3, facadeZ + 0.9);
    pane.rotation.y = s * 0.6;
    group.add(pane);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 6.6, 0.06), mats.blackMetal);
    frame.position.copy(pane.position).add(new THREE.Vector3(0, 0, 0.8).applyAxisAngle(new THREE.Vector3(0, 1, 0), s * 0.6));
    group.add(frame);
  }
  const facadeText = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.2), engraving([
    { text: 'NEXUS', font: '500 150px "JetBrains Mono"', y: 160, color: 'rgba(25,25,25,0.85)', tracking: 60 }
  ], 5, 1.2, 200));
  facadeText.position.set(-11, 7.2, facadeZ + 0.41);
  group.add(facadeText);

  // ---------- Räume ----------
  const bays: Bay[] = [];
  projects.forEach((p, i) => {
    const { side, z } = bayZ[i];
    const bay = new THREE.Group();
    bay.position.set(side * cw, 0, z);
    bay.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    group.add(bay);
    const local: THREE.Mesh[] = [];
    const bAdd = (m: THREE.Mesh) => { bay.add(m); local.push(m); return m; };
    const D = BAY_DEPTH;
    // Rückwand und Seitenwände
    const back = bAdd(slab(14, CEIL_BAY + 0.6, 1, mats.concrete));
    back.position.set(0, (CEIL_BAY + 0.6) / 2, -D - 0.5);
    for (const s of [-1, 1]) {
      const sw = bAdd(slab(1, CEIL_BAY + 0.6, D, mats.concrete));
      sw.position.set(s * 6.5, (CEIL_BAY + 0.6) / 2, -D / 2);
    }
    // Decke mit Oberlicht quer zum Raum
    const slitZ = -4.8, slitW = 1.1, slitL = 8.6;
    const frontDepth = -(slitZ + slitW / 2);
    const front = bAdd(slab(14, 0.6, frontDepth, mats.concrete));
    front.position.set(0, CEIL_BAY + 0.3, -frontDepth / 2);
    const rear = bAdd(slab(14, 0.6, D + 1 + slitZ - slitW / 2, mats.concrete));
    rear.position.set(0, CEIL_BAY + 0.3, (slitZ - slitW / 2 + (-D - 1)) / 2);
    for (const s of [-1, 1]) {
      const cap = bAdd(slab((14 - slitL) / 2, 0.6, slitW, mats.concrete));
      cap.position.set(s * (slitL / 2 + (14 - slitL) / 4), CEIL_BAY + 0.3, slitZ);
    }
    // Wand zwischen Raumdecke und Hallendecke über der Öffnung ist Teil des Korridors (Sturz)
    // Sockelleiste aus schwarzem Metall
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(12, 0.08, 0.04), mats.blackMetal);
    plinth.position.set(0, 0.04, -D + 0.02);
    bay.add(plinth);

    if (p.darkRoom) {
      const lid = bAdd(slab(slitL + 0.2, 0.6, slitW + 0.2, mats.concrete));
      lid.position.set(0, CEIL_BAY + 0.3, slitZ);
    }
    // Lichtschacht unter dem Oberlicht
    if (!p.darkRoom) {
      const shaftMat = createShaftMaterial(0xfff1dc, 0.16);
      shafts.push(shaftMat);
      const geo = new THREE.CylinderGeometry(0.72, 1.0, CEIL_BAY, 4, 1, true);
      geo.rotateY(Math.PI / 4);
      const shaft = new THREE.Mesh(geo, shaftMat);
      shaft.scale.set(slitL / 1.4 * 0.95, 1, slitW / 1.4 * 1.6);
      shaft.position.set(0.0, CEIL_BAY / 2, slitZ + 0.5);
      shaft.rotation.x = -0.12;
      shaft.renderOrder = 10;
      shaft.userData.shaft = true;
      bay.add(shaft);
    }

    // Wandgravur: Nummer und Raumname an der Rückwand
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.6), engraving([
      { text: p.index, font: '400 230px "Instrument Serif"', y: 200, color: 'rgba(22,22,22,0.82)' },
      { text: p.room.toUpperCase(), font: '500 38px "JetBrains Mono"', y: 268, color: 'rgba(28,28,28,0.75)', tracking: 9 }
    ], 6, 1.6, 180));
    plate.position.set(-2.6, 5.4, -D + 0.01);
    bay.add(plate);

    // Klickfläche in der Öffnung
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(12, PORTAL_H), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(0, PORTAL_H / 2, -0.3);
    hit.userData.bayIndex = i;
    bay.add(hit);

    bay.updateMatrixWorld(true);
    for (const m of local) fixUV(m);

    // Platzhalterwerte, bis der Raum gebaut ist
    const toWorld = (v: THREE.Vector3) => bay.localToWorld(v.clone());
    bays.push({
      project: p, exhibit: null, group: bay, side, z, hit,
      worldFocus: toWorld(new THREE.Vector3(0, 1.6, -6.5)),
      worldView: toWorld(new THREE.Vector3(0, 2.4, 1.6)),
      worldLight: { pos: toWorld(new THREE.Vector3(0, 6.9, -4)), target: toWorld(new THREE.Vector3(0, 1.5, -6)) },
      doorstep: new THREE.Vector3(side * 1.2, 1.75, z)
    });
  });

  // Korridor-Lichtschächte unter dem Schlitz
  for (let z = HALL_START_Z - 7; z > HALL_END_Z + 3; z -= 14) {
    const m = createShaftMaterial(0xfff4e6, 0.09);
    shafts.push(m);
    const geo = new THREE.CylinderGeometry(0.6, 0.95, CEIL_HALL, 4, 1, true);
    geo.rotateY(Math.PI / 4);
    const s = new THREE.Mesh(geo, m);
    s.scale.set(0.9, 1, 13.5 / 1.3);
    s.position.set(0.9, CEIL_HALL / 2, z);
    s.rotation.z = 0.18;
    s.userData.shaft = true;
    group.add(s);
  }

  // ---------- Licht ----------
  const sun = new THREE.DirectionalLight(0xfff0dd, 5.5);
  sun.position.set(6, 30, 4);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const sc = sun.shadow.camera;
  sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 60;
  group.add(sun, sun.target);

  const hemi = new THREE.HemisphereLight(0xd8dde4, 0x2a2622, 0.35);
  group.add(hemi);

  // Staub
  let dust = createDust(settings.particles, new THREE.Box3(new THREE.Vector3(-14, 0, HALL_END_Z), new THREE.Vector3(14, 8, HALL_START_Z)));
  group.add(dust);

  const sunOffset = new THREE.Vector3(6, 30, 4);

  const hall: Hall = {
    group,
    bays,
    sun,
    attach(index, ex) {
      const b = bays[index];
      b.exhibit = ex;
      b.group.add(ex.root);
      b.group.updateMatrixWorld(true);
      const toWorld = (v: THREE.Vector3) => b.group.localToWorld(v.clone());
      b.worldFocus.copy(toWorld(ex.focus));
      b.worldView.copy(toWorld(ex.view));
      b.worldLight.pos.copy(toWorld(ex.light.pos));
      b.worldLight.target.copy(toWorld(ex.light.target));
    },
    update(dt, t, focus) {
      for (const s of shafts) s.uniforms.uTime.value = t;
      (dust.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      // Schattenkamera folgt dem Geschehen, damit die Auflösung dort bleibt
      sun.target.position.set(focus.x, 0, focus.z);
      sun.position.copy(sun.target.position).add(sunOffset);
    },
    applyTier(s) {
      sun.castShadow = s.shadows;
      sun.intensity = s.shadows ? 5.5 : 1.1;
      hemi.intensity = s.shadows ? 0.35 : 0.45;
      sun.shadow.mapSize.set(s.shadowMapSize, s.shadowMapSize);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null as unknown as THREE.WebGLRenderTarget; }
      group.traverse((o) => { if (o.userData.shaft) o.visible = s.shafts; });
      if (s.reflections && !mirror) {
        mirror = makeMirror();
        group.add(mirror);
        mats.floor.transparent = true;
        mats.floor.opacity = 0.86;
        mats.floor.needsUpdate = true;
      } else if (!s.reflections && mirror) {
        group.remove(mirror);
        mirror.dispose();
        mirror = null;
        mats.floor.transparent = false;
        mats.floor.opacity = 1;
        mats.floor.needsUpdate = true;
      }
      const dm = dust.material as THREE.ShaderMaterial;
      dust.visible = s.particles > 0;
      if (s.particles > 0 && dust.geometry.attributes.position.count !== s.particles) {
        group.remove(dust);
        dust.geometry.dispose();
        dm.dispose();
        dust = createDust(s.particles, new THREE.Box3(new THREE.Vector3(-14, 0, HALL_END_Z), new THREE.Vector3(14, 8, HALL_START_Z)));
        group.add(dust);
      }
    }
  };
  hall.applyTier(settings);
  return hall;
}

/** Punktgrösse des Staubs an den aktuellen Pixelfaktor anpassen */
export function setDustPixelRatio(hall: Hall, pr: number) {
  hall.group.traverse((o) => {
    const m = (o as THREE.Points).material as THREE.ShaderMaterial | undefined;
    if ((o as THREE.Points).isPoints && m?.uniforms?.uPixel) m.uniforms.uPixel.value = pr;
  });
}
