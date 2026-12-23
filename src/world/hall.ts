import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { Exhibit } from '../exhibits/types';
import type { Project } from '../data/projects';
import type { Materials } from './materials';
import { fixUV, slab, worldUV } from './materials';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createDust, createShaftMaterial } from '../shaders/atmosphere';
import type { TierSettings } from '../core/quality';
import { dressRoom, type RoomDetails } from './roomkit';
import { themeFor } from './themes';
import { scanMaterial } from './scans';
import { HALL_PACKS, ISLANDS, setPlantGrowth, spotMatrix, type PlanterSpot } from './greenery';
import { buildHallDecor, litByHall, loadInterior } from './interior';
import { plantGrowthAt } from './placement';

export const CORRIDOR_HALF = 5;
export const BAY_DEPTH = 11;
const CEIL_HALL = 9.4;
const CEIL_BAY = 7.6;
const PORTAL_H = 5.4;
/** Hellster Wert der Fernbilder (modelle/raeume/fernbild.py) */
const FAR_RANGE = 1.5;
export const HALL_START_Z = 14;
export const HALL_END_Z = -82;

export interface Bay {
  project: Project;
  /** Wird erst bei Annäherung oder Auswahl gebaut */
  exhibit: Exhibit | null;
  /** Ausstattung und bedienbare Details, entstehen zusammen mit dem Raum */
  details: RoomDetails | null;
  group: THREE.Group;
  side: 1 | -1;
  z: number;
  hit: THREE.Mesh;
  /** Schleier in der Türöffnung: verdeckt den Raum, solange sein Inhalt aus der Ferne nicht gezeichnet wird */
  veil: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** Rohbau hinter der Öffnung (Wände, Boden, Decke); liegt der Schleier deckend davor, wird er nicht gezeichnet */
  shell: THREE.Object3D[];
  /** Raumnummer an der Rückwand */
  plate: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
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
  /** `viewer`: Kameraposition; ferne Holzlamellen werden dann durch eine gefilterte Fläche ersetzt (gegen Moiré) */
  update(dt: number, t: number, focus: THREE.Vector3, viewer?: THREE.Vector3): void;
  applyTier(s: TierSettings): void;
  /** Hängt einen fertig gebauten Raum in seine Nische */
  attach(index: number, ex: Exhibit, toast: (m: string) => void, prepare: (o: THREE.Object3D) => Promise<void>): void;
  /** Hebt Schild und Lichtschwelle des nächstgelegenen Raums hervor */
  setNear(index: number | null): void;
  /** Neues angezeigtes Bild: die Bodenspiegelung darf wieder einmal aktualisiert werden */
  beginFrame(): void;
  /** Während Zusatzpässen (z. B. GTAO-Normalen) die Spiegelung nicht neu berechnen */
  suspendMirror(on: boolean): void;
  /** Spiegelung dauerhaft nicht neu berechnen (Diagnose); unabhängig vom kurzen Aussetzen im Verdeckungs-Durchgang */
  muteMirror(on: boolean): void;
  /** Grösse der Spiegeltextur, null ohne Bodenspiegelung */
  mirrorSize(): [number, number] | null;
  /** Spiegeltextur an die Fenstergrösse anpassen (halbe Auflösung, höchstens 1280 × 720) */
  resizeMirror(): void;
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

/** Schildstreifen der Vitrine: elf Felder nebeneinander, Nummer in der Leitfarbe und Projektname */
function showcaseLabels(projects: readonly Project[]): THREE.MeshStandardMaterial {
  const W = 4096, H = 100, w = W / projects.length, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#121315';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'center';
  projects.forEach((p, i) => {
    const x = (i + 0.5) * w;
    g.fillStyle = `#${new THREE.Color(themeFor(p.id).color).getHexString()}`;
    g.font = '500 34px "IBM Plex Mono"';
    g.fillText(p.index, x, 38);
    g.fillStyle = '#f2efe8';
    // Lange Namen kleiner setzen, damit zwischen den Feldern Luft bleibt
    let size = 34;
    do g.font = `600 ${size}px "IBM Plex Sans"`; while (g.measureText(p.name).width > w - 34 && --size > 20);
    g.fillText(p.name, x, 80);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.45, roughness: 0.7 });
}

/** Raumschild über der Öffnung: dunkle Metallplatte, Code in Signalfarbe, Projektname */
function roomSign(p: Project, total: number, accent: string): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 320;
  const g = c.getContext('2d')!;
  g.fillStyle = '#121315';
  g.fillRect(0, 0, 1024, 320);
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = 2;
  g.strokeRect(1, 1, 1022, 318);
  g.fillStyle = accent;
  g.fillRect(48, 52, 18, 18);
  g.fillRect(0, 312, 1024, 8);
  g.font = '500 40px "IBM Plex Mono"';
  g.fillText(`R${p.index} / ${String(total).padStart(2, '0')}`, 84, 72);
  g.fillStyle = '#f3f4f6';
  g.font = '600 92px "IBM Plex Sans"';
  let size = 92;
  while (g.measureText(p.name).width > 930 && size > 50) { size -= 4; g.font = `600 ${size}px "IBM Plex Sans"`; }
  g.fillText(p.name, 46, 196);
  g.fillStyle = 'rgba(220,224,230,0.62)';
  g.font = '400 36px "IBM Plex Mono"';
  g.fillText(p.room.toUpperCase(), 48, 264);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  // Schräg von unten gesehen: volle anisotrope Filterung hält die Schrift scharf
  t.anisotropy = 16;
  return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.45, metalness: 0.4 });
}

/** Ausleger-Schild quer zum Gang: Raumnummer und Kurzname, beim Gehen aus beiden Richtungen lesbar.
 * Gemeldet: Namen aus der Ferne nicht lesbar. Darum grösser (1,5 × 0,72 m statt 1,15 × 0,54 m), feinere Textur und
 * der Name so gross wie möglich, bei langen Namen auf zwei Zeilen statt kleiner. */
