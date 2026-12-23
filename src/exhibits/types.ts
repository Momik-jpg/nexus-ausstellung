import type * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Materials } from '../world/materials';
import type { TierSettings } from '../core/quality';

export interface ExhibitEnv {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  mats: Materials;
  settings: () => TierSettings;
  /** «Bewegung reduzieren»: Zierbewegungen wie Kerzenflackern stehen dann still */
  reducedMotion: () => boolean;
  /** Zeigt eine kurze Meldung in der Oberfläche */
  toast: (msg: string) => void;
  /** Setzt die Kamera im aktiven Raum auf die Ausgangsansicht zurück */
  resetView: () => void;
  /**
   * Übersetzt die Shader eines nachträglich geladenen Teils im Hintergrund und reiht seine Texturen zum Hochladen ein.
   * Das Teil erst danach einblenden: Sonst übersetzt der Treiber blockierend in dem Bild, in dem es zum ersten Mal erscheint
   * (gemessen am UMR-Modell auf Stufe Hoch: drei Programme zu je rund 0,8 s).
   */
  prepare: (object: THREE.Object3D) => Promise<void>;
  /**
   * Fester Lichtsatz der Szene. Räume legen keine eigenen Lichter an: Jedes Licht, das dazukommt, wegfällt oder
   * seine Schatten umschaltet, zwingt three.js, die Shader aller beleuchteten Materialien neu zu übersetzen
   * (gemessen: 82 Programme, rund 54 s Blockade beim Gang durch die Halle). Die Lichter hängen direkt in der Szene
   * und rechnen in Weltkoordinaten; `claim` meldet, zu welchem Raum ein Licht gehört, damit es ausgeht, wenn der
   * Raum nicht gezeichnet wird.
   */
  stage: {
    point: THREE.PointLight;
    spot: THREE.SpotLight;
    claim(light: THREE.Light, owner: THREE.Object3D): void;
  };
}

export interface BayLight {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  color: THREE.ColorRepresentation;
  intensity: number;
  angle: number;
}

/**
 * Ein Ausstellungsraum. Lokales Koordinatensystem: Boden y = 0, die Öffnung zur Halle zeigt nach +Z,
 * der Raum reicht von z = 0 bis z = -10.5 und von x = -6 bis x = 6.
 */
export interface Exhibit {
  readonly project: Project;
  readonly root: THREE.Group;
  /** Punkt, um den die Kamera im Raum kreist (lokal) */
  readonly focus: THREE.Vector3;
  /** Kameraposition beim Betreten (lokal) */
  readonly view: THREE.Vector3;
  /** Fester Standort der Infotafel (x, z), wenn die automatische Suche eine schlechte Stelle fände */
  readonly stele?: readonly [number, number];
  /** Hauptlicht des Raums (lokal), wird aus einem Lichtpool bedient */
  readonly light: BayLight;
  /** Dunkler Raum: kein Oberlicht */
  readonly dark?: boolean;
  /** Tönung der Wand-Beschriftung und Akzente */
  readonly accent: string;
  update(dt: number, t: number, active: boolean): void;
  /** Baut die Bedienelemente der Demo in das Panel */
  buildControls(host: HTMLElement): void;
  onEnter?(): void;
  onLeave?(): void;
  /** Zeiger im aktiven Raum. true = Ereignis verbraucht (Kamera dreht dann nicht) */
  pointer?(ray: THREE.Raycaster, type: 'down' | 'move' | 'up'): boolean;
  /** Liegt unter dem Zeiger etwas, das sich bedienen lässt? Steuert den Mauszeiger */
  hover?(ray: THREE.Raycaster): boolean;
  /** Kurzer Hinweis, was sich direkt am Objekt bedienen lässt */
  readonly tap?: string;
  key?(e: KeyboardEvent, down: boolean): boolean;
  setTier?(s: TierSettings): void;
  /** Stellt die Demo auf eine benannte Stelle ein (Direktlink aus der Projektansicht); unbekannte Schlüssel ignorieren */
  showPoint?(key: string): void;
}
