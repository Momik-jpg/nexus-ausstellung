// Ausstattung, die jeder Raum bekommt: Einrichtung mit vorberechnetem Licht (interior.ts), Sitzbank und zwei
// bedienbare Details (Infotafel zum Blättern, Lichtschalter). Texte der Infotafel stammen ausschliesslich aus dem Projektkatalog.
import * as THREE from 'three';
import { STATUS_LABEL, type Project } from '../data/projects';
import type { Exhibit } from '../exhibits/types';
import { box, canvasScreen, contactShadow, mesh } from '../exhibits/kit';
import { button, group as controlGroup, row } from '../ui/controls';
import type { Materials } from './materials';

import { themeFor } from './themes';
import { freeSpots } from './placement';
import { buildInterior, interiorNow, loadInterior, type Interior, type InteriorData } from './interior';
import { place as placeModel } from './models';

export const LIGHT_LEVELS = [
  { label: 'Ausstellung', spot: 1, wash: 1 },
  { label: 'Hell', spot: 1.7, wash: 1.6 },
  { label: 'Gedämpft', spot: 0.55, wash: 0.45 }
] as const;

export interface RoomDetails {
  /** Faktor für das Hauptlicht des Raums */
  readonly light: number;
  /** Von Möbeln belegte Stellen in Raumkoordinaten (x, z), für das freie Gehen; leer, solange der Raum lädt */
  readonly occupied: [number, number][];
  /** Alle Bauteile der Ausstattung, zum gemeinsamen Ein- und Ausblenden */
  readonly group: THREE.Group;
  /** Trifft der Strahl ein bedienbares Detail? Setzt zugleich die Hervorhebung. */
  hover(ray: THREE.Raycaster | null): boolean;
  /** Löst das getroffene Detail aus. @returns true, wenn etwas getroffen wurde */
  click(ray: THREE.Raycaster): boolean;
  update(dt: number): void;
  /** Dieselben Funktionen als Schaltflächen im Panel (Tastatur, Screenreader, Touch) */
  buildControls(host: HTMLElement): void;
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
function steleSpot(ex: Exhibit, inside: Interior | null): { x: number; z: number } {
  if (ex.stele) return { x: ex.stele[0], z: ex.stele[1] };
  const clear = freeSpots(ex);
  const free = (x: number, z: number, r: number) => clear(x, z, r) && (!inside || inside.free(x, z, r * 0.7));
  const dir = new THREE.Vector2(ex.focus.x - ex.view.x, ex.focus.z - ex.view.z);
  const len = dir.length() || 1;
  dir.divideScalar(len);
  const left = new THREE.Vector2(dir.y, -dir.x);
  for (const side of [1, -1]) for (const off of [1.5, 1.9, 2.3, 2.8]) for (const f of [0.6, 0.7, 0.5, 0.4]) {
    const x = THREE.MathUtils.clamp(ex.view.x + dir.x * len * f + left.x * off * side, -ROOM_HALF + 1.3, ROOM_HALF - 1.3);
    const z = THREE.MathUtils.clamp(ex.view.z + dir.y * len * f + left.y * off * side, -ROOM_D + 1.6, -1.7);
    // Nicht direkt vor die Kamera: Aus der Nähe steht die Tafel sonst gross und schräg im Bild
    if (Math.hypot(x - ex.view.x, z - ex.view.z) < 3) continue;
    if (free(x, z, 0.75)) return { x, z };
  }
  // Ausweichplätze in den Raumecken, die vordere linke zuerst
  for (const [x, z] of [[-4.6, -1.8], [4.6, -1.8], [-4.6, -9.2], [4.6, -9.2]] as const) if (free(x, z, 0.6)) return { x, z };
  return { x: -4.6, z: -1.8 };
}

/**
 * Stattet einen Raum aus. `host` ist die Raumgruppe (Öffnung bei z = 0, Raum bei z < 0).
 * @param engraving Raumnummer an der Rückwand; bekommt die Farbe, die zur neuen Wand passt
 * @param prepare Shader und Texturen eines nachgeladenen Teils vorbereiten
 */
export function dressRoom(host: THREE.Group, p: Project, ex: Exhibit, mats: Materials, engraving: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, anisotropy: number, toast: (m: string) => void, prepare: (o: THREE.Object3D) => Promise<void>): RoomDetails {
  const g = new THREE.Group();
  g.name = 'room-details';
  host.add(g);
  // Leitfarbe des Raums: dieselbe wie an Schwelle, Bodenmarke und Schild im Gang
  const accent = new THREE.Color(themeFor(p.id).color);
  let inside: Interior | null = null;

  /** Einrichtung einhängen, sobald sie geladen ist; ohne Datei bleiben die einfachen Wände */
  const furnish = (d: InteriorData | null) => {
    if (d) {
      inside = buildInterior(d, mats);
      inside.setLevel(washLevel);
      g.add(inside.group);
      const ink = engraving.material;
      ink.color.set(inside.digit);
      // Helle Schrift leuchtet schwach mit: In dunklen Räumen (04) und auf Ziegeln (02) war sie sonst kaum zu lesen
      if (ink.color.g > 0.4) { ink.emissive.copy(ink.color); ink.emissiveMap = ink.map; ink.emissiveIntensity = 0.3; ink.needsUpdate = true; }
      const [dx, dy, size] = inside.digitAt;
      engraving.position.set(engraving.position.x + dx, engraving.position.y + dy, -ROOM_D + 0.034);
      engraving.scale.setScalar(size);
    }
    const at = inside ? inside.bench : p.darkRoom || ex.dark ? null : { x: ROOM_HALF - 0.65, z: -1.9 };
    if (at) {
      const bench = new THREE.Group();
      if (placeModel(bench, 'raum/bank', mats, {}, 0, 0, 0)) {
        bench.add(contactShadow(0.9, 2.2, 0.5));
        bench.position.set(at.x, 0, at.z);
        g.add(bench);
      }
    }
    // Infotafel auf einen freien Platz stellen und zum Standort beim Betreten drehen
    const spot = steleSpot(ex, inside);
    stele.position.set(spot.x, 0, spot.z);
    stele.rotation.y = Math.atan2(ex.view.x - spot.x, ex.view.z - spot.z);
    stele.visible = true;
  };

  // ---------- Infotafel ----------
  const stele = new THREE.Group();
  stele.visible = false;
  const base = mesh(box(0.5, 0.03, 0.36), mats.blackMetal);
  base.position.y = 0.015;
  const post = mesh(box(0.05, 1.0, 0.05), mats.blackMetal);
  post.position.y = 0.52;
  const head = new THREE.Group();
  head.position.set(0, 1.18, 0.02);
  head.rotation.x = -0.42;
  const housing = mesh(box(1.06, 0.74, 0.035), mats.blackMetal);
  // Doppelte Auflösung mit Mipmaps: Die Tafel wird nur beim Blättern neu gezeichnet und bleibt so auch
  // aus einigen Metern und schräg (beim freien Gehen) lesbar
  const screen = canvasScreen(688 * 2, 464 * 2);
  screen.ctx.scale(2, 2);
  screen.tex.generateMipmaps = true;
  screen.tex.minFilter = THREE.LinearMipmapLinearFilter;
  screen.tex.anisotropy = anisotropy;
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.675), new THREE.MeshBasicMaterial({ map: screen.tex, toneMapped: false, color: new THREE.Color(0.93, 0.93, 0.93) }));
  screenMesh.position.z = 0.019;
  const frameMat = new THREE.MeshBasicMaterial({ color: accent.clone().multiplyScalar(0.25) });
  // Rückseite: nur eine feine Linie in der Leitfarbe, keine leuchtende Fläche
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.012), frameMat);
  frame.position.z = -0.0185;
  frame.rotation.y = Math.PI;
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.012), frameMat);
  rim.position.set(0, -0.355, 0.0195);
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
    c.textBaseline = 'alphabetic';
    // Raumname und Status teilen sich die Zeile: kleiner schreiben, bis beide nebeneinander passen
    const room = `R${p.index} · ${p.room.toUpperCase()}`, note = page === 0 ? STATUS_LABEL[p.status] : `${page + 1} / ${pages.length}`;
    let small = 25;
    do c.font = `500 ${small}px "IBM Plex Mono"`; while (c.measureText(room + note).width > W - 134 && --small > 16);
    c.fillText(room, 66, 58);
    c.fillStyle = 'rgba(243,243,239,0.72)';
    c.textAlign = 'right';
    c.fillText(note, W - 40, 58);
    c.textAlign = 'left';
    c.fillStyle = '#f3f3ef';
    let size = 54;
    c.font = `600 ${size}px "IBM Plex Sans"`;
    while (c.measureText(pages[page].title).width > W - 80 && size > 28) { size -= 2; c.font = `600 ${size}px "IBM Plex Sans"`; }
    c.fillText(pages[page].title, 40, 138);
    c.fillStyle = '#f3f3ef';
    // Lange Texte kleiner setzen statt abschneiden
    let type = 32;
    const rows = () => Math.floor(214 / (type * 1.3));
    do c.font = `400 ${type}px "IBM Plex Sans"`; while (c.measureText(pages[page].body).width > (W - 80) * (rows() - 0.6) && --type > 23);
    wrapText(c, pages[page].body, 40, 194, W - 80, type * 1.3, rows());
    c.fillStyle = 'rgba(243,243,239,0.7)';
    c.font = '400 22px "IBM Plex Mono"';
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
  sw.position.set(-ROOM_HALF + 0.034, 1.3, -1.25);
  sw.rotation.y = Math.PI / 2;
  const plate = mesh(box(0.2, 0.34, 0.016), mats.blackMetal, false);
  const dotOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.86, 0.66).multiplyScalar(1.3) });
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

  const now = interiorNow(p.id);
  if (now) furnish(now);
  else void loadInterior(p.id).then(async (d) => {
    furnish(d);
    if (!inside) return;
    // Erst zeigen, wenn die Shader bereit sind
    inside.group.visible = false;
    await prepare(g);
    inside.group.visible = true;
  });

  return {
    get occupied() { return inside?.occupied ?? []; },
    get light() { return spotLevel; },
    group: g,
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
      inside?.setLevel(washLevel);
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
