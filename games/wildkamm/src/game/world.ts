// Die Insel als Three.js-Szene im Blockstil: Gelände aus Blocksäulen (1 m), Wasser, Himmel, Licht,
// Bäume, Felsen und Pflanzen aus Blöcken, Pyramiden und Ruinen als Teil des Geländes.
import * as THREE from 'three';
import { heightField, generateNodes, sites, mountainPaths, AREA_SCALE, WORLD_SIZE, WATER_LEVEL, type ResourceNode, type NodeKind, type MountainPath } from '../logic/terrain.ts';
import { landmarkBoxes, landmarkColumns, landmarkSolids, type LandmarkBox } from '../logic/landmarks.ts';
import { fbm, rng } from '../logic/rng.ts';
import { sunElevation } from '../logic/survival.ts';
import { tex } from './pixels.ts';
import { VoxBuilder, blockProp, PROP_RADIUS, TREE_VARIANTS, windTime } from './blockprops.ts';
import { windStrength } from './wind.ts';
import { Atmosphere } from './atmosphere.ts';

const SIZE = WORLD_SIZE;
const HALF = SIZE / 2;
/** Kantenlänge eines Gelände-Stücks (eigenes Mesh, fern ausgeblendet) */
const CHUNK = 64;
const FLOOR = -16;
/** Feiner Boden in Spielernähe: Blöcke von 0,25 m (Kante und Höhe) */
const FQ = 4;
/** Feine Stücke: 32 m Kante (128 × 128 feine Säulen) */
const FN = 128;
/** Bis zu diesem Abstand vom Spieler wird ein Gelände-Stück fein gebaut (m) */
const FINE_R = 44;
/** Texturkacheln pro Meter auf feinem Boden */
const FK = 2;
/** Bis hierhin zeigen Bäume ihr feines Modell */
const NEAR = 55;

/** Blockarten des Geländes */
const BLOCKS = ['', 'gras', 'gras2', 'sand', 'stein', 'schnee', 'erde', 'kies', 'kalk', 'glyphe', 'rot', 'inka', 'feld'] as const;
type Block = (typeof BLOCKS)[number];
const B = Object.fromEntries(BLOCKS.map((b, i) => [b, i])) as Record<Block, number>;
/** Textur oben, an der Seite des obersten Blocks und darunter */
const FACES: Record<Block, [string, string, string]> = {
  '': ['stein', 'stein', 'stein'],
  gras: ['gras', 'gras_seite', 'erde'],
  gras2: ['gras2', 'gras2_seite', 'erde'],
  sand: ['sand', 'sand', 'sand'],
  stein: ['stein', 'stein', 'stein'],
  schnee: ['schnee', 'schnee_seite', 'stein'],
  erde: ['erde', 'erde', 'erde'],
  kies: ['kies', 'kies', 'kies'],
  kalk: ['kalk', 'kalk', 'kalk'],
  glyphe: ['kalk', 'glyphe', 'kalk'],
  rot: ['rot', 'rot', 'rot'],
  inka: ['inka', 'inka', 'inka'],
  feld: ['feld', 'erde', 'erde']
};

/** Treffer-Punkte je Knotenart (Schläge bis erschöpft) und Nachwachszeit in Sekunden */
export const NODE_HITS: Record<NodeKind, number> = { baum: 6, busch: 2, faser: 1, stein: 5, erz: 6 };
/** Staubfarben je Blockart */
const DUST: Record<string, number[]> = {
  gras: [0x5c9c34, 0x76b446, 0x744e30],
  gras2: [0x356d26, 0x4a8834, 0x664428],
  sand: [0xe2cf94, 0xd8c486, 0xf2e4b6],
  stein: [0x7e7e7a, 0x9a9a95, 0x6f6f6b],
  schnee: [0xffffff, 0xe8eef5, 0xdde4ee],
  erde: [0x744e30, 0x825a38, 0x664428],
  kies: [0x8a8478, 0x6e695f, 0xa49d8e],
  feld: [0x6a4428, 0x5e3c22, 0x6f9a34],
  kalk: [0xd9cca8, 0xcfc09a],
  inka: [0x9a9488, 0x8a8478],
  rot: [0xa8362a, 0x9a2f24],
  glyphe: [0xd9cca8, 0xcfc09a]
};

/** Farben der Splitter je Rohstoff */
const CHIP_COLORS: Record<NodeKind | 'blatt', number[]> = {
  baum: [0x6a4a2c, 0x8a6440, 0xb48c58, 0x4e3620],
  blatt: [0x2f7a2c, 0x3a8c34, 0x4a9a3a, 0x24622a],
  busch: [0x3f6b35, 0x4a7a3e, 0x6a2d92, 0x8a44b2],
  faser: [0x9ab050, 0xd8d0a0, 0x7a9a40],
  stein: [0x7e7e7a, 0x9a9a95, 0x5e5e5a, 0xb4b4ae],
  erz: [0x7e7e7a, 0xc87533, 0xf0b060, 0x5e5e5a]
};
export const NODE_REGROW: Record<NodeKind, number> = { baum: 240, busch: 120, faser: 90, stein: 300, erz: 420 };

