// Ausstattung, die jeder Raum bekommt: Bodenbelag, Wandfluter, Sitzbank und zwei bedienbare Details
// (Infotafel zum Blättern, Lichtschalter). Texte der Infotafel stammen ausschliesslich aus dem Projektkatalog.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STATUS_LABEL, type Project } from '../data/projects';
import type { Exhibit } from '../exhibits/types';
import { box, canvasScreen, contactShadow, mesh } from '../exhibits/kit';
import { button, group as controlGroup, row } from '../ui/controls';
import type { Materials } from './materials';

import { themeFor } from './themes';

export const LIGHT_LEVELS = [
  { label: 'Ausstellung', spot: 1, wash: 1 },
  { label: 'Hell', spot: 1.7, wash: 1.6 },
  { label: 'Gedämpft', spot: 0.55, wash: 0.45 }
] as const;

export interface RoomDetails {
  /** Faktor für das Hauptlicht des Raums */
  readonly light: number;
  /** Trifft der Strahl ein bedienbares Detail? Setzt zugleich die Hervorhebung. */
  hover(ray: THREE.Raycaster | null): boolean;
  /** Löst das getroffene Detail aus. @returns true, wenn etwas getroffen wurde */
  click(ray: THREE.Raycaster): boolean;
  update(dt: number): void;
  /** Dieselben Funktionen als Schaltflächen im Panel (Tastatur, Screenreader, Touch) */
  buildControls(host: HTMLElement): void;
}

// ---------- Prozedurale Beläge (keine Scans) ----------
function rng(seed: number) { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

let woodTex: THREE.CanvasTexture | null = null;
function wood(anisotropy: number): THREE.CanvasTexture {
  if (woodTex) return woodTex;
  const S = 1024, ROWS = 8, H = S / ROWS;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = rng(7);
  for (let row = 0; row < ROWS; row++) {
    let x = -r() * 400;
    while (x < S) {
      const len = 380 + r() * 360;
      const tone = 0.86 + r() * 0.2;
      g.fillStyle = `rgb(${Math.round(176 * tone)},${Math.round(139 * tone)},${Math.round(98 * tone)})`;
      g.fillRect(x, row * H, len, H);
      // Maserung: feine, leicht versetzte Längslinien
      for (let k = 0; k < 26; k++) {
        const y = row * H + 3 + r() * (H - 6);
        g.strokeStyle = `rgba(${r() > 0.5 ? '70,48,28' : '225,196,158'},${0.05 + r() * 0.09})`;
        g.lineWidth = 0.6 + r() * 1.2;
        g.beginPath();
        g.moveTo(x, y);
        g.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 5, x + len * 0.7, y + (r() - 0.5) * 5, x + len, y + (r() - 0.5) * 3);
        g.stroke();
      }
      // Stoss- und Längsfuge
      g.fillStyle = 'rgba(40,26,14,0.55)';
      g.fillRect(x + len - 1.5, row * H, 1.5, H);
      x += len;
    }
    g.fillStyle = 'rgba(40,26,14,0.5)';
    g.fillRect(0, row * H, S, 1.5);
  }
  woodTex = new THREE.CanvasTexture(c);
  woodTex.colorSpace = THREE.SRGBColorSpace;
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.anisotropy = anisotropy;
  return woodTex;
}