function bladeSign(p: Project, accent: string): THREE.CanvasTexture {
  const W = 1024, H = 492;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#141312';
  g.fillRect(0, 0, W, H);
  g.fillStyle = accent;
  g.fillRect(0, 0, W, 20);
  g.textBaseline = 'alphabetic';
  g.font = '600 112px "IBM Plex Mono"';
  g.fillText(`R${p.index}`, 56, 150);
  g.fillStyle = '#f6f6f2';
  const maxW = W - 112;
  const fit = (text: string, start: number, min: number) => {
    let size = start;
    g.font = `600 ${size}px "IBM Plex Sans"`;
    while (g.measureText(text).width > maxW && size > min) { size -= 2; g.font = `600 ${size}px "IBM Plex Sans"`; }
    return size;
  };
  const one = fit(p.name, 116, 84);
  if (g.measureText(p.name).width <= maxW) {
    g.fillText(p.name, 56, 330);
  } else {
    const [l1, l2 = ''] = splitName(p.name, 0);
    const size = Math.min(fit(l1, 96, 52), fit(l2, 96, 52), one + 12);
    g.font = `600 ${size}px "IBM Plex Sans"`;
    g.fillText(l1, 56, 280);
    g.fillText(l2, 56, 280 + size * 1.1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

/** Bodenmarke im Gang vor jedem Raum: grosse Raumnummer in der Leitfarbe und Projektname.
 *  Doppelte Auflösung und kräftigere Schrift: Die Marke wird flach und schräg gesehen, dabei verschwammen dünne
 *  Striche und halbtransparente Zeilen (Rückmeldung «Text bei den Räumen nicht lesbar»). */
/** Namen ab `max` Zeichen auf zwei möglichst gleich lange Zeilen teilen */
function splitName(name: string, max: number): string[] {
  const words = name.split(' ');
  if (name.length <= max || words.length < 2) return [name];
  const parts = words.slice(1).map((_, k) => [words.slice(0, k + 1).join(' '), words.slice(k + 1).join(' ')]);
  return parts.sort((a, b) => Math.max(...a.map((s) => s.length)) - Math.max(...b.map((s) => s.length)))[0];
}
function floorMark(p: Project, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  const S = 2;
  c.width = 1024 * S; c.height = 320 * S;
  const g = c.getContext('2d')!;
  g.scale(S, S);
  g.textBaseline = 'alphabetic';
  // Dunkle Einlage im Holzboden: darauf bleiben Nummer und Name bei jedem Licht lesbar
  g.fillStyle = 'rgba(18,16,14,0.92)';
  g.beginPath();
  g.roundRect(0, 0, 1024, 320, 14);
  g.fill();
  g.strokeStyle = accent;
  g.globalAlpha = 0.55;
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(6, 6, 1012, 308, 10);
  g.stroke();
  g.globalAlpha = 1;
  g.fillStyle = accent;
  g.font = '600 280px "IBM Plex Sans"';
  g.fillText(p.index, 24, 260);
  const x = 40 + g.measureText(p.index).width + 26;
  g.fillRect(x, 48, 10, 224);
  // Nur der Name, so gross wie möglich: Mehrere kleine Zeilen liefen im flachen Blick ineinander
  g.fillStyle = '#f6f6f2';
  const lines = splitName(p.name, 11);
  let size = lines.length > 1 ? 116 : 150;
  const fits = () => { g.font = `600 ${size}px "IBM Plex Sans"`; return lines.every((l) => g.measureText(l).width < 986 - x - 34); };
  while (!fits() && size > 60) size -= 2;
  lines.forEach((l, i) => g.fillText(l, x + 34, 160 + size * 0.36 + (i - (lines.length - 1) / 2) * size * 1.08));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

/** Senkrechter Lichtverlauf: wirkt wie ein Bodenstrahler, der eine Wand anstrahlt (ohne echte Lichtquelle) */
function washTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d')!;
  const v = g.createLinearGradient(0, 256, 0, 0);
  v.addColorStop(0, 'rgba(255,255,255,0.95)');
  v.addColorStop(0.18, 'rgba(255,255,255,0.45)');
  v.addColorStop(0.6, 'rgba(255,255,255,0.08)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 64, 256);
  // seitlich weich ausblenden
  g.globalCompositeOperation = 'destination-in';
  const h = g.createLinearGradient(0, 0, 64, 0);
  h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.5, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = h;
  g.fillRect(0, 0, 64, 256);
  return new THREE.CanvasTexture(c);
}

/** Himmel am späten Nachmittag: klares Blau oben, heller warmer Horizont. Passt zum Tageslicht in der Halle. */
function createSky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {},
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 zenith = vec3(0.26, 0.42, 0.72);
        vec3 mid = vec3(0.6, 0.72, 0.88);
        vec3 horizon = vec3(0.98, 0.9, 0.78);
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.16, h));
        c = mix(c, zenith, smoothstep(0.16, 0.7, h));
        c *= 1.0 - smoothstep(0.0, -0.2, h) * 0.6;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(190, 32, 16), mat);
  m.renderOrder = -10;
  m.frustumCulled = false;
  return m;
}

/** Eingangsschild in der Gestaltung der Oberfläche */
function entrancePlaque(total: number): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 1280; c.height = 320;
  const g = c.getContext('2d')!;
  g.fillStyle = '#121315'; g.fillRect(0, 0, 1280, 320);
  g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 2; g.strokeRect(1, 1, 1278, 318);
  g.fillStyle = '#ff9f57'; g.fillRect(56, 60, 22, 22);
  g.font = '500 44px "IBM Plex Mono"'; g.fillText('NEXUS', 100, 82);
  g.fillStyle = '#f3f4f6'; g.font = '600 84px "IBM Plex Sans"'; g.fillText('Softwareprojekte von Andrin', 54, 200);
  g.fillStyle = 'rgba(220,224,230,0.62)'; g.font = '400 36px "IBM Plex Mono"'; g.fillText(`AUSSTELLUNG · ${total} RÄUME · EINGANG`, 56, 266);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.45, metalness: 0.4 });
}