export class World {
  readonly scene = new THREE.Scene();
  readonly sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
  readonly hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a4030, 0.9);
  readonly nodes: ResourceNode[];
  /** Serpentinenpfade auf die Gipfel (für Karte und Tests) */
  readonly paths: MountainPath[];
  /** Restliche Schläge pro Knoten; 0 = abgebaut */
  readonly hits: number[];
  /** Sekunden bis zum Nachwachsen pro abgebautem Knoten */
  readonly regrow = new Map<number, number>();
  /** Oberkante jeder Blocksäule (ganze Meter) und ihre Blockart */
  private tops = new Int16Array(SIZE * SIZE);
  private kinds = new Uint8Array(SIZE * SIZE);
  /** Ungerundete Geländehöhe je Säule (für den feinen Boden) und Kennzeichen für Bauwerkssäulen */
  private raw!: Float32Array;
  private lm = new Uint8Array(SIZE * SIZE);
  /** Grobe Gelände-Stücke je Stücknummer und die feinen Stücke, die sie in Spielernähe ersetzen */
  private coarse = new Map<number, THREE.Mesh>();
  private fine = new Map<number, { meshes: (THREE.Mesh | null)[]; ready: number }>();
  private fineJobs: [number, number][] = [];
  /**
   * Rohstoffe je Modellvariante: `mesh` hält alle Lagen (wird nicht gezeichnet), `parts` zeigen davon nur die
   * in Sichtweite: nahe Bäume fein (0,25 m), fernere grob (0,5 m), und nur innerhalb der Schattenkaskaden
   * mit Schatten. Was hinter dem Nebel steht, wird gar nicht gezeichnet; syncLod verteilt sie neu.
   */
  private instanced = new Map<string, { mesh: THREE.InstancedMesh; index: Map<number, number>; parts: { mesh: THREE.InstancedMesh; r: number }[]; ver: number }>();
  /** Sichtweite (Nebelende) und Reichweite der Schattenkaskaden um den Spieler, setzt das Spiel */
  private lodView = 400;
  private lodShadow = 400;
  private lodAt = new THREE.Vector3(1e9, 0, 0);
  /** Modellvariante je Knoten (Kapokbaum, Fruchtbaum, Tanne …) */
  private variant: string[] = [];
  /** Raster für Kollisionen mit Stämmen und Felsen: Zelle → Knoten-IDs */
  private grid = new Map<number, number[]>();
  private radius: number[] = [];
  private stars: THREE.Points;
  private water: THREE.Mesh;
  private waterTex: THREE.Texture;
  private skyColor = new THREE.Color();
  private fog: THREE.Fog;
  /** Kollision der hohlen Bauwerksteile (Tempelhäuser) */
  readonly landmarkBoxes: LandmarkBox[] = [];
  /** Gelände- und Pflanzenstücke, damit ferne ausgeblendet werden */
  private chunks: { obj: THREE.Object3D; cx: number; cz: number }[] = [];
  /** Wackelnde Knoten nach einem Schlag: Restzeit */
  private shaking = new Map<number, number>();
  /** Splitter: kleine Blöcke mit Geschwindigkeit, die herumfliegen und liegen bleiben */
  private chipMesh!: THREE.InstancedMesh;
  private chips: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; life: number; s: number }[] = [];
  private chipNext = 0;
  /** Regen: 0 = trocken, 1 = Gewitter (setzt das Spiel) */
  rain = 0;
  /** 0 = Nacht, 1 = voller Tag (für Ton und Musik) */
  daylight = 1;
  /** Bodennebel 0..1 (Morgendunst und Nebelwetter) */
  mist = 0;
  /** Nebelwetter erzwingen (Tests, Konsole): null = natürlicher Verlauf */
  mistOverride: number | null = null;
  /** Sonne, Schattenkaskaden, Himmel, Wolken, Regen und Blitze */
  readonly atmo: Atmosphere;
  /** Kamera (für Schattenkaskaden und Blitze); setzt das Spiel */
  view: THREE.Camera | null = null;
  private flash = 0;
  private lastSky = performance.now() / 1000;
  private moon!: THREE.Mesh;
  private nextFlash = 6;
  /** Wird bei einem Blitz aufgerufen (Donner) */
  onThunder: ((delay: number) => void) | null = null;
  /** Fallende Bäume */
  private falling: { mesh: THREE.Mesh; axis: THREE.Vector3; t: number; base: THREE.Vector3; landed: boolean; kind: string }[] = [];
  private decorDensity: number;

  constructor(readonly seed: number, decorDensity = 1) {
    this.decorDensity = decorDensity;
    this.fillColumns();

    this.fog = new THREE.Fog(0xa9c4dc, 60, 320);
    this.scene.fog = this.fog;
    this.buildTerrain();
    this.waterTex = tex('wasser').clone();
    this.water = this.buildWater();
    this.scene.add(this.water);
    this.stars = this.buildStars();
    this.scene.add(this.stars);

    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.atmo = new Atmosphere(this.scene, this.sun, (x, z) => this.groundAt(x, z));

    this.paths = mountainPaths(seed);
    this.nodes = generateNodes(seed);
    this.hits = this.nodes.map((n) => NODE_HITS[n.kind]);
    this.buildNodes();
    this.buildLandmarks();
    this.buildDecor();
    this.buildChips();
    // Eckiger Mond aus Blöcken, gegenüber der Sonne
    this.moon = new THREE.Mesh(new THREE.BoxGeometry(34, 34, 2), new THREE.MeshBasicMaterial({ map: tex('schnee'), color: 0xdfe8ff, fog: false, transparent: true }));
    this.moon.renderOrder = -1;
    this.scene.add(this.moon);
  }

  private col(i: number, j: number): number {
    return j * SIZE + i;
  }

  /** Höhe und Blockart jeder Säule aus dem Gelände, dann Pyramiden und Ruinen hineinsetzen */
  private fillColumns(): void {
    // Schnelles Höhenfeld (2-m-Raster, weich verbunden) statt heightAt für jede der Millionen Säulen;
    // das Feld wird direkt übernommen statt kopiert (spart bei 3 km Insel rund 38 MB)
    const field = heightField(this.seed, SIZE);
    const raw = (this.raw = field.h);
    for (let j = 0; j < SIZE; j++)
      for (let i = 0; i < SIZE; i++) {
        const k = this.col(i, j);
        const h = raw[k];
        const top = Math.max(FLOOR, Math.round(h));
        this.tops[k] = top;
        const x = i - HALF + 0.5;
        const z = j - HALF + 0.5;
        const hx = raw[this.col(Math.min(SIZE - 1, i + 1), j)] - raw[this.col(Math.max(0, i - 1), j)];
        const hz = raw[this.col(i, Math.min(SIZE - 1, j + 1))] - raw[this.col(i, Math.max(0, j - 1))];
        const slope = Math.hypot(hx, hz) / 2;
        let b: Block;
        if (top <= 0) b = h < -5 ? 'kies' : 'sand';
        else if (h < 1.6) b = 'sand';
        else if (field.path[k] === 2) b = h > 34 ? 'kies' : 'erde';
        else if (h + (fbm(x * 0.1, z * 0.1, this.seed + 5, 2) - 0.5) * 8 > 64) b = 'schnee';
        else if (h > 34 || slope > 0.85) b = 'stein';
        else if (field.terrace[k] > 0.6) b = 'feld';
        else b = fbm(x * 0.015 + 100, z * 0.015, this.seed + 55, 3) > 0.52 ? 'gras2' : 'gras';
        this.kinds[k] = B[b];
      }
    for (const st of sites(this.seed))
      for (const c of landmarkColumns(st)) {
        const i = c.i + HALF;
        const j = c.j + HALF;
        if (i < 0 || j < 0 || i >= SIZE || j >= SIZE) continue;
        const k = this.col(i, j);
        this.tops[k] = c.top;
        this.kinds[k] = B[c.block];
        this.lm[k] = 1;
      }
  }

  /** Nächster freier Platz (kein Fels, kein Stamm, trocken) um einen Punkt, auf dem man stehen kann */
  freeSpot(x: number, z: number): { x: number; z: number } {
    for (let r = 0; r < 30; r += 0.75)
      for (let a = 0; a < 16; a++) {
        const px = x + Math.cos((a / 16) * Math.PI * 2) * r;
        const pz = z + Math.sin((a / 16) * Math.PI * 2) * r;
        if (this.groundAt(px, pz) >= 1 && this.blockingNode(px, pz, 0.6) < 0) return { x: px, z: pz };
        if (r === 0) break;
      }
    return { x, z };
  }

  /** Bodenhöhe: Oberkante der feinen Blocksäule (0,25 m) unter dem Punkt */
  groundAt(x: number, z: number): number {
    return this.fineH(Math.floor((x + HALF) * FQ), Math.floor((z + HALF) * FQ)) / FQ;
  }

  /** Höhe einer feinen Säule in Vierteln: weich aus der Geländehöhe, Bauwerke behalten ihre ganzen Blöcke */
  private fineH(fi: number, fj: number): number {
    if (fi < 0 || fj < 0 || fi >= SIZE * FQ || fj >= SIZE * FQ) return FLOOR * FQ;
    const ci = fi >> 2, cj = fj >> 2;
    const k = cj * SIZE + ci;
    if (this.lm[k]) {
      const t = this.tops[k];
      // Bauwerkstreppen: eine Säule, deren Nachbarn auf einer Achse einen Block höher und tiefer liegen,
      // wird in vier feine Stufen zu 0,25 m geteilt
      for (const [dx, dz] of [[1, 0], [0, 1]]) {
        const lo = this.topAt(ci + dx, cj + dz), hi = this.topAt(ci - dx, cj - dz);
        const lo2 = this.topAt(ci - dx, cj - dz), hi2 = this.topAt(ci + dx, cj + dz);
        const f = dx ? fi & 3 : fj & 3;
        if (lo === t - 1 && hi === t + 1) return t * FQ - f;
        if (lo2 === t - 1 && hi2 === t + 1) return t * FQ - (3 - f);
      }
      return t * FQ;
    }
    const gx = Math.min(SIZE - 1.001, Math.max(0, (fi + 0.5) / FQ - 0.5));
    const gz = Math.min(SIZE - 1.001, Math.max(0, (fj + 0.5) / FQ - 0.5));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
    const r = this.raw, a = j * SIZE + i;
    const h = (r[a] * (1 - fx) + r[a + 1] * fx) * (1 - fz) + (r[a + SIZE] * (1 - fx) + r[a + SIZE + 1] * fx) * fz;
    return Math.max(FLOOR * FQ, Math.round(h * FQ));
  }

  /** Blockart einer feinen Säule: wie die grobe, aber Strand und Ufer folgen der feinen Höhe */
  private fineKind(fi: number, fj: number, hq: number): number {
    const k = (Math.min(SIZE * FQ - 1, Math.max(0, fj)) >> 2) * SIZE + (Math.min(SIZE * FQ - 1, Math.max(0, fi)) >> 2);
    const b = this.kinds[k];
    if (this.lm[k]) return b;
    if ((b === B.gras || b === B.gras2 || b === B.feld) && hq < 1.6 * FQ) return B.sand;
    if (hq <= 0 && b !== B.kies) return B.sand;
    return b;
  }

  private topAt(i: number, j: number): number {
    if (i < 0 || j < 0 || i >= SIZE || j >= SIZE) return FLOOR;
    return this.tops[j * SIZE + i];
  }

  /** Gelände in Stücken: Oberseiten zu Rechtecken zusammengefasst, Seiten nur wo eine Nachbarsäule tiefer ist */
  /** Grobe Geländestücke entstehen erst, wenn sie in Sichtweite kommen (updateCoarse), und verschwinden wieder weit weg */
  private buildTerrain(): void {}

  private coarseFirst = true;

  private updateCoarse(center: THREE.Vector3, lim: number): void {
    const n = SIZE / CHUNK;
    const want: [number, number][] = [];
    for (let cj = 0; cj < n; cj++)
      for (let ci = 0; ci < n; ci++) {
        const id = cj * n + ci;
        const d = Math.hypot(ci * CHUNK + CHUNK / 2 - HALF - center.x, cj * CHUNK + CHUNK / 2 - HALF - center.z);
        const m = this.coarse.get(id);
        if (m) {
          if (d > lim + CHUNK * 2) {
            this.scene.remove(m);
            m.geometry.dispose();
            this.coarse.delete(id);
          } else m.visible = d < lim;
        } else if (d < lim) want.push([id, d]);
      }
    if (!want.length) return;
    want.sort((a, b) => a[1] - b[1]);
    // Beim ersten Bild alles in Sicht, danach nahe Stücke sofort, ferne mit höchstens ~5 ms pro Bild
    const t0 = performance.now();
    for (const [id, d] of want) {
      if (!this.coarseFirst && d > CHUNK * 1.5 && performance.now() - t0 > 5) break;
      const mesh = this.buildCoarse(id % n, Math.floor(id / n));
      this.scene.add(mesh);
      this.coarse.set(id, mesh);
    }
    this.coarseFirst = false;
  }

  private buildCoarse(ci: number, cj: number): THREE.Mesh {
    {
      {
        const v = new VoxBuilder({ variants: true });
        const i0 = ci * CHUNK;
        const j0 = cj * CHUNK;
        const done = new Uint8Array(CHUNK * CHUNK);
        for (let j = 0; j < CHUNK; j++)
          for (let i = 0; i < CHUNK; i++) {
            if (done[j * CHUNK + i]) continue;
            const k = this.col(i0 + i, j0 + j);
            const h = this.tops[k];
            const b = this.kinds[k];
            let w = 1;
            while (i + w < CHUNK && !done[j * CHUNK + i + w] && this.tops[k + w] === h && this.kinds[k + w] === b) w++;
            let d = 1;
            grow: while (j + d < CHUNK) {
              for (let a = 0; a < w; a++) {
                const kk = this.col(i0 + i + a, j0 + j + d);
                if (done[(j + d) * CHUNK + i + a] || this.tops[kk] !== h || this.kinds[kk] !== b) break grow;
              }
              d++;
            }
            for (let bb = 0; bb < d; bb++) for (let a = 0; a < w; a++) done[(j + bb) * CHUNK + i + a] = 1;
            const x0 = i0 + i - HALF;
            const z0 = j0 + j - HALF;
            v.quad(FACES[BLOCKS[b]][0], [[x0, h, z0 + d], [x0 + w, h, z0 + d], [x0 + w, h, z0], [x0, h, z0]], [0, 1, 0], w, d, 1);
          }
        // Seiten: je Richtung entlang der Kante zusammenfassen, solange Höhe, Nachbarhöhe und Blockart gleich bleiben
        const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dx, dz] of dirs) {
          for (let a = 0; a < CHUNK; a++) {
            let run: { start: number; h: number; hn: number; b: number } | null = null;
            const flush = (end: number) => {
              if (!run) return;
              this.sideFace(v, dx, dz, a, run.start, end, i0, j0, run.h, run.hn, run.b);
              run = null;
            };
            for (let t = 0; t < CHUNK; t++) {
              const i = dx !== 0 ? a : t;
              const j = dx !== 0 ? t : a;
              const k = this.col(i0 + i, j0 + j);
              const h = this.tops[k];
              let hn = this.topAt(i0 + i + dx, j0 + j + dz);
              if (i0 + i + dx < 0 || j0 + j + dz < 0 || i0 + i + dx >= SIZE || j0 + j + dz >= SIZE) hn = Math.min(hn, h);
              // Schürze am Stückrand: deckt Spalten zum feinen Boden daneben ab
              else if (i + dx < 0 || j + dz < 0 || i + dx >= CHUNK || j + dz >= CHUNK) hn = Math.min(hn, h - 1);
              const b = this.kinds[k];
              if (hn >= h) {
                flush(t);
                continue;
              }
              const cur = run as { start: number; h: number; hn: number; b: number } | null;
              if (cur && cur.h === h && cur.hn === hn && cur.b === b) continue;
              flush(t);
              run = { start: t, h, hn, b };
            }
            flush(CHUNK);
          }
        }
        const { geometry, materials } = v.build();
        const mesh = new THREE.Mesh(geometry, materials);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        mesh.name = 'terrain';
        return mesh;
      }
    }
  }


  /**
   * Feines Gelände-Stück (32 m) aus 0,25-m-Säulen: Oberseiten gleicher Höhe und Art zu Rechtecken
   * zusammengefasst, Seiten nur wo der Nachbar tiefer liegt, am Rand eine Schürze gegen Spalten.
   */
  private buildFine(fi0: number, fj0: number): THREE.Mesh {
    const N = FN, W = N + 2;
    const H = new Int16Array(W * W);
    const K = new Uint8Array(W * W);
    for (let j = -1; j <= N; j++)
      for (let i = -1; i <= N; i++) {
        const h = this.fineH(fi0 + i, fj0 + j);
        H[(j + 1) * W + i + 1] = h;
        K[(j + 1) * W + i + 1] = this.fineKind(fi0 + i, fj0 + j, h);
      }
    const at = (i: number, j: number) => (j + 1) * W + i + 1;
    const v = new VoxBuilder({ variants: true });
    const q = 1 / FQ;
    const done = new Uint8Array(N * N);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        if (done[j * N + i]) continue;
        const h = H[at(i, j)], b = K[at(i, j)];
        let w = 1;
        while (i + w < N && !done[j * N + i + w] && H[at(i + w, j)] === h && K[at(i + w, j)] === b) w++;
        let d = 1;
        grow: while (j + d < N) {
          for (let a = 0; a < w; a++) if (done[(j + d) * N + i + a] || H[at(i + a, j + d)] !== h || K[at(i + a, j + d)] !== b) break grow;
          d++;
        }
        for (let bb = 0; bb < d; bb++) for (let a = 0; a < w; a++) done[(j + bb) * N + i + a] = 1;
        const x0 = (fi0 + i) * q - HALF, z0 = (fj0 + j) * q - HALF, y = h * q;
        v.quad(FACES[BLOCKS[b]][0], [[x0, y, z0 + d * q], [x0 + w * q, y, z0 + d * q], [x0 + w * q, y, z0], [x0, y, z0]], [0, 1, 0], w * q * FK, d * q * FK, 1);
      }
    const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dz] of dirs)
      for (let a = 0; a < N; a++) {
        let run: { s: number; h: number; hn: number; b: number } | null = null;
        const flush = (end: number) => {
          if (!run) return;
          this.fineSide(v, dx, dz, a, run.s, end, fi0, fj0, run.h, run.hn, run.b);
          run = null;
        };
        for (let t = 0; t < N; t++) {
          const i = dx !== 0 ? a : t, j = dx !== 0 ? t : a;
          const h = H[at(i, j)];
          let hn = H[at(i + dx, j + dz)];
          if (i + dx < 0 || j + dz < 0 || i + dx >= N || j + dz >= N) hn = Math.min(hn, h - FQ);
          const b = K[at(i, j)];
          if (hn >= h) { flush(t); continue; }
          const cur = run as { s: number; h: number; hn: number; b: number } | null;
          if (cur && cur.h === h && cur.hn === hn && cur.b === b) continue;
          flush(t);
          run = { s: t, h, hn, b };
        }
        flush(N);
      }
    const { geometry, materials } = v.build();
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    mesh.name = 'terrain-fein';
    return mesh;
  }

  /** Seitenfläche im feinen Boden: oberste Viertelstufe mit Seitentextur (oben bündig), darunter Füllblöcke */
  private fineSide(v: VoxBuilder, dx: number, dz: number, a: number, t0: number, t1: number, fi0: number, fj0: number, h: number, hn: number, b: number): void {
    const [, sideTop, fill] = FACES[BLOCKS[b]];
    const q = 1 / FQ;
    const len = (t1 - t0) * q;
    const shade = dx !== 0 ? 0.8 : 0.9;
    const face = (y0: number, y1: number, mat: string, v0: number) => {
      const vl = (y1 - y0) * FK;
      if (dx !== 0) {
        const x = (fi0 + a + (dx > 0 ? 1 : 0)) * q - HALF;
        const z0 = (fj0 + t0) * q - HALF, z1 = z0 + len;
        if (dx > 0) v.quad(mat, [[x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1]], [1, 0, 0], len * FK, vl, shade, v0);
        else v.quad(mat, [[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], [-1, 0, 0], len * FK, vl, shade, v0);
      } else {
        const z = (fj0 + a + (dz > 0 ? 1 : 0)) * q - HALF;
        const x0 = (fi0 + t0) * q - HALF, x1 = x0 + len;
        if (dz > 0) v.quad(mat, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, 1], len * FK, vl, shade, v0);
        else v.quad(mat, [[x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z]], [0, 0, -1], len * FK, vl, shade, v0);
      }
    };
    const top = h * q, band = Math.max(hn * q, top - 0.5);
    face(band, top, sideTop, 1 - (top - band) * FK);
    if (band > hn * q) face(hn * q, band, fill, 0);
  }

  /** Feine Stücke in Spielernähe bauen (wenige pro Bild), ferne wieder freigeben; grobe Stücke darunter ausblenden */
  private updateFine(center: THREE.Vector3): void {
    const n = SIZE / CHUNK;
    const dist = (ci: number, cj: number) => {
      const x0 = ci * CHUNK - HALF, z0 = cj * CHUNK - HALF;
      const dx = Math.max(x0 - center.x, 0, center.x - (x0 + CHUNK));
      const dz = Math.max(z0 - center.z, 0, center.z - (z0 + CHUNK));
      return Math.hypot(dx, dz);
    };
    for (let cj = 0; cj < n; cj++)
      for (let ci = 0; ci < n; ci++) {
        const id = cj * n + ci;
        const d = dist(ci, cj);
        const f = this.fine.get(id);
        if (!f && d < FINE_R) {
          this.fine.set(id, { meshes: [null, null, null, null], ready: 0 });
          for (let s = 0; s < 4; s++) this.fineJobs.push([id, s]);
        } else if (f && d > FINE_R + 28) {
          for (const m of f.meshes) if (m) { this.scene.remove(m); m.geometry.dispose(); }
          this.fine.delete(id);
          this.fineJobs = this.fineJobs.filter((j) => j[0] !== id);
        }
      }
    // Nächste zuerst; unter dem Spieler sofort alles, sonst höchstens ~6 ms pro Bild
    this.fineJobs.sort((a, b) => dist(a[0] % n, Math.floor(a[0] / n)) - dist(b[0] % n, Math.floor(b[0] / n)));
    const t0 = performance.now();
    while (this.fineJobs.length) {
      const [id, s] = this.fineJobs[0];
      const ci = id % n, cj = Math.floor(id / n);
      if (performance.now() - t0 > 6 && dist(ci, cj) > 0) break;
      this.fineJobs.shift();
      const f = this.fine.get(id)!;
      const mesh = this.buildFine(ci * CHUNK * FQ + (s & 1) * FN, cj * CHUNK * FQ + (s >> 1) * FN);
      mesh.visible = false;
      this.scene.add(mesh);
      f.meshes[s] = mesh;
      f.ready++;
    }
    for (const [id, f] of this.fine) {
      const on = f.ready === 4;
      for (const m of f.meshes) if (m) m.visible = on;
      const c = this.coarse.get(id);
      if (c && on) c.visible = false;
    }
  }

  /** Eine zusammengefasste Seitenfläche: oberster Block mit eigener Seitentextur, darunter Füllblöcke */
  private sideFace(v: VoxBuilder, dx: number, dz: number, a: number, t0: number, t1: number, i0: number, j0: number, h: number, hn: number, b: number): void {
    const [, sideTop, fill] = FACES[BLOCKS[b]];
    const len = t1 - t0;
    const shade = dx !== 0 ? 0.8 : 0.9;
    const face = (y0: number, y1: number, mat: string) => {
      if (dx !== 0) {
        const x = i0 + a - HALF + (dx > 0 ? 1 : 0);
        const z0 = j0 + t0 - HALF;
        const z1 = z0 + len;
        if (dx > 0) v.quad(mat, [[x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1]], [1, 0, 0], len, y1 - y0, shade);
        else v.quad(mat, [[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], [-1, 0, 0], len, y1 - y0, shade);
      } else {
        const z = j0 + a - HALF + (dz > 0 ? 1 : 0);
        const x0 = i0 + t0 - HALF;
        const x1 = x0 + len;
        if (dz > 0) v.quad(mat, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, 1], len, y1 - y0, shade);
        else v.quad(mat, [[x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z]], [0, 0, -1], len, y1 - y0, shade);
      }
    };
    face(h - 1, h, sideTop);
    if (h - 1 > hn) face(hn, h - 1, fill);
  }

  /**
   * Ozean: ein Shader mit Dünung (Gerstner-ähnliche Wellen), Farbe nach Wassertiefe aus einer Tiefenkarte,
   * Schaum an der Küste, Sonnenglanz und Spiegelung des Himmels. Reicht bis zum Horizont.
   */
  private buildWater(): THREE.Mesh {
    const R = 512;
    const span = SIZE * 1.25;
    const depth = new Uint8Array(R * R);
    for (let j = 0; j < R; j++)
      for (let i = 0; i < R; i++) {
        const x = (i / R - 0.5) * span;
        const z = (j / R - 0.5) * span;
        const d = WATER_LEVEL - this.groundAt(x, z);
        depth[j * R + i] = Math.round(THREE.MathUtils.clamp(d / 24, 0, 1) * 255);
      }
    const dtex = new THREE.DataTexture(depth, R, R, THREE.RedFormat, THREE.UnsignedByteType);
    dtex.magFilter = THREE.LinearFilter;
    dtex.minFilter = THREE.LinearFilter;
    dtex.needsUpdate = true;
    this.waterTex.repeat.set(1, 1);
    this.waterTex.needsUpdate = true;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          uDepth: { value: null },
          uRipple: { value: null },
          uSpan: { value: span },
          uSunDir: { value: new THREE.Vector3(0, 1, 0) },
          uSunCol: { value: new THREE.Color(1, 1, 1) },
          uSky: { value: new THREE.Color(0xa9c4dc) },
          uSkyTop: { value: new THREE.Color(0x3f7fc8) },
          uDay: { value: 1 }
        }
      ]),
      vertexShader: `
        uniform float uTime; uniform sampler2D uDepth; uniform float uSpan;
        varying vec3 vWorld; varying float vDepth;
        #include <fog_pars_vertex>
        float depthAt(vec2 xz){ vec2 uv = xz / uSpan + 0.5; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0; return texture2D(uDepth, uv).r; }
        void main(){
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float d = depthAt(wp.xz);
          vDepth = d;
          float amp = mix(0.04, 0.32, smoothstep(0.0, 0.35, d));
          float h = sin(dot(wp.xz, vec2(0.11, 0.05)) + uTime * 1.1) * 0.6 + sin(dot(wp.xz, vec2(-0.04, 0.13)) + uTime * 0.8) * 0.4 + sin(dot(wp.xz, vec2(0.21, -0.17)) + uTime * 1.9) * 0.2;
          wp.y += h * amp;
          vWorld = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float uTime; uniform sampler2D uRipple; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSky; uniform vec3 uSkyTop; uniform float uDay;
        varying vec3 vWorld; varying float vDepth;
        #include <fog_pars_fragment>
        vec2 waveGrad(vec2 p){
          vec2 g = vec2(0.0);
          vec2 k1 = vec2(0.11, 0.05); g += k1 * cos(dot(p, k1) + uTime * 1.1) * 0.6;
          vec2 k2 = vec2(-0.04, 0.13); g += k2 * cos(dot(p, k2) + uTime * 0.8) * 0.4;
          vec2 k3 = vec2(0.21, -0.17); g += k3 * cos(dot(p, k3) + uTime * 1.9) * 0.2;
          vec2 k4 = vec2(0.53, 0.31); g += k4 * cos(dot(p, k4) + uTime * 2.7) * 0.08;
          vec2 k5 = vec2(-0.37, 0.61); g += k5 * cos(dot(p, k5) + uTime * 3.1) * 0.06;
          return g;
        }
        void main(){
          float d = vDepth;
          float amp = mix(0.15, 1.0, smoothstep(0.0, 0.35, d));
          vec2 g = waveGrad(vWorld.xz) * amp;
          // Pixel-Kräuselung aus der Wassertextur, im Blockraster (16 Texel pro Meter / 4)
          vec2 ruv = floor(vWorld.xz * 4.0) / 64.0;
          vec3 rip = texture2D(uRipple, ruv + vec2(uTime * 0.02, uTime * 0.013)).rgb;
          float r = (rip.g - 0.93) * 2.0;
          vec3 n = normalize(vec3(-g.x * 1.6 + r, 1.0, -g.y * 1.6 - r));
          vec3 v = normalize(cameraPosition - vWorld);
          vec3 shallow = vec3(0.16, 0.74, 0.78);
          vec3 mid = vec3(0.07, 0.45, 0.66);
          vec3 deep = vec3(0.03, 0.17, 0.38);
          vec3 col = mix(shallow, mid, smoothstep(0.0, 0.12, d));
          col = mix(col, deep, smoothstep(0.12, 0.6, d));
          float lambert = clamp(dot(n, normalize(uSunDir)), 0.0, 1.0);
          col *= (0.35 + 0.65 * uDay) * (0.75 + 0.25 * lambert);
          // Himmelsspiegelung (Fresnel)
          float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0);
          vec3 sky = mix(uSky, uSkyTop, clamp(reflect(-v, n).y, 0.0, 1.0));
          col = mix(col, sky, fres * 0.65);
          // Sonnenglanz
          vec3 hv = normalize(normalize(uSunDir) + v);
          float spec = pow(clamp(dot(n, hv), 0.0, 1.0), 180.0) * 2.2 + pow(clamp(dot(n, hv), 0.0, 1.0), 24.0) * 0.12;
          col += uSunCol * spec * smoothstep(-0.05, 0.15, uSunDir.y);
          // Schaum an der Küste: Bänder, die zum Strand laufen, in Pixeln
          vec2 fp = floor(vWorld.xz * 4.0) / 4.0;
          float band = sin(d * 260.0 - uTime * 2.2 + sin(fp.x * 0.7) * 1.5 + cos(fp.y * 0.6) * 1.5);
          float foam = smoothstep(0.045, 0.0, d) * 0.85 + smoothstep(0.7, 1.0, band) * smoothstep(0.09, 0.02, d) * 0.6;
          foam *= 0.55 + 0.45 * step(0.9, rip.r);
          col = mix(col, vec3(0.93, 0.97, 1.0) * (0.4 + 0.6 * uDay), clamp(foam, 0.0, 1.0));
          float alpha = mix(0.55, 0.93, smoothstep(0.0, 0.15, d));
          alpha = max(alpha, foam);
          gl_FragColor = vec4(col, alpha);
          #include <fog_fragment>
        }`
    });
    mat.uniforms.uDepth.value = dtex;
    mat.uniforms.uRipple.value = this.waterTex;
    // Feines Gitter um die Insel (für die Dünung), grobe Platten bis zum Horizont
    const N = 320;
    const g = new THREE.PlaneGeometry(span, span, N, N).rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.y = WATER_LEVEL - 0.12;
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    const far = 4000;
    const h = span / 2;
    const plates: [number, number, number, number][] = [
      [-far, -far, far, -h],
      [-far, h, far, far],
      [-far, -h, -h, h],
      [h, -h, far, h]
    ];
    for (const [x0, z0, x1, z1] of plates) {
      const pg = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.max(1, Math.round((x1 - x0) / 40)), Math.max(1, Math.round((z1 - z0) / 40))).rotateX(-Math.PI / 2);
      pg.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
      const pm = new THREE.Mesh(pg, mat);
      pm.frustumCulled = false;
      pm.renderOrder = 1;
      mesh.add(pm);
    }
    return mesh;
  }

  /** Tempelhäuser auf den Pyramiden (der Rest der Bauwerke steckt in den Geländesäulen) */
  private buildLandmarks(): void {
    const v = new VoxBuilder();
    for (const st of sites(this.seed)) {
      for (const s of landmarkSolids(st)) v.centered(s.x, s.y, s.z, s.hx, s.hy, s.hz, s.block === 'glyphe' ? { top: 'kalk', side: 'glyphe' } : s.block);
      this.landmarkBoxes.push(...landmarkBoxes(st));
    }
    const { geometry, materials } = v.build();
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  /** Gras, Blumen, Farne, Dschungelpflanzen und Mais: nur Schmuck, ohne Kollision */
  private buildDecor(): void {
    const r = rng(this.seed ^ 0xdec0);
    const n = Math.round(36000 * AREA_SCALE * this.decorDensity);
    const buckets = new Map<string, THREE.Matrix4[]>();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const used = new Set<number>();
    for (const nd of this.nodes) used.add(Math.floor(nd.x + HALF) + Math.floor(nd.z + HALF) * SIZE);
    for (let t = 0; t < n; t++) {
      const i = Math.floor(r() * SIZE * 0.96 + SIZE * 0.02);
      const j = Math.floor(r() * SIZE * 0.96 + SIZE * 0.02);
      const k = this.col(i, j);
      const h = this.tops[k];
      const roll = r();
      if (h < 1 || used.has(k)) continue;
      const b = BLOCKS[this.kinds[k]];
      let kind: string | null = null;
      if (b === 'feld') kind = roll < 0.8 ? 'mais' : 'blumen';
      else if (b === 'gras2') kind = roll < 0.4 ? 'farn' : roll < 0.7 ? 'blattpflanze' : 'gras';
      else if (b === 'gras') kind = roll < 0.65 ? 'gras' : roll < 0.87 ? 'blumen' : 'farn';
      else if (b === 'sand') kind = roll < 0.15 ? 'gras' : null;
      if (!kind) continue;
      used.add(k);
      q.setFromAxisAngle(up, Math.floor(r() * 4) * (Math.PI / 2));
      m.compose(new THREE.Vector3(i - HALF + 0.5, this.groundAt(i - HALF + 0.5, j - HALF + 0.5), j - HALF + 0.5), q, new THREE.Vector3(1, 1, 1));
      const key = `${kind}|${Math.floor(i / CHUNK)}|${Math.floor(j / CHUNK)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key)!.push(m.clone());
    }
    // Unterholz: um Waldbäume herum Sträucher, Farne und Blattpflanzen, damit der Wald in Schichten wächst
    for (const nd of this.nodes) {
      if (nd.kind !== 'baum') continue;
      const kb = this.col(Math.floor(nd.x + HALF), Math.floor(nd.z + HALF));
      const b = BLOCKS[this.kinds[kb]];
      if (b !== 'gras2' && b !== 'gras') continue;
      const cnt = b === 'gras2' ? 4 : 1;
      for (let c = 0; c < cnt; c++) {
        const a = r() * Math.PI * 2, d = 2 + r() * 4;
        const i = Math.floor(nd.x + HALF + Math.cos(a) * d), j = Math.floor(nd.z + HALF + Math.sin(a) * d);
        if (i < 1 || j < 1 || i >= SIZE - 1 || j >= SIZE - 1) continue;
        const k = this.col(i, j);
        if (this.tops[k] < 1 || used.has(k)) continue;
        const roll = r();
        const kind = roll < 0.3 ? 'unterholz' : roll < 0.45 ? 'unterholz2' : roll < 0.75 ? 'farn' : 'blattpflanze';
        used.add(k);
        q.setFromAxisAngle(up, Math.floor(r() * 4) * (Math.PI / 2));
        m.compose(new THREE.Vector3(i - HALF + 0.5, this.groundAt(i - HALF + 0.5, j - HALF + 0.5), j - HALF + 0.5), q, new THREE.Vector3(1, 1, 1));
        const key = `${kind}|${Math.floor(i / CHUNK)}|${Math.floor(j / CHUNK)}`;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key)!.push(m.clone());
      }
    }
    for (const [key, list] of buckets) {
      const [kind, ci, cj] = key.split('|');
      const prop = blockProp(kind);
      const mesh = new THREE.InstancedMesh(prop.geometry, prop.materials, list.length);
      list.forEach((mm, i) => mesh.setMatrixAt(i, mm));
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
      this.chunks.push({ obj: mesh, cx: (Number(ci) + 0.5) * CHUNK - HALF, cz: (Number(cj) + 0.5) * CHUNK - HALF });
    }
  }

  private buildStars(): THREE.Points {
    const n = 900;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1;
      const t = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      p.set([Math.cos(t) * r * 850, Math.abs(u) * 850, Math.sin(t) * r * 850], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    return pts;
  }

  private buildNodes(): void {
    const byVariant = new Map<string, ResourceNode[]>();
    for (const n of this.nodes) {
      // Auf das Blockraster: Mitte der Säule, Drehung in Vierteldrehungen
      n.x = Math.floor(n.x) + 0.5;
      n.z = Math.floor(n.z) + 0.5;
      // Tiefster Boden unter dem Fuss: so steht nichts in der Luft, der Rest steckt im Boden
      n.y = Math.min(this.groundAt(n.x, n.z), ...[[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].map(([dx, dz]) => this.groundAt(n.x + dx, n.z + dz)));
      n.scale = 1;
      n.rot = Math.round(n.rot / (Math.PI / 2)) * (Math.PI / 2);
      let v: string = n.kind;
      if (n.kind === 'baum') {
        const b = BLOCKS[this.kinds[Math.floor(n.x + HALF) + Math.floor(n.z + HALF) * SIZE]];
        const h = (n.id * 2654435761) >>> 0;
        const art = b === 'sand' || n.y < 2.5 ? 'palme' : b === 'stein' || b === 'schnee' || n.y > 20 ? 'tanne' : b === 'gras2' && h % 16 === 0 ? 'riese' : h % 3 === 0 ? 'baum2' : 'baum';
        v = `${art}:${(h >>> 8) % TREE_VARIANTS[art]}`;
      }
      this.variant[n.id] = v;
      if (!byVariant.has(v)) byVariant.set(v, []);
      byVariant.get(v)!.push(n);
      const r = PROP_RADIUS[v.split(':')[0]] ?? 0;
      this.radius[n.id] = r;
      if (r > 0) {
        const key = this.cell(n.x, n.z);
        if (!this.grid.has(key)) this.grid.set(key, []);
        this.grid.get(key)!.push(n.id);
      }
    }
    const m = new THREE.Matrix4();
    for (const [v, list] of byVariant) {
      const prop = blockProp(v);
      const kind = list[0].kind;
      const mesh = new THREE.InstancedMesh(prop.geometry, prop.materials, list.length);
      mesh.castShadow = kind === 'baum' || kind === 'stein' || kind === 'erz';
      mesh.receiveShadow = true;
      const index = new Map<number, number>();
      list.forEach((n, i) => {
        this.nodeMatrix(n, true, m);
        mesh.setMatrixAt(i, m);
        index.set(n.id, i);
      });
      const parts: { mesh: THREE.InstancedMesh; r: number; shadow: boolean }[] = [];
      if (v.split(':')[0] in TREE_VARIANTS) {
        // Bäume: nah fein, fern grob; ferne nur mit Schatten, solange eine Kaskade sie erfasst
        const grob = blockProp(v + '|grob');
        parts.push({ mesh: new THREE.InstancedMesh(prop.geometry, prop.materials, list.length), r: NEAR, shadow: mesh.castShadow });
        parts.push({ mesh: new THREE.InstancedMesh(grob.geometry, grob.materials, list.length), r: -1, shadow: mesh.castShadow });
        parts.push({ mesh: new THREE.InstancedMesh(grob.geometry, grob.materials, list.length), r: -2, shadow: false });
      } else parts.push({ mesh: new THREE.InstancedMesh(prop.geometry, prop.materials, list.length), r: -2, shadow: mesh.castShadow });
      for (const { mesh: x, shadow } of parts) {
        x.castShadow = shadow;
        x.receiveShadow = true;
        x.frustumCulled = false;
        x.count = 0;
        this.scene.add(x);
      }
      this.instanced.set(v, { mesh, index, parts, ver: -1 });
    }
  }

  /** Sichtweite und Schattenreichweite: Rohstoffe dahinter werden nicht gezeichnet bzw. werfen keinen Schatten */
  setLodRanges(view: number, shadow: number): void {
    this.lodView = view;
    this.lodShadow = shadow;
    for (const inst of this.instanced.values()) inst.ver = -1;
  }

  private nodeMatrix(n: ResourceNode, visible: boolean, out: THREE.Matrix4): THREE.Matrix4 {
    const s = visible ? 1 : 0.0001;
    return out.compose(new THREE.Vector3(n.x, n.y, n.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), n.rot), new THREE.Vector3(s, s, s));
  }

  private cell(x: number, z: number): number {
    return Math.floor(x / 8) * 4096 + Math.floor(z / 8);
  }

  /**
   * Stamm oder Fels, der einen Kreis (Mitte x/z, Radius r) überlappt: Knoten-ID oder -1.
   * Abgebaute Knoten zählen nicht.
   */
  blockingNode(x: number, z: number, r: number): number {
    const cx = Math.floor(x / 8);
    const cz = Math.floor(z / 8);
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cz - 1; j <= cz + 1; j++) {
        const ids = this.grid.get(i * 4096 + j);
        if (!ids) continue;
        for (const id of ids) {
          if (this.hits[id] <= 0) continue;
          const n = this.nodes[id];
          const rr = this.radius[id] + r;
          const dx = x - n.x;
          const dz = z - n.z;
          if (dx * dx + dz * dz < rr * rr) return id;
        }
      }
    return -1;
  }

  nodeRadius(id: number): number {
    return this.radius[id];
  }

  /** Blendet einen Knoten ein oder aus (abgebaut / nachgewachsen) */
  setNodeVisible(id: number, visible: boolean): void {
    const n = this.nodes[id];
    const inst = this.instanced.get(this.variant[id])!;
    const i = inst.index.get(id)!;
    inst.mesh.setMatrixAt(i, this.nodeMatrix(n, visible, new THREE.Matrix4()));
    inst.mesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Ein Schlag auf einen Knoten: er wackelt, Splitter fliegen. Gibt true zurück, wenn er dabei erschöpft wurde.
   * `from` ist die Position des Schlagenden (Bäume fallen von ihm weg).
   */
  hitNode(id: number, from?: THREE.Vector3): boolean {
    if (this.hits[id] <= 0) return false;
    this.hits[id] -= 1;
    const n = this.nodes[id];
    const hitY = n.kind === 'baum' ? 1.3 : n.kind === 'stein' || n.kind === 'erz' ? 0.9 : 0.4;
    this.burst(new THREE.Vector3(n.x, n.y + hitY, n.z), CHIP_COLORS[n.kind], this.hits[id] > 0 ? 7 : 16, from);
    if (this.hits[id] > 0) {
      this.shaking.set(id, 0.35);
      return false;
    }
    this.shaking.delete(id);
    this.regrow.set(id, NODE_REGROW[n.kind]);
    if (n.kind === 'baum') this.fell(id, from);
    this.setNodeVisible(id, false);
    return true;
  }

  private buildChips(): void {
    const g = new THREE.BoxGeometry(1, 1, 1);
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.chipMesh = new THREE.InstancedMesh(g, m, 260);
    this.chipMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.chipMesh.frustumCulled = false;
    this.chipMesh.castShadow = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < 260; i++) {
      this.chipMesh.setMatrixAt(i, zero);
      this.chipMesh.setColorAt(i, new THREE.Color(0xffffff));
      this.chips.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), life: 0, s: 0 });
    }
    this.scene.add(this.chipMesh);
  }

  /** Wetter für einen Zeitpunkt: Regenschauer kommen und gehen, ab und zu ein Gewitter */
  rainAt(day: number, time: number): number {
    const t = day + time;
    const n = fbm(t * 2.2, 3.7, this.seed + 1234, 3);
    return THREE.MathUtils.smoothstep(n, 0.56, 0.72);
  }

  private tickRain(dt: number): void {
    // Blitze bei starkem Regen
    this.flash = Math.max(0, this.flash - dt * 4);
    if (this.rain > 0.75) {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) {
        this.flash = 1;
        this.nextFlash = 5 + Math.random() * 14;
        const delay = 0.4 + Math.random() * 1.8;
        this.onThunder?.(delay);
        const cam = this.view;
        if (cam) this.atmo.strike(cam.position, cam.getWorldDirection(new THREE.Vector3()));
      }
    }
  }

  /** Farben des Bodens an einer Stelle (für Staub und Spritzer) */
  dustColors(x: number, z: number): number[] {
    if (this.groundAt(x, z) < WATER_LEVEL + 0.2) return [0xeaf6fb, 0xbfe4ef, 0x8fd0e0, 0xffffff];
    const i = Math.floor(x + HALF);
    const j = Math.floor(z + HALF);
    const b = i < 0 || j < 0 || i >= SIZE || j >= SIZE ? 'sand' : BLOCKS[this.kinds[j * SIZE + i]];
    return DUST[b] ?? DUST.erde;
  }

  /** Splitter in den Farben des Materials, vom Schlagenden weg */
  burst(at: THREE.Vector3, colors: number[], count: number, from?: THREE.Vector3): void {
    const away = from ? new THREE.Vector3(at.x - from.x, 0, at.z - from.z).normalize() : new THREE.Vector3();
    const c = new THREE.Color();
    for (let k = 0; k < count; k++) {
      const i = this.chipNext;
      this.chipNext = (this.chipNext + 1) % this.chips.length;
      const ch = this.chips[i];
      ch.p.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.5));
      ch.v.set((Math.random() - 0.5) * 4 - away.x * 2.5, 2 + Math.random() * 3.5, (Math.random() - 0.5) * 4 - away.z * 2.5);
      ch.w.set(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6);
      ch.life = 1.6 + Math.random() * 1.2;
      ch.s = 0.07 + Math.random() * 0.1;
      this.chipMesh.setColorAt(i, c.setHex(colors[Math.floor(Math.random() * colors.length)]));
    }
    if (this.chipMesh.instanceColor) this.chipMesh.instanceColor.needsUpdate = true;
  }

  /** Gefällter Baum: eine Kopie kippt vom Schlagenden weg, schlägt auf und versinkt */
  private fell(id: number, from?: THREE.Vector3): void {
    const n = this.nodes[id];
    const prop = blockProp(this.variant[id]);
    const mesh = new THREE.Mesh(prop.geometry, prop.materials);
    mesh.castShadow = true;
    mesh.position.set(n.x, n.y, n.z);
    mesh.rotation.y = n.rot;
    mesh.userData.rot = n.rot;
    const dir = from ? new THREE.Vector3(n.x - from.x, 0, n.z - from.z) : new THREE.Vector3(1, 0, 0);
    if (dir.lengthSq() < 1e-4) dir.set(1, 0, 0);
    dir.normalize();
    const axis = new THREE.Vector3(dir.z, 0, -dir.x);
    this.scene.add(mesh);
    this.falling.push({ mesh, axis, t: 0, base: mesh.position.clone(), landed: false, kind: this.variant[id] });
  }

  /** Wackeln, Splitter und fallende Bäume weiterrechnen */
  tickFx(dt: number): void {
    const m = new THREE.Matrix4();
    for (const [id, t] of this.shaking) {
      const left = t - dt;
      const n = this.nodes[id];
      const inst = this.instanced.get(this.variant[id]);
      if (!inst) continue;
      const i = inst.index.get(id)!;
      if (left <= 0) {
        this.shaking.delete(id);
        inst.mesh.setMatrixAt(i, this.nodeMatrix(n, this.hits[id] > 0, m));
      } else {
        const a = Math.sin(left * 50) * left * 0.12;
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(a, n.rot, a * 0.7));
        const sq = 1 - Math.sin((left / 0.35) * Math.PI) * 0.04;
        m.compose(new THREE.Vector3(n.x, n.y, n.z), q, new THREE.Vector3(1 / sq, sq, 1 / sq));
        inst.mesh.setMatrixAt(i, m);
        this.shaking.set(id, left);
      }
      inst.mesh.instanceMatrix.needsUpdate = true;
    }
    // Splitter
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    let any = false;
    for (let i = 0; i < this.chips.length; i++) {
      const ch = this.chips[i];
      if (ch.life <= 0) continue;
      any = true;
      ch.life -= dt;
      ch.v.y -= 18 * dt;
      ch.p.addScaledVector(ch.v, dt);
      const g = this.groundAt(ch.p.x, ch.p.z) + ch.s / 2;
      if (ch.p.y < g) {
        ch.p.y = g;
        ch.v.y = Math.abs(ch.v.y) * 0.3;
        ch.v.x *= 0.5;
        ch.v.z *= 0.5;
        ch.w.multiplyScalar(0.5);
      }
      ch.r.x += ch.w.x * dt;
      ch.r.y += ch.w.y * dt;
      ch.r.z += ch.w.z * dt;
      const s = ch.life > 0 ? ch.s * Math.min(1, ch.life * 2.5) : 0;
      m.compose(ch.p, q.setFromEuler(ch.r), sc.set(s, s, s));
      this.chipMesh.setMatrixAt(i, m);
    }
    if (any) this.chipMesh.instanceMatrix.needsUpdate = true;
    // Fallende Bäume: beschleunigt kippen, aufschlagen, dann versinken
    for (const f of this.falling) {
      f.t += dt;
      const fall = Math.min(1, (f.t / 1.5) ** 2);
      const ang = fall * (Math.PI / 2 - 0.05);
      const bounce = f.landed ? Math.sin(Math.min(1, (f.t - 1.5) / 0.35) * Math.PI) * 0.06 : 0;
      f.mesh.quaternion.setFromAxisAngle(f.axis, ang - bounce).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.mesh.userData.rot ?? 0));
      if (!f.landed && fall >= 1) {
        f.landed = true;
        // Aufprall: Blätter und Holz spritzen entlang des Stamms
        const dir = new THREE.Vector3().crossVectors(f.axis, new THREE.Vector3(0, 1, 0));
        for (let d = 2; d < 9; d += 2) this.burst(f.base.clone().addScaledVector(dir, d).add(new THREE.Vector3(0, 0.6, 0)), d > 4 ? CHIP_COLORS.blatt : CHIP_COLORS.baum, 6);
      }
      if (f.t > 3) {
        const k = Math.min(1, (f.t - 3) / 1.2);
        f.mesh.position.y = f.base.y - k * 2.5;
        f.mesh.scale.setScalar(1 - k * 0.6);
      }
    }
    for (const f of this.falling.filter((f) => f.t > 4.2)) this.scene.remove(f.mesh);
    this.falling = this.falling.filter((f) => f.t <= 4.2);
  }

  depleteNode(id: number, seconds: number): void {
    this.hits[id] = 0;
    this.regrow.set(id, seconds);
    this.setNodeVisible(id, false);
  }

  tickRegrow(dt: number): void {
    for (const [id, t] of this.regrow) {
      const left = t - dt;
      if (left > 0) this.regrow.set(id, left);
      else {
        this.regrow.delete(id);
        this.hits[id] = NODE_HITS[this.nodes[id].kind];
        this.setNodeVisible(id, true);
      }
    }
  }

  /** Nebelwetter für einen Zeitpunkt: ab und zu liegt den ganzen Vormittag dichter Nebel (0..1) */
  mistAt(day: number, time: number): number {
    const n = fbm((day + time) * 1.6, 8.3, this.seed + 777, 2);
    const morning = THREE.MathUtils.smoothstep(time, 0.18, 0.24) * (1 - THREE.MathUtils.smoothstep(time, 0.42, 0.55));
    return THREE.MathUtils.smoothstep(n, 0.58, 0.7) * (0.35 + 0.65 * morning);
  }

  /** Bewölkung ohne Regen (0 = klar, 1 = bedeckt) */
  coverAt(day: number, time: number): number {
    return THREE.MathUtils.clamp(fbm((day + time) * 3.1, 1.9, this.seed + 4242, 2) * 1.4 - 0.25, 0.1, 0.85);
  }

  /** Himmel, Sonne, Nebel und Sterne passend zur Tageszeit; `center` ist die Spielerposition */
  updateSky(time: number, center: THREE.Vector3, viewDistance: number, day0 = 0): void {
    const dt = Math.min(0.1, Math.max(0, performance.now() / 1000 - this.lastSky));
    this.lastSky = performance.now() / 1000;
    const el = sunElevation(time);
    const ang = (time - 0.25) * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(ang) * 0.85, Math.sin(ang), 0.45).normalize();
    // Nachts übernimmt der Mond (gegenüber) mit kühlem, schwachem Licht
    const lightDir = el > -0.05 ? dir : dir.clone().multiplyScalar(-1);
    const day = THREE.MathUtils.smoothstep(el, -0.15, 0.25);
    this.daylight = day;
    const wet = this.rain;
    // Morgennebel in der Dämmerung, dazu Nebelwetter; Regen bringt etwas Dunst
    const dawnMist = Math.exp(-Math.pow((time - 0.27) / 0.05, 2)) * 0.55;
    const mistGoal = this.mistOverride ?? Math.max(dawnMist, this.mistAt(day0, time));
    this.mist += (mistGoal - this.mist) * Math.min(1, dt * (this.mistOverride !== null ? 5 : 0.3));
    const mist = this.mist;
    const dusk = Math.max(0, 1 - Math.abs(el) * 4) * (1 - wet * 0.8);
    this.tickRain(dt);
    // Sonnenfarbe: mittags weiss-gelb, tief am Himmel orange (längerer Weg durch die Luft)
    const low = 1 - THREE.MathUtils.smoothstep(el, 0.0, 0.45);
    const sunCol = new THREE.Color(el > -0.05 ? 0xfff4e0 : 0x9fb4ff).lerp(new THREE.Color(0xff8a45), el > -0.05 ? low * 0.75 * (1 - wet * 0.6) : 0);
    // Wolken vor der Sonne und Regen schlucken das direkte Licht; das Himmelslicht bleibt
    const cloudDim = 1 - this.atmo.shadeHere * 0.15;
    let sunI = el > -0.05 ? 0.15 + day * 3.0 * THREE.MathUtils.smoothstep(el, -0.05, 0.12) : 0.6;
    sunI *= (1 - wet * 0.82) * (1 - mist * 0.45) * cloudDim;
    this.sun.color.copy(sunCol);
    this.sun.intensity = sunI;
    this.sun.position.copy(center).addScaledVector(lightDir, 120);
    this.sun.target.position.copy(center);

    // Himmelsfarben
    const dayTop = new THREE.Color(0x2f6fc6);
    const nightTop = new THREE.Color(0x03060f);
    const dayHor = new THREE.Color(0xb4cde4);
    const nightHor = new THREE.Color(0x0b1324);
    const top = nightTop.clone().lerp(dayTop, day);
    const hor = nightHor.clone().lerp(dayHor, day).lerp(new THREE.Color(0xf29358), dusk * 0.75);
    // Regenwetter: grauer Himmel; Nebel: helles Grau; Blitze hellen alles kurz auf
    const storm = new THREE.Color(0x5a6472).multiplyScalar(0.2 + day * 0.8);
    top.lerp(storm, wet * 0.88);
    hor.lerp(storm.clone().multiplyScalar(1.18), wet * 0.85);
    const fogGrey = new THREE.Color(0xc9d1d9).multiplyScalar(0.12 + day * 0.88);
    hor.lerp(fogGrey, mist * 0.75);
    top.lerp(fogGrey, mist * 0.35);
    top.lerp(new THREE.Color(0xc8d0f0), this.flash * 0.4);
    hor.lerp(new THREE.Color(0xc8d0f0), this.flash * 0.4);

    // Umgebungslicht vom Himmel, vom Boden zurückgeworfenes Grün-Braun
    this.hemi.intensity = (0.48 + day * 0.62) * (1 - wet * 0.2) + this.flash * 2.5;
    this.hemi.color.copy(top).lerp(hor, 0.5).lerp(new THREE.Color(0xbfd8ff), 0.35 * day);
    this.hemi.groundColor.setHex(0x5a5236).lerp(new THREE.Color(0x1a1f2a), 1 - day);

    const cam = this.view;
    const forward = cam ? cam.getWorldDirection(new THREE.Vector3()) : new THREE.Vector3(0, 0, -1);
    this.atmo.cover = this.coverAt(day0, time);
    this.atmo.update({ time, el, sunDir: dir, lightDir, day, dusk, rain: wet, mist, flash: this.flash, eye: center, forward, top, horizon: hor, sunColor: sunCol, sunIntensity: sunI, viewDistance }, dt);

    this.stars.position.copy(center);
    this.moon.position.copy(center).addScaledVector(dir, -780);
    this.moon.lookAt(center);
    const mo = 1 - THREE.MathUtils.smoothstep(el, -0.25, 0.08);
    (this.moon.material as THREE.MeshBasicMaterial).opacity = mo * (1 - Math.max(wet, mist) * 0.9);
    this.moon.visible = mo > 0.01;
    (this.stars.material as THREE.PointsMaterial).opacity = (1 - THREE.MathUtils.smoothstep(el, -0.2, 0.05)) * (1 - Math.max(wet, mist));

    this.skyColor.copy(hor);
    this.fog.color.copy(this.skyColor);
    this.fog.far = viewDistance * (1 - 0.5 * Math.max(mist, wet * 0.9));
    this.fog.near = viewDistance * (0.3 - 0.25 * Math.max(mist, wet));
    // Ozean: Zeit, Sonne und Himmel für den Wasser-Shader
    const wu = (this.water.material as THREE.ShaderMaterial).uniforms;
    wu.uTime.value = performance.now() / 1000;
    windTime.value = wu.uTime.value;
    // Bei Regen und Gewitter weht es kräftiger
    windStrength.value += (1 + this.rain * 1.3 - windStrength.value) * 0.02;
    wu.uSunDir.value.copy(lightDir);
    wu.uSunCol.value.copy(sunCol).multiplyScalar((el > -0.05 ? 1 : 0.35) * (1 - wet * 0.8) * (1 - this.atmo.shadeHere * 0.8));
    wu.uSky.value.copy(this.fog.color);
    wu.uSkyTop.value.copy(top);
    wu.uDay.value = (0.1 + day * 0.9) * (1 - wet * 0.45) + this.flash * 0.5;
    // Ferne Gelände- und Pflanzenstücke ausblenden (hinter dem Nebel)
    const lim = viewDistance + CHUNK * 0.75;
    for (const d of this.chunks) d.obj.visible = Math.hypot(d.cx - center.x, d.cz - center.z) < lim;
    this.updateCoarse(center, lim);
    this.updateFine(center);
    this.syncLod(center);
  }

  /** Nahe Bäume ins feine, ferne ins grobe Modell; nur wenn sich der Spieler bewegt oder ein Baum sich ändert */
  private syncLod(center: THREE.Vector3): void {
    const moved = this.lodAt.distanceToSquared(center) > 16;
    if (moved) this.lodAt.copy(center);
    // Rand hinter dem Nebelende: Baumkronen und die Kamera, die im Menü ein Stück neben dem Spieler kreist
    const view = this.lodView + 45;
    const shadow = Math.max(NEAR, Math.min(view, this.lodShadow));
    for (const inst of this.instanced.values()) {
      const src = inst.mesh.instanceMatrix;
      if (!moved && src.version === inst.ver) continue;
      inst.ver = src.version;
      const a = src.array as Float32Array;
      const parts = inst.parts;
      const r2 = parts.map((p) => { const r = p.r === -1 ? shadow : p.r === -2 ? view : p.r; return r * r; });
      const n = parts.map(() => 0);
      for (let i = 0; i < inst.mesh.count; i++) {
        const o = i * 16;
        const dx = a[o + 12] - center.x, dz = a[o + 14] - center.z;
        const d2 = dx * dx + dz * dz;
        for (let p = 0; p < parts.length; p++)
          if (d2 < r2[p]) {
            (parts[p].mesh.instanceMatrix.array as Float32Array).set(a.subarray(o, o + 16), n[p] * 16);
            n[p]++;
            break;
          }
      }
      parts.forEach((p, k) => {
        p.mesh.count = n[k];
        p.mesh.instanceMatrix.needsUpdate = true;
      });
    }
  }
}