let carpetTex: THREE.CanvasTexture | null = null;
function carpet(anisotropy: number): THREE.CanvasTexture {
  if (carpetTex) return carpetTex;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const img = g.createImageData(S, S);
  const r = rng(21);
  for (let i = 0; i < S * S; i++) {
    // Schlingenflor: feines Korn mit leichter Streifung
    const v = 200 + (r() - 0.5) * 70 + ((i % S) % 4 === 0 ? -14 : 0);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  carpetTex = new THREE.CanvasTexture(c);
  carpetTex.colorSpace = THREE.SRGBColorSpace;
  carpetTex.wrapS = carpetTex.wrapT = THREE.RepeatWrapping;
  carpetTex.anisotropy = anisotropy;
  return carpetTex;
}

let stoneTex: THREE.CanvasTexture | null = null;
/** Schieferplatten im Verband, leicht wolkig */
function stone(anisotropy: number): THREE.CanvasTexture {
  if (stoneTex) return stoneTex;
  const S = 1024, N = 4, T = S / N;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = rng(33);
  for (let row = 0; row < N; row++) for (let col = -1; col < N; col++) {
    const x = col * T + (row % 2) * T / 2, y = row * T;
    const tone = Math.round(150 + r() * 46);
    g.fillStyle = `rgb(${tone},${tone + 2},${tone + 4})`;
    g.fillRect(x, y, T, T);
    for (let k = 0; k < 40; k++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${0.02 + r() * 0.05})`;
      const w = 20 + r() * 120;
      g.fillRect(x + r() * (T - w), y + r() * T, w, 2 + r() * 10);
    }
    g.strokeStyle = 'rgba(20,22,24,0.85)';
    g.lineWidth = 4;
    g.strokeRect(x + 2, y + 2, T - 4, T - 4);
  }
  stoneTex = new THREE.CanvasTexture(c);
  stoneTex.colorSpace = THREE.SRGBColorSpace;
  stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping;
  stoneTex.anisotropy = anisotropy;
  return stoneTex;
}

let arcadeTex: THREE.CanvasTexture | null = null;
/** Spielhallen-Teppich: dunkler Grund mit kleinen bunten Formen */
function arcade(anisotropy: number): THREE.CanvasTexture {
  if (arcadeTex) return arcadeTex;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = rng(54);
  g.fillStyle = '#1d1830';
  g.fillRect(0, 0, S, S);
  const colors = ['#c96bff', '#4fd6ff', '#ff5fa2', '#ffd24f', '#6bffb0'];
  for (let k = 0; k < 70; k++) {
    const x = 20 + r() * (S - 40), y = 20 + r() * (S - 40), a = r() * Math.PI;
    g.save();
    g.translate(x, y); g.rotate(a);
    g.strokeStyle = g.fillStyle = colors[Math.floor(r() * colors.length)];
    g.globalAlpha = 0.75;
    g.lineWidth = 3;
    const kind = Math.floor(r() * 3);
    if (kind === 0) { g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.stroke(); }
    else if (kind === 1) { g.beginPath(); g.moveTo(0, -7); g.lineTo(7, 6); g.lineTo(-7, 6); g.closePath(); g.stroke(); }
    else { g.beginPath(); g.arc(0, 0, 3.5, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }
  arcadeTex = new THREE.CanvasTexture(c);
  arcadeTex.colorSpace = THREE.SRGBColorSpace;
  arcadeTex.wrapS = arcadeTex.wrapT = THREE.RepeatWrapping;
  arcadeTex.anisotropy = anisotropy;
  return arcadeTex;
}

function wrapText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lineH: number, maxLines: number): number {
  const words = text.split(/\s+/);
  let line = '', lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (g.measureText(test).width > maxW && line) {
      lines++;
      if (lines === maxLines) { g.fillText(`${line.replace(/[.,;:]?$/, '')} …`, x, y); return y + lineH; }
      g.fillText(line, x, y);
      y += lineH;
      line = words[i];
    } else line = test;
  }
  if (line) { g.fillText(line, x, y); y += lineH; }
  return y;
}

const ROOM_D = 11, ROOM_HALF = 6;

/**
 * Standort der Infotafel: links der Blickachse beim Betreten, im Bild und frei von Exponaten.
 * Geprüft wird gegen die Hüllquader aller Bauteile des Exponats (Raumkoordinaten).
 */
function steleSpot(ex: Exhibit): { x: number; z: number } {
  ex.root.updateMatrixWorld(true);
  const inv = ex.root.matrixWorld.clone().invert();
  const boxes: THREE.Box3[] = [];
  ex.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld).applyMatrix4(inv);
    // Flache Bodenflächen und alles über Kopfhöhe stören nicht
    if (bb.max.y - bb.min.y < 0.06 || bb.min.y > 1.7) return;
    boxes.push(bb);
  });
  const dir = new THREE.Vector2(ex.focus.x - ex.view.x, ex.focus.z - ex.view.z);
  const len = dir.length() || 1;
  dir.divideScalar(len);
  const left = new THREE.Vector2(dir.y, -dir.x);
  const probe = new THREE.Box3();
  const free = (x: number, z: number) => {
    probe.min.set(x - 0.75, 0.05, z - 0.75);
    probe.max.set(x + 0.75, 1.7, z + 0.75);
    return !boxes.some((b) => b.intersectsBox(probe));
  };
  for (const side of [1, -1]) for (const off of [1.5, 1.9, 2.3, 2.8]) for (const f of [0.6, 0.7, 0.5, 0.4]) {
    const x = THREE.MathUtils.clamp(ex.view.x + dir.x * len * f + left.x * off * side, -ROOM_HALF + 1.3, ROOM_HALF - 1.3);
    const z = THREE.MathUtils.clamp(ex.view.z + dir.y * len * f + left.y * off * side, -ROOM_D + 1.6, -1.7);
    if (free(x, z)) return { x, z };
  }
  return { x: -3.3, z: -2.3 };
}

/**
 * Stattet einen Raum aus. `host` ist die Raumgruppe (Öffnung bei z = 0, Raum bei z < 0).
 * @param wash Verlaufstextur der Wandfluter
 */
export function dressRoom(host: THREE.Group, p: Project, ex: Exhibit, mats: Materials, wash: THREE.Texture, anisotropy: number, toast: (m: string) => void): RoomDetails {
  const g = new THREE.Group();
  g.name = 'room-details';
  host.add(g);
  const theme = themeFor(p.id);
  // Leitfarbe des Raums: dieselbe wie an Schwelle, Bodenmarke und Schild im Gang
  const accent = new THREE.Color(theme.color);
  const dark = !!(p.darkRoom || ex.dark);

  // ---------- Bodenbelag ----------
  const finish = theme.finish;
  if (finish !== 'none') {
    const W = ROOM_HALF * 2 - 0.5, D = ROOM_D - 1.3;
    const geo = new THREE.PlaneGeometry(W, D);
    const tile = { wood: 1.6, carpet: 0.5, stone: 2.4, arcade: 2.2, none: 1 }[finish];
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (W / tile), uv.getY(i) * (D / tile));
    const mat = new THREE.MeshStandardMaterial(
      finish === 'wood' ? { map: wood(anisotropy), color: theme.floor, roughness: 0.55, metalness: 0, envMapIntensity: 0.7 }
      : finish === 'stone' ? { map: stone(anisotropy), color: theme.floor, roughness: 0.42, metalness: 0, envMapIntensity: 0.9 }
      : finish === 'arcade' ? { map: arcade(anisotropy), color: theme.floor, roughness: 1, metalness: 0, envMapIntensity: 0.3 }
      : { map: carpet(anisotropy), color: theme.floor, roughness: 1, metalness: 0, envMapIntensity: 0.3 });
    // Liegt 2 mm über dem Estrich; der Versatz verhindert Flimmern in der Tiefe
    mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -1;
    const inlay = new THREE.Mesh(geo, mat);
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.set(0, 0.002, -1.05 - D / 2);
    inlay.receiveShadow = true;
    g.add(inlay);
    // Abschlussprofil zur Halle
    const edge = mesh(box(W, 0.012, 0.05), mats.brass, false);
    edge.position.set(0, 0.006, -1.05);
    g.add(edge);
  }

  // ---------- Wandfluter: warme Lichtkegel an den Wänden, je Raum ein Zeichenaufruf ----------
  let washMat: THREE.MeshBasicMaterial | null = null;
  const washBase = new THREE.Color(theme.uplight);
  if (!dark) {
    const planes: THREE.BufferGeometry[] = [];
    const fixtures: THREE.Matrix4[] = [];
    // Farbe je Lichtkegel als Eckpunktfarbe: Bodenstrahler und farbiges Deckenlicht bleiben ein Zeichenaufruf
    const tint = (pg: THREE.BufferGeometry, c: THREE.Color) => {
      const n = pg.attributes.position.count, arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
      pg.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    };
    const up = washBase.clone();
    const coveColor = accent.clone().multiplyScalar(0.9 * theme.cove);
    const COVE_Y = 7.6 - 0.28;
    /** Farbiges Licht, das von einem Band unter der Decke die Wand herabfällt */
    const cove = (x: number, z: number, ry: number, w: number) => {
      const pg = new THREE.PlaneGeometry(w, 3.6);
      const uv = pg.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
      pg.applyMatrix4(new THREE.Matrix4().makeRotationY(ry).setPosition(x, COVE_Y - 1.8, z));
      tint(pg, coveColor);
      planes.push(pg);
    };
    const place = (x: number, z: number, ry: number, w: number) => {
      const pg = new THREE.PlaneGeometry(w, 4.8);
      pg.applyMatrix4(new THREE.Matrix4().makeRotationY(ry).setPosition(x, 2.4, z));
      tint(pg, up);
      planes.push(pg);
      const out = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
      fixtures.push(new THREE.Matrix4().makeRotationY(ry).setPosition(x + out.x * 0.1, 0.03, z + out.z * 0.1));
    };
    for (const z of [-3.1, -6.1, -9.1]) { place(-ROOM_HALF + 0.02, z, Math.PI / 2, 2.6); place(ROOM_HALF - 0.02, z, -Math.PI / 2, 2.6); }
    for (const x of [-4.2, -1.4, 1.4, 4.2]) place(x, -ROOM_D + 0.03, 0, 2.4);
    if (theme.cove > 0) {
      for (const z of [-3.3, -8.3]) { cove(-ROOM_HALF + 0.03, z, Math.PI / 2, 6.4); cove(ROOM_HALF - 0.03, z, -Math.PI / 2, 6.4); }
      for (const x of [-3.2, 3.2]) cove(x, -ROOM_D + 0.04, 0, 7.6);
      // Das Lichtband selbst: schmale leuchtende Leiste rund um drei Wände
      const strip = new THREE.MeshBasicMaterial({ color: accent.clone().multiplyScalar(1.5 * theme.cove) });
      const bars = [new THREE.BoxGeometry(0.03, 0.035, ROOM_D - 0.9), new THREE.BoxGeometry(0.03, 0.035, ROOM_D - 0.9), new THREE.BoxGeometry(ROOM_HALF * 2 - 0.1, 0.035, 0.03)];
      bars[0].translate(-ROOM_HALF + 0.04, COVE_Y, -ROOM_D / 2 - 0.4);
      bars[1].translate(ROOM_HALF - 0.04, COVE_Y, -ROOM_D / 2 - 0.4);
      bars[2].translate(0, COVE_Y, -ROOM_D + 0.04);
      g.add(new THREE.Mesh(mergeGeometries(bars), strip));
    }
    washMat = new THREE.MeshBasicMaterial({ map: wash, vertexColors: true, color: new THREE.Color().setScalar(0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const washMesh = new THREE.Mesh(mergeGeometries(planes), washMat);
    washMesh.renderOrder = 3;
    g.add(washMesh);
    const bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.06, 0.12), mats.blackMetal, fixtures.length);
    const lenses = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.006, 0.05), new THREE.MeshBasicMaterial({ color: washBase.clone().multiplyScalar(2.2) }), fixtures.length);
    fixtures.forEach((m, i) => { bodies.setMatrixAt(i, m); lenses.setMatrixAt(i, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.031, 0))); });
    g.add(bodies, lenses);
  }

  // ---------- Sitzbank ----------
  if (!dark) {
    const bench = new THREE.Group();
    const seatMat = new THREE.MeshStandardMaterial({ map: wood(anisotropy), roughness: 0.45, metalness: 0 });
    const seat = mesh(box(0.42, 0.06, 1.7), seatMat);
    seat.position.y = 0.45;
    bench.add(seat, contactShadow(0.9, 2.2, 0.5));
    for (const z of [-0.7, 0.7]) {
      const leg = mesh(box(0.38, 0.42, 0.04), mats.blackMetal);
      leg.position.set(0, 0.21, z);
      bench.add(leg);
    }
    bench.position.set(ROOM_HALF - 0.65, 0, -1.9);
    g.add(bench);
  }

  // ---------- Infotafel ----------
  const stele = new THREE.Group();
  {
    const spot = steleSpot(ex);
    stele.position.set(spot.x, 0, spot.z);
    // Bildschirm zum Standort beim Betreten drehen
    stele.rotation.y = Math.atan2(ex.view.x - spot.x, ex.view.z - spot.z);
  }
  const base = mesh(box(0.5, 0.03, 0.36), mats.blackMetal);
  base.position.y = 0.015;
  const post = mesh(box(0.05, 1.0, 0.05), mats.blackMetal);
  post.position.y = 0.52;
  const head = new THREE.Group();
  head.position.set(0, 1.18, 0.02);
  head.rotation.x = -0.42;
  const housing = mesh(box(0.86, 0.6, 0.035), mats.blackMetal);
  const screen = canvasScreen(688, 464);
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.54), new THREE.MeshBasicMaterial({ map: screen.tex, toneMapped: false, color: new THREE.Color(0.82, 0.82, 0.82) }));
  screenMesh.position.z = 0.019;
  const frameMat = new THREE.MeshBasicMaterial({ color: accent.clone().multiplyScalar(0.25) });
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(0.89, 0.63), frameMat);
  frame.position.z = -0.019;
  frame.rotation.y = Math.PI;
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.012), frameMat);
  rim.position.set(0, -0.285, 0.0195);
  head.add(housing, screenMesh, frame, rim);
  stele.add(contactShadow(0.9, 0.7, 0.5), base, post, head);
  g.add(stele);

  const pages: { title: string; body: string }[] = [
    { title: p.name, body: p.summary },
    { title: 'Was die Demo zeigt', body: p.demoNote },
    { title: 'Technik', body: `Projekt: ${p.stack.join(', ')}. Demo in NEXUS: ${p.demoTech.join(', ')}.` }
  ];
  let page = 0;
  const hex = `#${accent.getHexString()}`;
  const drawPage = () => {
    const c = screen.ctx, W = 688, H = 464;
    c.fillStyle = '#131416'; c.fillRect(0, 0, W, H);
    c.fillStyle = hex; c.fillRect(40, 44, 14, 14);
    c.font = '500 22px "IBM Plex Mono"'; c.textBaseline = 'alphabetic';
    c.fillText(`R${p.index} · ${p.room.toUpperCase()}`, 66, 58);
    c.fillStyle = 'rgba(243,243,239,0.6)';
    c.textAlign = 'right';
    c.fillText(page === 0 ? STATUS_LABEL[p.status] : `${page + 1} / ${pages.length}`, W - 40, 58);
    c.textAlign = 'left';
    c.fillStyle = '#f3f3ef';
    let size = 44;
    c.font = `600 ${size}px "IBM Plex Sans"`;
    while (c.measureText(pages[page].title).width > W - 80 && size > 28) { size -= 2; c.font = `600 ${size}px "IBM Plex Sans"`; }
    c.fillText(pages[page].title, 40, 132);
    c.fillStyle = 'rgba(243,243,239,0.82)';
    c.font = '400 25px "IBM Plex Sans"';
    wrapText(c, pages[page].body, 40, 186, W - 80, 35, 6);
    c.fillStyle = 'rgba(243,243,239,0.5)';
    c.font = '400 19px "IBM Plex Mono"';
    c.fillText('Antippen zum Blättern', 40, H - 34);
    for (let i = 0; i < pages.length; i++) {
      c.fillStyle = i === page ? hex : 'rgba(243,243,239,0.25)';
      c.fillRect(W - 40 - (pages.length - i) * 22, H - 46, 14, 14);
    }
    screen.tex.needsUpdate = true;
  };
  drawPage();
  const nextPage = () => { page = (page + 1) % pages.length; drawPage(); };

  // ---------- Lichtschalter ----------
  let level = 0;
  const sw = new THREE.Group();
  sw.position.set(-ROOM_HALF + 0.012, 1.3, -1.25);
  sw.rotation.y = Math.PI / 2;
  const plate = mesh(box(0.2, 0.34, 0.016), mats.blackMetal, false);
  const dotOn = new THREE.MeshBasicMaterial({ color: washBase.clone().multiplyScalar(2.4) });
  const dotOff = new THREE.MeshBasicMaterial({ color: 0x3a3a3e });
  const dots = LIGHT_LEVELS.map((_, i) => {
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.022, 20), dotOff);
    // Reihenfolge an der Wand von oben nach unten: Hell, Ausstellung, Gedämpft
    d.position.set(0, [0, 0.085, -0.085][i], 0.0095);
    sw.add(d);
    return d;
  });
  const swFrameMat = new THREE.MeshBasicMaterial({ color: accent.clone().multiplyScalar(0.25) });
  const swFrame = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.37), swFrameMat);
  swFrame.position.z = -0.006;
  sw.add(plate, swFrame);
  g.add(sw);
  const applyLevel = () => {
    dots.forEach((d, i) => { d.material = i === level ? dotOn : dotOff; });
  };
  applyLevel();
  const nextLevel = () => { level = (level + 1) % LIGHT_LEVELS.length; applyLevel(); toast(`Raumlicht: ${LIGHT_LEVELS[level].label}`); };

  // Grosszügige unsichtbare Trefferflächen (auch für Finger)
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const steleHit = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.75, 0.2), hitMat);
  head.add(steleHit);
  const swHit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.12), hitMat);
  sw.add(swHit);
  const targets: THREE.Object3D[] = [steleHit, swHit];
  const actions = [nextPage, nextLevel];
  const glow = [frameMat, swFrameMat];
  const glowLevel = [0, 0];
  let hovered = -1;
  let washLevel = 1, spotLevel = 1;
  const pick = (ray: THREE.Raycaster): number => {
    const h = ray.intersectObjects(targets, false)[0];
    return h && h.distance < 14 ? targets.indexOf(h.object) : -1;
  };

  let pageButton: HTMLButtonElement | null = null, lightButton: HTMLButtonElement | null = null;
  const syncButtons = () => {
    if (pageButton) pageButton.textContent = `Infotafel: Seite ${page + 1} von ${pages.length}`;
    if (lightButton) lightButton.textContent = `Raumlicht: ${LIGHT_LEVELS[level].label}`;
  };

  return {
    get light() { return spotLevel; },
    hover(ray) { hovered = ray ? pick(ray) : -1; return hovered >= 0; },
    click(ray) {
      const i = pick(ray);
      if (i < 0) return false;
      actions[i]();
      syncButtons();
      return true;
    },
    update(dt) {
      const k = 1 - Math.exp(-6 * dt);
      spotLevel += (LIGHT_LEVELS[level].spot - spotLevel) * k;
      washLevel += (LIGHT_LEVELS[level].wash - washLevel) * k;
      if (washMat) washMat.color.setScalar(0.5 * washLevel);
      glow.forEach((m, i) => {
        glowLevel[i] += ((hovered === i ? 1 : 0) - glowLevel[i]) * k;
        m.color.copy(accent).multiplyScalar(0.25 + glowLevel[i] * 1.6);
      });
    },
    buildControls(panel) {
      controlGroup(panel, 'Im Raum');
      const r = row(panel);
      pageButton = button(r, '', () => { nextPage(); syncButtons(); });
      lightButton = button(r, '', () => { nextLevel(); syncButtons(); });
      syncButtons();
    }
  };
}