export function buildHall(projects: Project[], mats: Materials, settings: TierSettings, anisotropy = 4): Hall {
  const threshold = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.82, 0.55).multiplyScalar(1.8) });
  const highlights: { sign: THREE.MeshStandardMaterial; sill: THREE.MeshBasicMaterial; base: THREE.Color; level: number }[] = [];
  // Flächen des Gangs mit vorberechnetem Licht
  const wallMat = litByHall(mats.concrete), floorMat = litByHall(mats.floor);
  const planterChunks: { group: THREE.Group; z: number }[] = [];
  const portalMat = scanMaterial('oak', { color: 0xd9c7b0, roughness: 0.85, normal: 0.7 });
  const thresholdMat = scanMaterial('oak', { color: 0x6a5646, roughness: 0.8, normal: 0.7 });
  // Räume aus der Ferne: 4 × 3 Bilder; Werte vor der Tonwertkurve, auf FAR_RANGE bezogen
  const farMap = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}raeume/fern.webp`, undefined, undefined, () => console.warn('Fernbilder der Räume nicht geladen'));
  farMap.colorSpace = THREE.SRGBColorSpace;
  farMap.anisotropy = anisotropy;
  let nearIndex: number | null = null;
  const group = new THREE.Group();
  group.name = 'hall';
  const shafts: THREE.ShaderMaterial[] = [];

  // ---------- Boden ----------
  // Der Holzboden endet unter der Fassade: draussen lag er bisher bis 30 m vor dem Eingang unter dem Wasserbecken
  // und schien als Holzband am Horizont durch (sichtbar, sobald man mit Z frei zurückläuft)
  const floorW = 40, floorZ0 = HALL_START_Z + 0.8, floorZ1 = HALL_END_Z - 6;
  const floorLen = floorZ0 - floorZ1;
  const floorGeo = new THREE.PlaneGeometry(floorW, floorLen);
  const fuv = floorGeo.attributes.uv as THREE.BufferAttribute;
  // Kachelgrösse des Bodens: Holzdielen 2,6 m je Textur, der Estrich-Ersatz 6 m
  const floorTile = mats.source === 'scan' ? 2.6 : 6;
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * floorW / floorTile, fuv.getY(i) * floorLen / floorTile);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, (floorZ0 + floorZ1) / 2);
  floor.receiveShadow = true;
  group.add(floor);

  let mirror: Reflector | null = null;
  // Eigener Bildzähler: der Spiegel rechnet höchstens einmal pro angezeigtem Bild.
  // Ohne Begrenzung lief er im Glas-Vorpass, im Hauptbild und im GTAO-Normalenpass (gemessen: 3× pro Bild).
  let frameId = 0, mirrorFrame = -1, mirrorSuspended = false, mirrorMuted = false;
  let mirrorHidden: THREE.Object3D[] = [];
  let mirrorDirty = true;
  const makeMirror = () => {
    const m = new Reflector(new THREE.PlaneGeometry(floorW, floorLen), {
      // Halbe Fensterauflösung, höchstens 1280 × 720; der Boden liegt halbtransparent darüber und verwischt das Spiegelbild
      textureWidth: Math.min(1280, Math.round(window.innerWidth * 0.5)),
      textureHeight: Math.min(720, Math.round(window.innerHeight * 0.5)),
      // Ohne MSAA: unter dem halbtransparenten Estrich ist der Unterschied nicht sichtbar, kostet aber Bandbreite
      multisample: 0,
      color: 0x8a8a8a,
      clipBias: 0.003
    });
    const update = m.onBeforeRender;
    m.onBeforeRender = function (...args: Parameters<typeof update>) {
      if (mirrorSuspended || mirrorMuted || mirrorFrame === frameId) return;
      // Nur jedes zweite Bild neu spiegeln. Das Spiegelbild liegt zu 90 % unter dem Boden; ein Bild Verzug fällt
      // nicht auf, spart aber die halbe Arbeit des zweiten Szenendurchgangs (im Profil rund ein Drittel der
      // Rechenzeit je Bild auf Ultra).
      if (mirrorFrame >= 0 && (frameId & 1) === 1) return;
      mirrorFrame = frameId;
      // Auch Exponate und Einrichtung der Räume fehlen: Im Gangboden spiegeln sich Wände, Leuchten und Schilder, der
      // Rauminhalt kostete aber einen zweiten Durchgang mit mehreren hundert Zeichenaufrufen.
      // Im Spiegelbild fehlen Glas und Pflanzen: Unter dem zu 90 % deckenden Boden sind sie nicht zu erkennen,
      // aber jedes Glas löste für das Spiegelbild einen eigenen Vorab-Durchgang der ganzen Szene aus
      // (gemessen auf Ultra: Szene 33 → 19 ms ohne Transmission).
      if (mirrorDirty) {
        mirrorHidden = [];
        group.traverse((o) => {
          const mat = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | THREE.Material[] | undefined;
          if (o.name === 'planters' || o.name === 'room-details' || bays.some((b) => b.exhibit?.root === o) || ((o as THREE.Mesh).isMesh && mat && !Array.isArray(mat) && (mat.transmission > 0 || mat === mats.glass))) mirrorHidden.push(o);
        });
        mirrorDirty = false;
      }
      const was = mirrorHidden.map((o) => o.visible);
      mirrorHidden.forEach((o) => { o.visible = false; });
      try { update.apply(this, args); } finally { mirrorHidden.forEach((o, i) => { o.visible = was[i]; }); }
    };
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
    const m = slab(cw - 0.45 + 0.6, 0.7, ceilLen, wallMat);
    m.position.set(s * ((cw + 0.6 + 0.45) / 2), CEIL_HALL + 0.35, ceilZ);
    add(m);
  }
  // Querbalken über dem Schlitz (rhythmisieren das Licht)
  for (let z = HALL_START_Z - 4; z > HALL_END_Z; z -= 7) {
    const b = slab(0.9, 0.5, 0.35, wallMat);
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
  /** Geschlossene Wandstücke des Gangs (zwischen den Öffnungen), für Holzverkleidung und Pflanzen */
  const piers: { side: 1 | -1; z0: number; z1: number }[] = [];
  for (const side of [-1, 1] as const) {
    const openings = bayZ.filter((b) => b.side === side).map((b) => [b.z - 6, b.z + 6]).sort((a, b) => b[0] - a[0]);
    let cursor = HALL_START_Z;
    const x = side * (cw + 0.3);
    const wallPiece = (z0: number, z1: number, y0: number, y1: number) => {
      if (z0 - z1 < 0.05) return;
      const m = slab(0.6, y1 - y0, z0 - z1, wallMat);
      m.position.set(x, (y0 + y1) / 2, (z0 + z1) / 2);
      add(m);
    };
    for (const [lo, hi] of openings) {
      wallPiece(cursor, hi, 0, CEIL_HALL);
      piers.push({ side, z0: cursor, z1: hi });
      wallPiece(hi, lo, PORTAL_H, CEIL_HALL); // Sturz über der Öffnung
      cursor = lo;
    }
    wallPiece(cursor, HALL_END_Z, 0, CEIL_HALL);
    piers.push({ side, z0: cursor, z1: HALL_END_Z });
  }
  let updateSlats: (viewer: THREE.Vector3) => void = () => undefined;
  // ---------- Leben im Gang: Eichenlamellen an den Wandstücken, davor Pflanzkübel ----------
  {
    // Breite Lamellen mit schmaler Fuge und holzfarbenem Grund: ruhiger als feine Streifen auf Schwarz
    const SLAT_W = 0.16, PITCH = 0.2, SLAT_H = 3.3, Y0 = 0.14;
    const slatGeo = new THREE.BoxGeometry(0.04, SLAT_H, SLAT_W);
    // Schmaler Ausschnitt der Maserung je Lamelle statt der ganzen Textur
    const suv = slatGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < suv.count; i++) suv.setXY(i, suv.getX(i) * 0.1, suv.getY(i) * 1.5);
    const spans = piers.map((w) => ({ ...w, len: w.z0 - w.z1 - 0.5 })).filter((w) => w.len > 0.8);
    const count = spans.reduce((n, w) => n + Math.floor(w.len / PITCH), 0);
    // Jede Lamelle bekommt einen eigenen Ausschnitt der Maserung. Vorher zeigten alle Lamellen denselben Streifen
    // der Textur; ein dunkler Ast darin lag auf jeder Lamelle an derselben Stelle und setzte sich über die Wand zu
    // einem grossen dunklen Bogen zusammen (gemeldet mit Screenshot, wirkte wie Moiré).
    const slatMat = scanMaterial('oak', { roughness: 0.85, normal: 0.7 });
    slatMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        {
          float h1 = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
          float h2 = fract(sin(float(gl_InstanceID) * 78.233 + 1.7) * 24634.6345);
          vec2 jitter = vec2(floor(h1 * 9.0) * 0.1, h2);
          #ifdef USE_MAP
            vMapUv += jitter;
          #endif
          #ifdef USE_NORMALMAP
            vNormalMapUv += jitter;
          #endif
          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv += jitter;
          #endif
        }`);
    };
    slatMat.customProgramCacheKey = () => 'slat-grain';
    const slats = new THREE.InstancedMesh(slatGeo, litByHall(slatMat), count);
    const backs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, SLAT_H, 1), litByHall(new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: 0.9 })), spans.length);
    slats.castShadow = true; slats.receiveShadow = true;
    const m = new THREE.Matrix4(), c = new THREE.Color();
    const spots: PlanterSpot[] = [];
    let k = 0, seed = 5;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    spans.forEach((w, i) => {
      const n = Math.floor(w.len / PITCH), mid = (w.z0 + w.z1) / 2;
      backs.setMatrixAt(i, m.makeScale(1, 1, n * PITCH).setPosition(w.side * (cw - 0.012), Y0 + SLAT_H / 2, mid));
      for (let j = 0; j < n; j++) {
        slats.setMatrixAt(k, m.makeTranslation(w.side * (cw - 0.045), Y0 + SLAT_H / 2, mid + (j - (n - 1) / 2) * PITCH));
        // Leichte Tonunterschiede von Lamelle zu Lamelle
        slats.setColorAt(k++, c.setScalar(0.82 + rnd() * 0.3));
      }
      // Kübel: einer je kurzem Wandstück, an langen Wänden alle vier Meter
      const planters = Math.max(1, Math.floor(w.len / 4));
      for (let j = 0; j < planters; j++) {
        spots.push({ x: w.side * cw, z: mid + (j - (planters - 1) / 2) * 4, ry: -w.side * Math.PI / 2, kind: spots.length % 2 });
      }
    });
    // Stirnwand: zwei schmal bewachsene Tröge flankieren die Vitrine (die ausladende Sorte ragte durch deren Seitenglas)
    for (const sx of [-1, 1]) spots.push({ x: sx * 3.95, z: HALL_END_Z, ry: 0, kind: 1 });
    // Sitzinseln zwischen den Bodenmarken und die Vitrine mit den Fundstücken an der Stirnwand
    spots.push(...ISLANDS, { x: 0, z: HALL_END_Z, ry: 0, kind: 4 });
    // Eichenleiste als oberer Abschluss der Lamellen
    const capMat = scanMaterial('oak', { color: 0xc9b499, roughness: 0.85, normal: 0.7 });
    const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.05, 1), litByHall(capMat), spans.length);
    spans.forEach((w, i) => caps.setMatrixAt(i, m.makeScale(1, 1, Math.floor(w.len / PITCH) * PITCH + 0.04).setPosition(w.side * (cw - 0.05), Y0 + SLAT_H + 0.025, (w.z0 + w.z1) / 2)));
    group.add(slats, backs, caps);

    // Ferne Lamellen flimmern: Ab rund 9 m liegen Lamelle und Fuge auf dem Bildschirm nur noch wenige Pixel
    // auseinander, und jede kleine Kamerabewegung lässt das Streifenmuster springen (Moiré; gemessen in einer
    // Bild-für-Bild-Kamerafahrt: an den Lamellen 44'000 Hell-Dunkel-Sprünge je Million Pixel und Bild, ohne
    // Lamellen 3'300). Darum liegt hinter den Vorderseiten eine Fläche je Wandstück, die Lamellen und Fugen als
    // Streifen zeichnet, und zwar über die Pixelbreite gemittelt (kein Aliasing). Lamellen weiter weg als
    // SLAT_LOD werden ausgeblendet; nahe verdecken die Fläche bis auf die Fugen.
    const SLAT_LOD = 9;
    const panelMat = scanMaterial('oak', { roughness: 0.85, normal: 0.35 });
    panelMat.color.setScalar(0.97);
    panelMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vSlat;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          // Lamellenzähler entlang des Wandstücks: 0 am einen Ende, n am anderen (Breite = n × Teilung)
          vSlat = (position.x + 0.5) * length(instanceMatrix[0].xyz) / ${PITCH.toFixed(3)};`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying float vSlat;
          // Stammfunktion eines Streifens: Lamelle von 0,1 bis 0,9 jeder Teilung
          float slatInt(float x) { return floor(x) * 0.8 + clamp(fract(x) - 0.1, 0.0, 0.8); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          float wS = max(fwidth(vSlat), 1e-4);
          float slatMask = (slatInt(vSlat + 0.5 * wS) - slatInt(vSlat - 0.5 * wS)) / wS;
          diffuseColor.rgb *= mix(0.45, 1.35, slatMask);`);
    };
    panelMat.customProgramCacheKey = () => 'slat-panel';
    const panels = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, SLAT_H), litByHall(panelMat), spans.length);
    panels.receiveShadow = true;
    spans.forEach((w, i) => {
      const n = Math.floor(w.len / PITCH), mid = (w.z0 + w.z1) / 2;
      // Auf halber Lamellentiefe, zur Gangmitte gedreht; die Breite (x) ist n × Teilung
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -w.side * Math.PI / 2);
      panels.setMatrixAt(i, m.compose(new THREE.Vector3(w.side * (cw - 0.045), Y0 + SLAT_H / 2, mid), q, new THREE.Vector3(n * PITCH, 1, 1)));
    });
    group.add(panels);
    const slatPos: THREE.Vector3[] = [];
    const slatMatrix = new THREE.Matrix4(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let j = 0; j < count; j++) { slats.getMatrixAt(j, slatMatrix); slatPos.push(new THREE.Vector3().setFromMatrixPosition(slatMatrix)); }
    // Begrenzungskugel jetzt mit allen Lamellen festlegen: three.js rechnet sie sonst beim ersten Zeichnen aus den
    // dann sichtbaren aus, und später eingeblendete Lamellen lägen ausserhalb (ganzes Objekt fälschlich weggeschnitten)
    slats.computeBoundingSphere();
    const slatShown = slatPos.map(() => true);
    updateSlats = (viewer) => {
      let changed = false;
      for (let j = 0; j < slatPos.length; j++) {
        const p = slatPos[j];
        const show = Math.hypot(p.x - viewer.x, p.z - viewer.z) < SLAT_LOD;
        if (show === slatShown[j]) continue;
        slatShown[j] = show;
        slats.setMatrixAt(j, show ? slatMatrix.makeTranslation(p.x, p.y, p.z) : hidden);
        changed = true;
      }
      if (changed) slats.instanceMatrix.needsUpdate = true;
    };
    // Tröge abschnittsweise bauen: So zeichnet die Grafikkarte nur die Pflanzen im Blickfeld
    const chunks = new Map<number, PlanterSpot[]>();
    for (const sp of spots) { const key = Math.floor(sp.z / 21); chunks.set(key, [...(chunks.get(key) ?? []), sp]); }
    const lists = [...chunks.values()];
    void Promise.all(HALL_PACKS.map(loadInterior)).then(([base, ...troughs]) => {
      if (!base || troughs.some((d) => !d)) return;
      const decor = buildHallDecor(base, troughs as NonNullable<(typeof troughs)[number]>[],
        lists.map((l) => troughs.map((_, kind) => ({ kind, at: l.filter((sp) => sp.kind === kind).map(spotMatrix) })).filter((q) => q.at.length)), mats);
      group.add(decor.fixed, ...decor.troughs);
      decor.troughs.forEach((g, i) => planterChunks.push({ group: g, z: lists[i].reduce((a, sp) => a + sp.z, 0) / lists[i].length }));
      mirrorDirty = true;
    });

    // Deckenbalken aus Eiche quer über den Gang, im Raster der Räume
    const beamGeo = new THREE.BoxGeometry(cw * 2, 0.32, 0.18);
    const buv = beamGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < buv.count; i++) buv.setXY(i, buv.getX(i) * 5, buv.getY(i) * 0.3);
    const beamZ: number[] = [];
    for (let z = HALL_START_Z - 1.75; z > HALL_END_Z + 1; z -= 3.5) beamZ.push(z);
    const beams = new THREE.InstancedMesh(beamGeo, scanMaterial('oak', { color: 0xc9b499, roughness: 0.85, normal: 0.7 }), beamZ.length);
    beamZ.forEach((z, i) => beams.setMatrixAt(i, m.makeTranslation(0, CEIL_HALL - 0.16, z)));
    beams.castShadow = true; beams.receiveShadow = true;
    // Pendelleuchten: warme Glaskugeln an dünnen Stäben, je zwei pro Raumachse
    const DROP = 2.5;
    const lampZ: number[] = [];
    for (let z = HALL_START_Z - 17.5; z > HALL_END_Z + 2; z -= 7) lampZ.push(z);
    // Die Stäbe sind 1,6 cm dick und werden ab rund 15 m schmaler als ein Pixel: Dann zerfallen sie in Punkte, die
    // bei jeder Kamerabewegung springen. Der Shader verbreitert sie deshalb auf mindestens rund einen Pixel.
    const rodRadius = 0.008;
    const rodView = { value: 1000 };
    const rodMat = mats.blackMetal.clone();
    rodMat.onBeforeCompile = (sh) => {
      sh.uniforms.uViewH = rodView;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uViewH;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          {
            vec4 axis = modelViewMatrix * instanceMatrix * vec4(0.0, transformed.y, 0.0, 1.0);
            // Weltgrösse eines Pixels in dieser Tiefe (Perspektive: 2 · Tiefe / (P[1][1] · Bildhöhe))
            float px = 2.0 * max(-axis.z, 0.01) / (projectionMatrix[1][1] * uViewH);
            transformed.xz *= max(1.0, 0.6 * px / ${rodRadius.toFixed(4)});
          }`);
    };
    rodMat.customProgramCacheKey = () => 'hall-rod';
    const rods = new THREE.InstancedMesh(new THREE.CylinderGeometry(rodRadius, rodRadius, DROP, 6), rodMat, lampZ.length * 2);
    const viewport = new THREE.Vector4();
    rods.onBeforeRender = (renderer) => { rodView.value = Math.max(1, renderer.getCurrentViewport(viewport).w); };
    // Ferne Kugeln werden nur wenige Pixel gross. Sehr hell und kleiner als zwei Pixel treffen sie die Abtastpunkte
    // mal mehr, mal weniger, und der Glanz (Bloom) springt mit. Der Shader hält sie mindestens rund 2,5 Pixel
    // breit und dunkelt sie im gleichen Mass ab, damit die Lichtmenge gleich bleibt.
    const globeRadius = 0.16;
    const globeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.84, 0.6).multiplyScalar(1.5) });
    globeMat.onBeforeCompile = (sh) => {
      sh.uniforms.uViewH = rodView;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uViewH;\nvarying float vGlobeDim;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          {
            vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            float px = 2.0 * max(-c.z, 0.01) / (projectionMatrix[1][1] * uViewH);
            float k = max(1.0, 1.25 * px / ${globeRadius.toFixed(3)});
            transformed *= k;
            vGlobeDim = 1.0 / (k * k);
          }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlobeDim;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vGlobeDim;');
    };
    globeMat.customProgramCacheKey = () => 'hall-globe';
    const globes = new THREE.InstancedMesh(new THREE.SphereGeometry(globeRadius, 20, 14), globeMat, lampZ.length * 2);
    globes.onBeforeRender = rods.onBeforeRender;
    lampZ.forEach((z, i) => [-1, 1].forEach((sx, j) => {
      rods.setMatrixAt(i * 2 + j, m.makeTranslation(sx * 2.7, CEIL_HALL - 0.3 - DROP / 2, z));
      globes.setMatrixAt(i * 2 + j, m.makeTranslation(sx * 2.7, CEIL_HALL - 0.3 - DROP - 0.14, z));
    }));
    group.add(beams, rods, globes);
  }
  // Stirnwand am Ende mit grosser Gravur
  const endWall = slab(cw * 2 + 1.2, CEIL_HALL, 0.8, wallMat);
  endWall.position.set(0, CEIL_HALL / 2, HALL_END_Z - 0.4);
  add(endWall);
  const endText = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), engraving([
    { text: 'NEXUS', font: '600 420px "IBM Plex Sans"', y: 370, color: 'rgba(18,18,18,0.92)' },
    { text: 'ELF PROJEKTE · EINE AUSSTELLUNG', font: '600 74px "IBM Plex Sans"', y: 478, color: 'rgba(24,24,24,0.86)', tracking: 8 }
  ], 9, 2.2, 230));
  // Die Gravur steht linksbündig auf ihrer Fläche; so sitzt sie mittig über der Vitrine und frei von den Wandlampen
  endText.position.set(1.2, 3.6, HALL_END_Z + 0.02);
  group.add(endText);
  // Beschriftung der Vitrine: Nummer und Projekt unter jedem Fundstück (Masse wie VITRINE in modelle/raeume/inseln.mjs)
  const labels = new THREE.Mesh(new THREE.PlaneGeometry(5.3, 0.13), showcaseLabels(projects));
  labels.position.set(0, 0.745, HALL_END_Z + 0.08 + 0.62 + 0.0145);
  labels.name = 'showcase-labels';
  group.add(labels);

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
  // Portal mit Laibung aus schwarzem Metall und warmem Lichtband im Sturz
  {
    const portalH = CEIL_HALL + 0.7 - 2.6;
    const inner = 3.3;
    for (const sgn of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.14, portalH, 0.92), mats.blackMetal);
      jamb.position.set(sgn * (inner - 0.07), portalH / 2, facadeZ);
      jamb.castShadow = true;
      group.add(jamb);
    }
    const head = new THREE.Mesh(new THREE.BoxGeometry(inner * 2, 0.14, 0.92), mats.blackMetal);
    head.position.set(0, portalH - 0.07, facadeZ);
    group.add(head);
    const glowLine = new THREE.Mesh(new THREE.BoxGeometry(inner * 2 - 0.4, 0.02, 0.04), threshold);
    glowLine.position.set(0, portalH - 0.15, facadeZ + 0.3);
    group.add(glowLine);
    // Attika: Abdeckung aus Metall und Schattenfuge darunter
    const coping = new THREE.Mesh(new THREE.BoxGeometry(36.6, 0.12, 1.02), mats.blackMetal);
    coping.position.set(0, CEIL_HALL + 0.76, facadeZ);
    group.add(coping);
    const reveal = new THREE.Mesh(new THREE.BoxGeometry(36.4, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: 0x050506 }));
    reveal.position.set(0, CEIL_HALL + 0.32, facadeZ + 0.411);
    group.add(reveal);
  }

  // Eingangsschild statt Gravur: gleiche Sprache wie die Raumschilder
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.4), entrancePlaque(projects.length));
  plaque.position.set(-11.4, 6.6, facadeZ + 0.41);
  group.add(plaque);

  // ---------- Vorplatz: Wasserbecken mit Steg, Himmel, Wandstrahler ----------
  group.add(createSky());
  const poolZ0 = facadeZ + 0.4, poolZ1 = 30, poolX = 17.4, pathW = 3.6, rimH = 0.26;
  const pool = new THREE.Group();
  pool.name = 'forecourt';
  const addP = (m: THREE.Mesh) => { pool.add(m); fixUV(m); return m; };
  // Steg zum Portal
  const path = slab(pathW, rimH, poolZ1 - poolZ0, mats.concreteDark);
  path.position.set(0, rimH / 2, (poolZ0 + poolZ1) / 2);
  // Ränder des Beckens
  const front = slab(poolX * 2, rimH, 0.5, mats.concreteDark);
  front.position.set(0, rimH / 2, poolZ1 + 0.25);
  const sideL = slab(0.5, rimH, poolZ1 - poolZ0, mats.concreteDark);
  sideL.position.set(-poolX - 0.25, rimH / 2, (poolZ0 + poolZ1) / 2);
  const sideR = sideL.clone();
  sideR.position.x = poolX + 0.25;
  // Wasser: dunkel und glänzend, leicht bewegt; ab Stufe Hoch scheint die Bodenspiegelung durch
  const water = new THREE.MeshPhysicalMaterial({
    // Fast deckend: Darunter liegt jetzt Steinboden; bei 0,72 schien er braun durch und das Wasser wirkte wie Holz
    color: 0x0a1418, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.9,
    envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.08,
    normalMap: mats.floor.normalMap ? mats.floor.normalMap.clone() : null, normalScale: new THREE.Vector2(0.25, 0.25)
  });
  if (water.normalMap) { water.normalMap.wrapS = water.normalMap.wrapT = THREE.RepeatWrapping; water.normalMap.repeat.set(3, 2); water.normalMap.needsUpdate = true; }
  for (const sgn of [-1, 1]) {
    const w = (poolX - pathW / 2);
    const surf = new THREE.Mesh(new THREE.PlaneGeometry(w, poolZ1 - poolZ0), water);
    surf.rotation.x = -Math.PI / 2;
    surf.position.set(sgn * (pathW / 2 + w / 2), rimH - 0.08, (poolZ0 + poolZ1) / 2);
    surf.receiveShadow = true;
    pool.add(surf);
  }
  [path, front, sideL, sideR].forEach(addP);
  // Lichtleisten im Steg
  for (const sgn of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, poolZ1 - poolZ0 - 0.6), threshold);
    line.position.set(sgn * (pathW / 2 - 0.18), rimH + 0.006, (poolZ0 + poolZ1) / 2);
    pool.add(line);
  }
  group.add(pool);
  // ---------- Garten vor dem Eingang: Boden, Hecke und Bäume statt leerem Horizont ----------
  {
    const garden = new THREE.Group();
    garden.name = 'garden';
    // Dunkler Steinboden rund ums Becken, bis an den Horizontnebel
    const groundMat = mats.concreteDark;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 70), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.01, facadeZ + 35);
    ground.receiveShadow = true;
    fixUV(ground);
    garden.add(ground);
    // Rasenstreifen hinter dem Becken
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x3f4f2c, roughness: 0.95 });
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(80, 18), lawnMat);
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(0, 0.005, poolZ1 + 10);
    lawn.receiveShadow = true;
    garden.add(lawn);
    // Geschnittene Hecke mit Lücke für den Steg, leicht unregelmässig
    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x2e3d22, roughness: 1 });
    const hedgeParts: THREE.BufferGeometry[] = [];
    for (const sgn of [-1, 1]) {
      for (let x = pathW / 2 + 1.2; x < 38; x += 2.4) {
        const h = 1.25 + ((x * 7.3) % 1) * 0.25;
        hedgeParts.push(new THREE.BoxGeometry(2.36, h, 1.3).translate(sgn * (x + 1.2), h / 2, poolZ1 + 3));
      }
    }
    const hedge = new THREE.Mesh(mergeGeometries(hedgeParts), hedgeMat);
    hedge.castShadow = hedge.receiveShadow = true;
    garden.add(hedge);
    // Bäume: Stamm mit Ästen, dunkler Kern je Krone und darüber einzelne Blätter (ein Bauteil für alle)
    const trunks: THREE.BufferGeometry[] = [], cores: THREE.BufferGeometry[] = [], leaves: THREE.Matrix4[] = [];
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const leafQ = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1), dir = new THREE.Vector3();
    const leafAt = (p: THREE.Vector3, size: number) => {
      // Blätter schauen nach aussen, leicht verdreht: so zeichnet das Licht die Krone rund
      leafQ.setFromUnitVectors(up, dir.add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.2, rnd() - 0.5)).normalize());
      leaves.push(new THREE.Matrix4().compose(p, leafQ, new THREE.Vector3(size, size * (0.7 + rnd() * 0.6), size)));
    };
    const treeSpots: [number, number, number][] = [[-22, 38, 1.1], [-13, 44, 0.9], [-6, 40, 1.2], [7, 42, 1.0], [15, 37, 1.15], [24, 45, 1.0], [-30, 48, 1.3], [31, 50, 1.2], [0, 52, 1.4]];
    for (const [x, z, k] of treeSpots) {
      trunks.push(new THREE.CylinderGeometry(0.11 * k, 0.22 * k, 3.6 * k, 10).translate(x, 1.8 * k, z));
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4 + x, w = i ? 1.15 * k : 0, r = (i ? 0.95 + rnd() * 0.35 : 1.45) * k;
        const c = new THREE.Vector3(x + Math.cos(a) * w, (4.1 + (i ? rnd() * 1.7 : 0.9)) * k, z + Math.sin(a) * w);
        cores.push(new THREE.IcosahedronGeometry(r * 0.86, 2).translate(c.x, c.y, c.z));
        if (i) trunks.push(new THREE.CylinderGeometry(0.03 * k, 0.07 * k, 1.7 * k, 6).translate(0, 0.85 * k, 0).rotateZ(-0.75).rotateY(-a).translate(x, 2.7 * k, z));
        for (let j = 0; j < 95; j++) {
          dir.set(rnd() - 0.5, rnd() - 0.42, rnd() - 0.5).normalize();
          leafAt(c.clone().addScaledVector(dir, r * (0.84 + rnd() * 0.2)), (0.2 + rnd() * 0.14) * k);
        }
      }
    }
    for (const sgn of [-1, 1]) for (let i = 0; i < 1100; i++) {
      const front = rnd() < 0.6, u = pathW / 2 + 1.2 + rnd() * rnd() * 34;
      dir.set(0, front ? 0 : 1, front ? -1 : 0);
      leafAt(new THREE.Vector3(sgn * u, front ? 0.1 + rnd() * 1.25 : 1.36, poolZ1 + (front ? 2.33 : 2.4 + rnd() * 1.2)), 0.11 + rnd() * 0.07);
    }
    const trunk = new THREE.Mesh(mergeGeometries(trunks), new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.9 }));
    const crown = new THREE.Mesh(mergeGeometries(cores), new THREE.MeshStandardMaterial({ color: 0x3a5028, roughness: 1 }));
    const leafGeo = new THREE.CircleGeometry(1, 6).scale(0.55, 1, 1);
    const foliage = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }), leaves.length);
    const tint = new THREE.Color();
    leaves.forEach((m, i) => { foliage.setMatrixAt(i, m); foliage.setColorAt(i, tint.setHSL(0.235 + rnd() * 0.05, 0.36 + rnd() * 0.12, 0.17 + rnd() * 0.1)); });
    trunk.castShadow = crown.castShadow = true;
    garden.add(foliage);
    garden.add(trunk, crown);
    group.add(garden);
  }
  // Wandstrahler auf die Fassade: Leuchtkörper am Boden, Lichtkegel als additiver Verlauf
  const washMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.78, 0.55), map: washTexture(), transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false });
  const fixtureMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.85, 0.6).multiplyScalar(2.2) });
  for (const x of [-16.2, -13.2, -10.2, -7.2, 7.2, 10.2, 13.2, 16.2]) {
    const wash = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 7.5), washMat);
    wash.position.set(x, 3.75 + rimH, facadeZ + 0.42);
    wash.renderOrder = 5;
    group.add(wash);
    const fx = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.12), fixtureMat);
    fx.position.set(x, rimH + 0.03, facadeZ + 0.55);
    group.add(fx);
  }
  const waterNormal = water.normalMap;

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
    // Seitenwände und vordere Deckenplatte beginnen erst hinter der Hallenwand (0,6 m dick). Vorher lagen ihre
    // Stirnflächen genau in der Innenfläche der Hallenwand: zwei Flächen in derselben Ebene, die Tiefe entschied
    // je Pixel zufällig (z-fighting). Das zeigte sich als helle, senkrechte Striche, die beim Bewegen flackerten.
    const WALL_T = 0.6;
    for (const s of [-1, 1]) {
      const sw = bAdd(slab(1, CEIL_BAY + 0.6, D - WALL_T, mats.concrete));
      sw.position.set(s * 6.5, (CEIL_BAY + 0.6) / 2, -(D + WALL_T) / 2);
    }
    // Decke mit Oberlicht quer zum Raum
    const slitZ = -4.8, slitW = 1.1, slitL = 8.6;
    const frontDepth = -(slitZ + slitW / 2);
    const front = bAdd(slab(14, 0.6, frontDepth - WALL_T, mats.concrete));
    front.position.set(0, CEIL_BAY + 0.3, -(frontDepth + WALL_T) / 2);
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

    // Wandgravur: Nummer und Raumname an der Rückwand
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.6), engraving([
      { text: p.index, font: '600 220px "IBM Plex Sans"', y: 176, color: '#fff' },
      { text: p.room.toUpperCase(), font: '600 58px "IBM Plex Sans"', y: 258, color: '#fff', tracking: 6 }
    ], 6, 1.6, 180));
    // Weiss gezeichnet und eingefärbt: dunkel auf dem hellen Putz, in der eingerichteten Wand passend zum Raum
    plate.material.color.set(0x161616);
    // Nicht höher: Bei 5,4 m schnitt die Ausgangskamera die Ziffer in mehreren Räumen am oberen Bildrand ab
    plate.position.set(-2.6, 4.75, -D + 0.01);
    bay.add(plate);

    // Schild über der Öffnung und Lichtschwelle am Boden: macht die Räume vom Gang aus lesbar
    const theme = themeFor(p.id);
    const themeColor = new THREE.Color(theme.color);
    const themeHex = `#${themeColor.getHexString()}`;
    const signMat = roomSign(p, projects.length, themeHex);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.0), signMat);
    sign.position.set(0, PORTAL_H + 0.95, 0.03);
    bay.add(sign);
    // Lichtschwelle in der Leitfarbe des Raums: Der Gang zeigt so die Abfolge der Projekte
    const sillMat = threshold.clone();
    const sillColor = themeColor.clone().multiplyScalar(1.7);
    sillMat.color.copy(sillColor);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.012, 0.05), sillMat);
    highlights.push({ sign: signMat, sill: sillMat, base: sillColor, level: 0 });
    // Bodenmarke im Gang vor dem Raum (der farbige Schein auf dem Boden steckt im vorberechneten Licht)
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.09), new THREE.MeshBasicMaterial({ map: floorMark(p, themeHex), transparent: true, opacity: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    // Flach auf dem Boden und in Laufrichtung lesbar (vom Eingang her kommend)
    mark.rotation.set(-Math.PI / 2, 0, side === -1 ? -Math.PI / 2 : Math.PI / 2);
    // Endet 15 cm vor dem Läufer (x = ±0,95): Vorher lag die Marke 25 cm weit auf seiner Bordüre
    mark.position.set(0, 0.007, 2.15);
    mark.renderOrder = 4;
    bay.add(mark);
    sill.position.set(0, 0.02, -0.1);
    bay.add(sill);

    // Türrahmen aus Eiche: Futter in der Wandöffnung und Bekleidung zum Gang, als ein Bauteil je Raum
    {
      const T = 0.07, LINING = 0.74, CASE = 0.24;
      const part = (w: number, h: number, d: number, x: number, y: number, z: number) => worldUV(new THREE.BoxGeometry(w, h, d), 1.3, w > h).translate(x, y, z);
      const frame = new THREE.Mesh(mergeGeometries([
        part(T, PORTAL_H, LINING, -6 + T / 2, PORTAL_H / 2, -0.3),
        part(T, PORTAL_H, LINING, 6 - T / 2, PORTAL_H / 2, -0.3),
        part(12, T, LINING, 0, PORTAL_H - T / 2, -0.3),
        part(CASE, PORTAL_H + CASE, 0.05, -6 - CASE / 2 + T, (PORTAL_H + CASE) / 2, 0.045),
        part(CASE, PORTAL_H + CASE, 0.05, 6 + CASE / 2 - T, (PORTAL_H + CASE) / 2, 0.045),
        part(12 + 2 * (CASE - T), CASE, 0.05, 0, PORTAL_H + CASE / 2 - T, 0.045)
      ]), portalMat);
      frame.castShadow = frame.receiveShadow = true;
      bay.add(frame);
      // Schwelle: dunkle Eichenbohle über die ganze Wandstärke, trennt Hallenboden und Raumbelag sauber
      const step = new THREE.Mesh(worldUV(new THREE.BoxGeometry(12 - 2 * T, 0.014, 0.7), 1.3, true), thresholdMat);
      step.position.set(0, 0.007, -0.3);
      step.receiveShadow = true;
      bay.add(step);
    }

    // Ausleger-Schild am hinteren Türpfosten: steht quer in den Gang und ist schon von weitem lesbar
    {
      const bladeMat = new THREE.MeshBasicMaterial({ map: bladeSign(p, themeHex), toneMapped: false, color: new THREE.Color(0.86, 0.86, 0.86) });
      const blade = new THREE.Group();
      // 8 mm vor dem Träger: Bei 1 mm schimmerte er aus 30 m Abstand durch und verschluckte die halbe Schrift
      blade.add(new THREE.Mesh(mergeGeometries([1, -1].map((f) => new THREE.PlaneGeometry(1.5, 0.72).rotateY(f * Math.PI / 2).translate(f * 0.023, 0, 0))), bladeMat));
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.74, 1.52), mats.blackMetal);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.3), mats.blackMetal);
      arm.position.set(0, 0.28, -0.9);
      blade.add(body, arm);
      blade.position.set(-side * 6.14, 3.35, 0.96);
      bay.add(blade);
    }

    // Klickfläche in der Öffnung
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(12, PORTAL_H), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(0, PORTAL_H / 2, -0.3);
    hit.userData.bayIndex = i;
    bay.add(hit);

    // Fernbild in der Türöffnung. Ferne Räume zeichnen ihren Inhalt aus Kostengründen nicht; er erschien früher
    // schlagartig (gemessen: bis 6'500 geänderte Pixel in einem Bild bei 678 × 599). Bis dahin zeigt die Öffnung ein
    // vorab gezeichnetes Bild des Raums (modelle/raeume/fernbild.cjs) und löst sich beim Näherkommen stetig auf.
    const veilGeo = new THREE.PlaneGeometry(12 - 0.14, PORTAL_H - 0.07), vuv = veilGeo.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < vuv.count; k++) vuv.setXY(k, (i % 3 + 0.004 + vuv.getX(k) * 0.992) / 3, 1 - (Math.floor(i / 3) + 0.008 + (1 - vuv.getY(k)) * 0.984) / 4);
    const veil = new THREE.Mesh(veilGeo, new THREE.MeshBasicMaterial({ map: farMap, color: new THREE.Color().setScalar(FAR_RANGE), transparent: true, opacity: 0, depthWrite: false }));
    veil.position.set(0, (PORTAL_H - 0.07) / 2, -0.66);
    veil.visible = false;
    veil.renderOrder = 5;
    veil.raycast = () => undefined;
    bay.add(veil);

    const shell = bay.children.filter((o) => o !== veil && o.position.z < -0.7);

    bay.updateMatrixWorld(true);
    for (const m of local) fixUV(m);

    // Platzhalterwerte, bis der Raum gebaut ist
    const toWorld = (v: THREE.Vector3) => bay.localToWorld(v.clone());
    bays.push({
      project: p, exhibit: null, details: null, group: bay, side, z, hit, veil, shell, plate,
      worldFocus: toWorld(new THREE.Vector3(0, 1.6, -6.5)),
      worldView: toWorld(new THREE.Vector3(0, 2.4, 1.6)),
      worldLight: { pos: toWorld(new THREE.Vector3(0, 6.9, -4)), target: toWorld(new THREE.Vector3(0, 1.5, -6)) },
      doorstep: new THREE.Vector3(side * 1.2, 1.75, z)
    });
  });

  // Feste Teile mit gleichem Material zusammenlegen: Wandstücke, Stürze, Türrahmen, Schwellen und Schildträger aller
  // elf Räume brauchten einzeln rund 90 Zeichenaufrufe je Bild, zusammengelegt sind es sechs. Die Wände der Räume
  // (`shell`) bleiben einzeln, weil sie je Raum ein- und ausgeblendet werden.
  mergeStatic(group, new Set([wallMat, portalMat, thresholdMat, mats.blackMetal, mats.concrete]), new Set(bays.flatMap((b) => b.shell)));

  // Korridor-Lichtschächte unter dem Schlitz
  for (let z = HALL_START_Z - 7; z > HALL_END_Z + 3; z -= 14) {
    const m = createShaftMaterial(0xfff4e6, 0.035);
    shafts.push(m);
    const geo = new THREE.CylinderGeometry(0.6, 0.95, CEIL_HALL, 4, 1, true);
    geo.rotateY(Math.PI / 4);
    const s = new THREE.Mesh(geo, m);
    s.scale.set(0.9, 1, 13.5 / 1.3);
    s.position.set(0, CEIL_HALL / 2, z);
    s.userData.shaft = true;
    group.add(s);
  }

  // ---------- Licht ----------
  const sun = new THREE.DirectionalLight(0xfff0dd, 4.2);
  sun.position.set(0, 30, 3);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const sc = sun.shadow.camera;
  sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 60;
  group.add(sun, sun.target);

  const hemi = new THREE.HemisphereLight(0xfff1dc, 0x4a3f34, 0.6);
  group.add(hemi);

  // Staub
  let dust = createDust(settings.particles, new THREE.Box3(new THREE.Vector3(-14, 0, HALL_END_Z), new THREE.Vector3(14, 8, HALL_START_Z)));
  group.add(dust);

  // Sonne fast senkrecht über dem Oberlicht: Das Licht fällt gerade in den Gang
  const sunOffset = new THREE.Vector3(0, 30, 3);
  // Achsen der Schattenkarte (quer zur Lichtrichtung), für das Einrasten auf Texel
  const shadowRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sunOffset).normalize();
  const shadowUp = new THREE.Vector3().crossVectors(sunOffset, shadowRight).normalize();

  const hall: Hall = {
    group,
    bays,
    sun,
    attach(index, ex, toast, prepare) {
      mirrorDirty = true;
      const b = bays[index];
      b.exhibit = ex;
      b.group.add(ex.root);
      b.details = dressRoom(b.group, b.project, ex, mats, b.plate, anisotropy, toast, prepare);
      b.group.updateMatrixWorld(true);
      const toWorld = (v: THREE.Vector3) => b.group.localToWorld(v.clone());
      b.worldFocus.copy(toWorld(ex.focus));
      b.worldView.copy(toWorld(ex.view));
      b.worldLight.pos.copy(toWorld(ex.light.pos));
      b.worldLight.target.copy(toWorld(ex.light.target));
    },
    setNear(i) { nearIndex = i; },
    beginFrame() { frameId++; },
    suspendMirror(on) { mirrorSuspended = on; },
    muteMirror(on) { mirrorMuted = on; },
    mirrorSize() { if (!mirror) return null; const rt = mirror.getRenderTarget(); return [rt.width, rt.height]; },
    resizeMirror() {
      if (!mirror) return;
      const w = Math.min(1280, Math.round(window.innerWidth * 0.5)), h = Math.min(720, Math.round(window.innerHeight * 0.5));
      const rt = mirror.getRenderTarget();
      if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    },
    update(dt, t, focus, viewer) {
      if (viewer) updateSlats(viewer);
      for (const s of shafts) s.uniforms.uTime.value = t;
      // Ferne Pflanzen im Gang nicht zeichnen: Sie liegen im Blickfeld, sind aber nur wenige Pixel gross.
      // Statt hart umzuschalten, wachsen sie zwischen 46 und 37 m Abstand aus der Erde; die Kübel selbst
      // (zwei Zeichenaufrufe je Abschnitt) bleiben immer stehen. Vorher erschien ein ganzer Abschnitt in einem Bild.
      for (const c of planterChunks) setPlantGrowth(c.group, plantGrowthAt(Math.abs(c.z - focus.z)));
      // Nächster Raum: Schild und Schwelle sanft heller
      highlights.forEach((h, i) => {
        const target = i === nearIndex ? 1 : 0;
        if (Math.abs(h.level - target) < 0.002) return;
        h.level += (target - h.level) * (1 - Math.exp(-6 * dt));
        h.sign.emissiveIntensity = 0.55 + h.level * 0.6;
        h.sill.color.copy(h.base).multiplyScalar(1 + h.level * 1.6);
      });
      if (waterNormal) waterNormal.offset.set(t * 0.004, t * 0.0025);
      (dust.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      // Schattenkamera folgt dem Geschehen, damit die Auflösung dort bleibt
      // Schattenkarte nur in ganzen Texeln verschieben: sonst flimmern die Schattenkanten bei jeder Kamerabewegung
      const texel = (sc.right - sc.left) / sun.shadow.mapSize.x;
      const u = Math.round(focus.dot(shadowRight) / texel) * texel;
      const v = Math.round(focus.dot(shadowUp) / texel) * texel;
      sun.target.position.set(0, 0, 0).addScaledVector(shadowRight, u).addScaledVector(shadowUp, v);
      sun.position.copy(sun.target.position).add(sunOffset);
    },
    applyTier(s) {
      mirrorDirty = true;
      sun.castShadow = s.shadows;
      sun.intensity = s.shadows ? 4.2 : 0.9;
      hemi.intensity = s.shadows ? 0.6 : 0.7;
      sun.shadow.mapSize.set(s.shadowMapSize, s.shadowMapSize);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null as unknown as THREE.WebGLRenderTarget; }
      group.traverse((o) => { if (o.userData.shaft) o.visible = s.hallShafts; });
      if (s.reflections && !mirror) {
        mirror = makeMirror();
        group.add(mirror);
        floorMat.transparent = true;
        // Holzboden deckt 90 %: Die Spiegelung bleibt ein Glanz (Leuchten, Balken), kein Spiegel
        floorMat.opacity = 0.9;
        floorMat.needsUpdate = true;
      } else if (!s.reflections && mirror) {
        group.remove(mirror);
        mirror.dispose();
        mirror = null;
        floorMat.transparent = false;
        floorMat.opacity = 1;
        floorMat.needsUpdate = true;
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

/**
 * Legt unbewegte Netze unter `root` je Material und Schattenverhalten zu einem Netz zusammen.
 * @param materials nur Netze mit diesen Materialien @param keep diese Objekte samt Inhalt unangetastet lassen
 */
function mergeStatic(root: THREE.Group, materials: ReadonlySet<THREE.Material>, keep: ReadonlySet<THREE.Object3D>): void {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert(), lots = new Map<string, THREE.Mesh[]>();
  const visit = (o: THREE.Object3D) => {
    if (keep.has(o) || !o.visible) return;
    const m = o as THREE.Mesh;
    if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !o.children.length && materials.has(m.material as THREE.Material)) {
      const key = `${(m.material as THREE.Material).uuid}|${m.castShadow}|${m.receiveShadow}`;
      lots.set(key, [...(lots.get(key) ?? []), m]);
    }
    o.children.forEach(visit);
  };
  visit(root);
  for (const list of lots.values()) {
    if (list.length < 2) continue;
    const geo = mergeGeometries(list.map((m) => m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, m.matrixWorld))));
    if (!geo) continue;
    const one = new THREE.Mesh(geo, list[0].material);
    one.name = 'static';
    one.castShadow = list[0].castShadow;
    one.receiveShadow = list[0].receiveShadow;
    for (const m of list) { m.removeFromParent(); m.geometry.dispose(); }
    root.add(one);
  }
}

/** Punktgrösse des Staubs an den aktuellen Pixelfaktor anpassen */
export function setDustPixelRatio(hall: Hall, pr: number) {
  hall.group.traverse((o) => {
    const m = (o as THREE.Points).material as THREE.ShaderMaterial | undefined;
    if ((o as THREE.Points).isPoints && m?.uniforms?.uPixel) m.uniforms.uPixel.value = pr;
  });
}
