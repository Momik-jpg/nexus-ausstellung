// Das Spiel: verbindet Welt, Spieler, Kreaturen, Bauen, Fertigung, Lebenswerte und Speichern.
import * as THREE from 'three';
import { PostFx, type AtmoQuality } from './atmosphere.ts';
import { World } from './world.ts';
import { Player, EYE, type Box } from './player.ts';
import { Hud } from './hud.ts';
import { settings, saveSettings } from './settings.ts';
import { updateAmbience, footstep } from './ambience.ts';
import { sfx } from './sfx.ts';
import { type CreatureModel } from './models.ts';
import { blockStructure, blockTool } from './blockprops.ts';
import { voxelCreature, modelScale, Avatar, PLAYER_HIP } from './views.ts';
import { NODE_REGROW } from './world.ts';
import { ITEMS, harvestYield, type ItemId, type Recipe, type Station, type PlaceKind } from '../logic/items.ts';
import { Inventory, HOTBAR, type Slot } from '../logic/inventory.ts';
import { freshVitals, tickVitals, eat, isNight, clockLabel, DAY_LENGTH, clamp, type Vitals } from '../logic/survival.ts';
import { SPECIES, think, hurt, feed, spawnCreature, setUidBase, stats, tickUnconscious, MAX_WILD_LEVEL, HERD, type Senses, type CreatureState, type SpeciesId } from '../logic/creatures.ts';
import { freshProgress, gainXp, spendPoint, derived, STAT_NAME, type Progress, type StatId } from '../logic/progress.ts';
import { snap, colliders, GRID, GRID_KINDS, type Structure, type Placement } from '../logic/building.ts';
import { findSpawn, biomeAt, WORLD_SIZE, WATER_LEVEL, type Biome } from '../logic/terrain.ts';
import { SAVE_KEY, SAVE_VERSION, serialize, type SaveData } from '../logic/save.ts';
import { rng } from '../logic/rng.ts';

export type Quality = 'niedrig' | 'hoch' | 'ultra';
const QUALITY: Record<Quality, { pr: number; view: number; atmo: AtmoQuality }> = {
  // Handy: eine Schattenkaskade um den Spieler, kleineres Wolkenraster, keine Umgebungsverdeckung
  niedrig: { pr: 0.85, view: 170, atmo: { cascades: [34], shadowSize: 1024, softness: 1.2, ao: 'aus', cloudGrid: 64, cloudCell: 18, drops: 1100 } },
  hoch: { pr: 1.5, view: 280, atmo: { cascades: [22, 110], shadowSize: 2048, softness: 1.6, ao: 'halb', cloudGrid: 96, cloudCell: 14, drops: 2200 } },
  ultra: { pr: 2, view: 400, atmo: { cascades: [16, 64, 220], shadowSize: 2048, softness: 2, ao: 'voll', cloudGrid: 128, cloudCell: 12, drops: 3200 } }
};

const REACH = 3.4;
const WILD_TARGET = 34;
const NODE_LABEL = { baum: 'Baum', busch: 'Beerenbusch', faser: 'Faserpflanze', stein: 'Gestein', erz: 'Kupferader' } as const;
const PLACE_LABEL: Record<PlaceKind, string> = { lagerfeuer: 'Lagerfeuer', werkbank: 'Werkbank', schmelzofen: 'Schmelzofen', truhe: 'Truhe', schlafmatte: 'Schlafmatte', fundament: 'Fundament', wand: 'Wand', tuerrahmen: 'Türrahmen', decke: 'Decke', zaun: 'Palisade', fenster: 'Fensterwand', treppe: 'Treppe', dach: 'Dach' };

type Target =
  | { kind: 'node'; id: number; dist: number }
  | { kind: 'creature'; c: CreatureState; dist: number }
  | { kind: 'structure'; s: Structure; dist: number }
  | { kind: 'bag'; i: number; dist: number }
  | { kind: 'water'; dist: number };

interface Bag { x: number; z: number; items: Slot[]; mesh: THREE.Mesh }

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1200);
  readonly world: World;
  readonly player: Player;
  readonly hud: Hud;
  inv = new Inventory();
  vitals: Vitals = freshVitals();
  hot = 0;
  time = 0.3;
  day = 1;
  bed: { x: number; z: number } | null = null;
  structures: Structure[] = [];
  creatures: CreatureState[] = [];
  bags: Bag[] = [];
  paused = false;
  dead = false;
  /** Offenes Fenster: Inventar, Karte oder keins */
  panel: 'inv' | 'map' | null = null;
  chest: Structure | null = null;
  progress: Progress = freshProgress();
  /** Das Tier, auf dem der Spieler gerade reitet */
  riding: CreatureState | null = null;
  /** Sekunden, die der Spieler noch brennt */
  burning = 0;
  /** Feueratem-Energie gerittener Glutmähnen (0..100, nicht gespeichert) */
  private fireEnergy = new Map<number, number>();
  private breaths: { mesh: THREE.Mesh; t: number }[] = [];
  private weight = 0;

  private models = new Map<number, CreatureModel>();
  private structMeshes = new Map<number, THREE.Mesh>();
  private boxes: Box[] = [];
  private ghost: THREE.Mesh;
  private ghostKind: PlaceKind | null = null;
  private placement: Placement | null = null;
  private rotStep = 0;
  private target: Target | null = null;
  private swing = 0;
  private attackCd = 0;
  private queue: { r: Recipe; left: number }[] = [];
  private fireLights: THREE.PointLight[] = [];
  private flames: THREE.Mesh[] = [];
  private held: THREE.Object3D | null = null;
  private heldIn: THREE.Object3D | null = null;
  private heldKey = '';
  private rand: () => number;
  private uid = 1;
  private saveTimer = 0;
  private spawnTimer = 0;
  private clock = new THREE.Clock();
  private q: (typeof QUALITY)[Quality];
  private post: PostFx;
  private mouseDown = false;
  private lastCause = '';
  private rafId = 0;
  /** Sichtbare Spielfigur (Ansicht von hinten) */
  readonly avatar: Avatar;
  private wasOnGround = true;
  /** Erzwungenes Wetter (Tests, Konsole): null = natürlicher Verlauf */
  weatherOverride: number | null = null;
  /** Hauptmenü: die Insel läuft im Hintergrund, die Kamera kreist langsam */
  menu = false;
  private menuT = 0;
  private fpsT = 0;
  private fpsN = 0;

  constructor(readonly canvas: HTMLCanvasElement, readonly seed: number, quality: Quality, save: SaveData | null) {
    this.q = QUALITY[quality];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'niedrig', powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.q.pr));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = this.q.atmo.cascades.length > 0;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.world = new World(seed, quality === 'niedrig' ? 0.35 : quality === 'hoch' ? 0.8 : 1.2);
    // Pyramiden und Ruinen: begehbar wie Bauteile
    this.boxes.push(...this.world.landmarkBoxes);
    this.world.onThunder = (delay) => setTimeout(() => sfx.thunder(), delay * 1000);
    this.world.atmo.configure(this.q.atmo);
    // Rohstoffe hinter dem Nebel nicht zeichnen, Schatten nur so weit, wie die Kaskaden reichen (Mitte vor dem Auge, halbe Breite r)
    this.world.setLodRanges(this.q.view, this.q.atmo.cascades.length ? Math.max(...this.q.atmo.cascades) * 2 + 25 : 0);
    this.world.view = this.camera;
    this.post = new PostFx(this.renderer, this.world.scene, this.camera, this.q.atmo.ao, quality === 'niedrig' ? 0 : 4);
    this.world.scene.add(this.camera);
    this.player = new Player(this.camera);
    this.player.slope = (x, z) => this.world.slopeVec(x, z);
    // Kamera von hinten: nicht in Felsen, Stämme oder Bauteile
    this.player.camSolid = (x, y, z) => {
      const id = this.world.blockingNode(x, z, 0.15);
      if (id >= 0 && y < this.world.nodes[id].y + (this.world.nodes[id].kind === 'baum' ? 7 : 2.1)) return true;
      return this.boxes.some((b) => Math.abs(x - b.x) < b.hx + 0.1 && Math.abs(y - b.y) < b.hy + 0.1 && Math.abs(z - b.z) < b.hz + 0.1);
    };
    this.rand = rng(seed + 99);
    this.avatar = new Avatar();
    this.world.scene.add(this.avatar.root);

    // Fester Pool von Feuerlichtern, damit sich die Shader beim Bauen eines Feuers nicht neu übersetzen
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xff8a3a, 0, 16, 1.6);
      this.fireLights.push(l);
      this.world.scene.add(l);
    }

    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x7fff7f, transparent: true, opacity: 0.4, depthWrite: false }));
    this.ghost.visible = false;
    this.world.scene.add(this.ghost);

    this.hud = new Hud({
      craft: (r) => this.enqueue(r),
      swap: (a, b) => {
        this.inv.swap(a, b);
        this.refreshPanel();
      },
      use: (i) => this.useSlot(i),
      select: (i) => {
        this.hot = i;
        this.refreshPanel();
      },
      toChest: (i) => this.moveToChest(i),
      fromChest: (i) => this.moveFromChest(i),
      spend: (k) => {
        if (spendPoint(this.progress, k)) this.hud.log(`${STAT_NAME[k]} verbessert.`, 'good');
        this.refreshPanel();
      }
    });
    this.hud.onRefresh(() => this.refreshPanel());

    if (save) this.load(save);
    else this.fresh();

    this.bindInput();
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  // ---------- Start, Laden, Speichern ----------

  private fresh(): void {
    const s = this.world.freeSpot(findSpawn(this.seed).x, findSpawn(this.seed).z);
    this.player.pos.set(s.x, this.world.groundAt(s.x, s.z), s.z);
    // Blick zur Inselmitte
    this.player.yaw = Math.atan2(s.x, s.z);
    for (let i = 0; i < WILD_TARGET; i++) this.spawnWild(true);
    this.hud.log('Du bist an einem fremden Strand aufgewacht.', '');
    this.hud.log('Sammle Holz, Stein und Faser und öffne mit Tab das Fertigen.', 'good');
  }

  private load(d: SaveData): void {
    this.time = d.time;
    this.day = d.day;
    this.player.pos.set(d.player.x, d.player.y, d.player.z);
    this.player.yaw = d.player.yaw;
    this.vitals = { ...d.vitals };
    this.inv.restore(d.inv);
    this.hot = d.hot;
    this.bed = d.bed;
    this.progress = d.progress;
    for (const c of d.creatures) if (c.mode === 'geritten') c.mode = 'warten';
    for (const s of d.structures) this.addStructure(s);
    setUidBase(Math.max(0, ...d.creatures.map((c) => c.uid)) + 1);
    for (const c of d.creatures) this.addCreature(c);
    for (const [id, t] of d.depleted) if (this.world.nodes[id]) this.world.depleteNode(id, t);
    for (const b of d.bags) this.dropBag(b.x, b.z, b.items);
    this.hud.log(`Spielstand von Tag ${d.day} geladen.`, 'good');
  }

  snapshot(): SaveData {
    return {
      v: SAVE_VERSION,
      seed: this.seed,
      savedAt: Date.now(),
      time: this.time,
      day: this.day,
      player: { x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z, yaw: this.player.yaw },
      vitals: { ...this.vitals },
      inv: this.inv.snapshot(),
      hot: this.hot,
      bed: this.bed,
      structures: this.structures.map((s) => ({ ...s })),
      creatures: this.creatures.filter((c) => c.mode !== 'tot').map((c) => ({ ...c })),
      depleted: [...this.world.regrow.entries()],
      bags: this.bags.map((b) => ({ x: b.x, z: b.z, items: b.items })),
      progress: structuredClone(this.progress)
    };
  }

  save(quiet = false): void {
    try {
      localStorage.setItem(SAVE_KEY, serialize(this.snapshot()));
      if (!quiet) this.hud.log('Gespeichert.', 'good');
    } catch {
      this.hud.log('Speichern fehlgeschlagen (Speicher voll oder gesperrt).', 'bad');
    }
  }

  // ---------- Eingabe ----------

  private bindInput(): void {
    addEventListener('keydown', (e) => {
      if (this.dead || this.menu) return;
      if (e.code === 'Tab' || e.code === 'KeyI') {
        e.preventDefault();
        this.togglePanel('inv');
        return;
      }
      if (e.code === 'KeyM') return this.togglePanel('map');
      if (e.code === 'Escape' && this.panel) return this.closePanel();
      if (this.paused || this.panel) return;
      this.player.keys.add(e.code);
      if (e.code.startsWith('Digit')) {
        const n = Number(e.code.slice(5)) - 1;
        if (n >= 0 && n < HOTBAR) this.hot = n;
      }
      if (e.code === 'KeyE') {
        if (this.riding) this.dismount();
        else this.interact();
      }
      if (e.code === 'KeyF') {
        if (this.riding) this.rideBreath();
        else this.useSlot(this.hot);
      }
      if (e.code === 'KeyR') this.rotStep = (this.rotStep + 1) % 4;
      if (e.code === 'KeyC') this.commandPet();
      if (e.code === 'KeyV') this.setView(this.player.view === 'third' ? 'first' : 'third');
      if (e.code === 'Space') e.preventDefault();
    });
    addEventListener('keyup', (e) => this.player.keys.delete(e.code));
    addEventListener('blur', () => this.player.keys.clear());
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.paused || this.dead || this.panel || this.menu) return;
      if (document.pointerLockElement !== this.canvas) {
        this.lock();
        return;
      }
      if (e.button === 0) {
        this.mouseDown = true;
        this.primary();
      }
      if (e.button === 2) this.useSlot(this.hot);
    });
    addEventListener('mouseup', () => (this.mouseDown = false));
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      // Chromium meldet unter Pointer Lock gelegentlich riesige Sprünge (z. B. beim Klicken); die würden die Sicht
      // herumreissen. Echte Handbewegungen liegen pro Ereignis weit unter 250 px.
      if (document.pointerLockElement === this.canvas && Math.abs(e.movementX) < 250 && Math.abs(e.movementY) < 250) this.player.look(e.movementX, settings.invertY ? -e.movementY : e.movementY, 0.0022 * settings.sens);
    });
    addEventListener('wheel', (e) => {
      if (this.paused || this.panel) return;
      this.hot = (this.hot + (e.deltaY > 0 ? 1 : HOTBAR - 1)) % HOTBAR;
    });
    document.addEventListener('pointerlockchange', () => {
      // Esc im Spiel gibt den Mauszeiger frei: dann pausieren, ausser ein Fenster wurde absichtlich geöffnet
      if (document.pointerLockElement !== this.canvas && !this.panel && !this.dead && !this.paused && !this.menu) this.pause(true);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.save(true);
    });
  }

  lock(): void {
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => {});
    } catch {
      /* Pointer Lock nicht verfügbar (z. B. in Tests) */
    }
  }

  pause(on: boolean): void {
    this.paused = on;
    this.player.keys.clear();
    document.getElementById('pause')!.hidden = !on;
    if (on) {
      document.getElementById('pause-info')!.textContent = `Tag ${this.day}, ${clockLabel(this.time)} · ${this.structures.length} Bauteile · ${this.creatures.filter((c) => c.tamed).length} gezähmte Tiere`;
      this.save(true);
    } else this.lock();
  }

  private togglePanel(p: 'inv' | 'map'): void {
    if (this.paused) return;
    if (this.panel === p) return this.closePanel();
    this.panel = p;
    this.player.keys.clear();
    document.getElementById('inventory')!.hidden = p !== 'inv';
    document.getElementById('map')!.hidden = p !== 'map';
    if (document.pointerLockElement) document.exitPointerLock();
    this.refreshPanel();
  }

  closePanel(): void {
    this.panel = null;
    this.chest = null;
    this.hud.clearPick();
    document.getElementById('inventory')!.hidden = true;
    document.getElementById('map')!.hidden = true;
    this.lock();
  }

  private refreshPanel(): void {
    if (this.panel === 'inv') {
      const d = derived(this.progress);
      const shown: Record<StatId, string> = { leben: `${d.maxHealth}`, ausdauer: `${d.maxStamina}`, gewicht: `${d.maxWeight}`, nahkampf: `${Math.round(d.melee * 100)} %`, kaelte: `${Math.round(d.coldResist * 100)} %` };
      this.hud.inventory(this.inv, this.hot, this.stations(), this.chest ? (this.chest.store as { id: ItemId; n: number }[]) : null, this.progress, shown);
    }
    if (this.panel === 'map') {
      const marks = [
        ...this.creatures.filter((c) => c.tamed).map((c) => ({ x: c.x, z: c.z, color: '#7fb35a', label: SPECIES[c.species].name })),
        ...this.bags.map((b) => ({ x: b.x, z: b.z, color: '#d65a45', label: 'Beutel' })),
        ...(this.bed ? [{ x: this.bed.x, z: this.bed.z, color: '#e8d27a', label: 'Schlafplatz' }] : [])
      ];
      this.hud.map(this.seed, { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw }, marks);
    }
    this.hud.hotbar(this.inv, this.hot);
  }

  // ---------- Hauptschleife ----------

  start(): void {
    this.clock.start();
    const loop = () => {
      this.rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.1, this.clock.getDelta());
      if (this.menu) this.menuStep(dt);
      else this.step(dt);
      this.sound(dt);
      // Beim Sprinten weitet sich das Sichtfeld leicht
      const fovGoal = settings.fov + (!this.menu && this.player.sprinting && this.player.moving ? 7 : 0);
      if (Math.abs(this.camera.fov - fovGoal) > 0.01) {
        this.camera.fov += (fovGoal - this.camera.fov) * Math.min(1, dt * 6);
        this.camera.updateProjectionMatrix();
      }
      this.post.render();
      this.fpsN++;
      this.fpsT += dt;
      if (this.fpsT > 0.5) {
        const el = document.getElementById('fps');
        if (el) {
          el.hidden = !settings.fps || this.menu;
          el.textContent = `${Math.round(this.fpsN / this.fpsT)} FPS`;
        }
        this.fpsT = 0;
        this.fpsN = 0;
      }
    };
    loop();
  }

  stop(): void {
    cancelAnimationFrame(this.rafId);
  }

  /** Hauptmenü: Kamerafahrt um den Startplatz, Morgenlicht, Wellen und Wind laufen weiter */
  private menuStep(dt: number): void {
    this.menuT += dt;
    this.time = 0.3 + Math.sin(this.menuT * 0.02) * 0.04;
    const p = this.player.pos;
    const a = this.menuT * 0.045 + 0.6;
    const r = 34;
    const cx = p.x + Math.cos(a) * r;
    const cz = p.z + Math.sin(a) * r;
    const cy = Math.max(this.world.groundAt(cx, cz), 0) + 14 + Math.sin(this.menuT * 0.1) * 3;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(p.x, p.y + 4, p.z);
    this.world.tickFx(dt);
    this.updateAvatar(dt);
    // Tiere hinter dem Nebel nicht zeichnen (im Spiel erledigt das tickCreatures)
    for (const c of this.creatures) {
      const m = this.models.get(c.uid);
      if (m) m.root.visible = Math.hypot(c.x - p.x, c.z - p.z) < this.q.view;
    }
    this.world.updateSky(this.time, p, this.q.view, this.day);
    this.camera.far = this.q.view * 1.2 + 900;
  }

  step(dt: number): void {
    const frozen = this.paused || this.dead;
    if (!frozen) {
      this.time += dt / DAY_LENGTH;
      if (this.time >= 1) {
        this.time -= 1;
        this.day += 1;
        this.hud.log(`Tag ${this.day} beginnt.`, '');
      }
      const pd = derived(this.progress);
      this.weight = this.inv.slots.reduce((w, sl) => w + (sl ? ITEMS[sl.id].weight * sl.n : 0), 0);
      const over = this.weight > pd.maxWeight;
      if (this.riding) this.rideStep(dt);
      else this.player.update(dt, (x, z) => this.world.groundAt(x, z), this.boxes, over ? 0 : this.vitals.stamina, over ? 0.45 : 1, (x, z, r) => this.solidForPlayer(x, z, r));
      const night = isNight(this.time);
      // Wärme: Lagerfeuer oder eine gezähmte Glutmähne in der Nähe
      const nearFire = this.nearKind('lagerfeuer', 6) || this.creatures.some((c) => c.tamed && SPECIES[c.species].fire && c.mode !== 'tot' && Math.hypot(c.x - this.player.pos.x, c.z - this.player.pos.z) < 7);
      this.burning = Math.max(0, this.burning - dt);
      const dmg = tickVitals(this.vitals, { dt, sprinting: this.player.sprinting, moving: this.player.moving, cold: (night || this.world.rain > 0.5) && !this.underRoof(), nearFire, inWater: this.player.inWater, coldResist: pd.coldResist, healthScale: pd.maxHealth / 100, staminaScale: pd.maxStamina / 100, burning: this.burning > 0 && !this.player.inWater });
      if (dmg > 0) this.lastCause = this.burning > 0 ? 'Verbrannt.' : this.vitals.hunger <= 0 ? 'Verhungert.' : this.vitals.thirst <= 0 ? 'Verdurstet.' : 'Erfroren.';
      this.world.tickRegrow(dt);
      this.world.tickFx(dt);
      this.tickCreatures(dt, night);
      this.tickCrafting(dt);
      this.attackCd = Math.max(0, this.attackCd - dt);
      if (this.mouseDown && this.attackCd === 0 && !this.ghostKind) this.primary();
      this.tickBreaths(dt);
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 6;
        if (this.creatures.filter((c) => !c.tamed && c.mode !== 'tot').length < WILD_TARGET) this.spawnWild(false);
      }
      this.saveTimer += dt;
      if (this.saveTimer > 45) {
        this.saveTimer = 0;
        this.save(true);
      }
      if (this.vitals.health <= 0) this.die(this.lastCause || 'Gestorben.');
    }
    this.updateTarget();
    this.updateGhost();
    this.updateHeld(dt);
    this.updateAvatar(dt);
    this.updateFires(dt);
    const rainGoal = this.weatherOverride ?? this.world.rainAt(this.day, this.time);
    this.world.rain += (rainGoal - this.world.rain) * Math.min(1, dt * (this.weatherOverride !== null ? 5 : 0.15));
    this.world.updateSky(this.time, this.player.pos, this.q.view, this.day);
    this.camera.far = this.q.view * 1.2 + 900;
    const pdv = derived(this.progress);
    this.hud.vitals(this.vitals, pdv.maxHealth, pdv.maxStamina, this.weight, pdv.maxWeight);
    this.hud.level(this.progress);
    const r = this.riding;
    this.hud.mount(r ? { name: `${r.name ?? SPECIES[r.species].name} · Stufe ${r.level}`, health: r.health / stats(r).health, fire: SPECIES[r.species].fire ? (this.fireEnergy.get(r.uid) ?? 100) / 100 : null } : null);
    this.hud.clock(clockLabel(this.time) + (this.world.rain > 0.75 ? ' · Gewitter' : this.world.rain > 0.3 ? ' · Regen' : this.world.mist > 0.6 ? ' · Nebel' : ''), this.day);
    this.hud.compass(this.player.yaw);
    this.hud.hotbar(this.inv, this.hot);
    const job = this.queue[0];
    this.hud.craftProgress(job ? ITEMS[job.r.out].name : null, job ? 1 - job.left / job.r.time : 0, this.queue.length);
    if (this.panel === 'map') this.refreshPanel();
  }

  private resize(): void {
    const w = innerWidth;
    const h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.post.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- Ziel, Interaktion, Kampf ----------

  private selected(): Slot | null {
    return this.inv.slots[this.hot];
  }

  /** Ausgangspunkt fürs Zielen: in der Ansicht von hinten die Kameralinie auf Höhe der Figur, sonst die Augen */
  private aimOrigin(): THREE.Vector3 {
    if (this.player.view === 'first' || this.riding) return this.player.eye();
    const fwd = this.player.forward();
    return this.camera.position.clone().addScaledVector(fwd, this.player.camDist);
  }

  private updateTarget(): void {
    const eye = this.aimOrigin();
    const fwd = this.player.forward();
    let best: Target | null = null;
    const consider = (p: THREE.Vector3, radius: number, reach: number, t: Target) => {
      const to = p.clone().sub(eye);
      const along = to.dot(fwd);
      if (along < 0 || along > reach + radius) return;
      const perp = to.addScaledVector(fwd, -along).length();
      if (perp > radius) return;
      t.dist = along;
      if (!best || along < best.dist) best = t;
    };
    const v = new THREE.Vector3();
    for (const n of this.world.nodes) {
      if (Math.abs(n.x - eye.x) > 8 || Math.abs(n.z - eye.z) > 8 || this.world.hits[n.id] <= 0) continue;
      const g = this.world.groundAt(n.x, n.z);
      // Baumstamm: Zielpunkt auf Brusthöhe, sonst die Mitte des Körpers
      const y = n.kind === 'baum' ? Math.min(eye.y, g + 2.5) : g + 0.5 * n.scale;
      consider(v.set(n.x, y, n.z), n.kind === 'baum' ? 0.7 : 0.95 * n.scale, REACH, { kind: 'node', id: n.id, dist: 0 });
    }
    for (const c of this.creatures) {
      if (c.mode === 'tot' || c === this.riding) continue;
      const s = SPECIES[c.species].size;
      consider(v.set(c.x, this.creatureBase(c) + 0.9 * s, c.z), 0.95 * s, REACH + 0.5, { kind: 'creature', c, dist: 0 });
    }
    for (const s of this.structures) {
      if (GRID_KINDS.includes(s.kind)) continue;
      consider(v.set(s.x, s.y + 0.5, s.z), 0.9, REACH, { kind: 'structure', s, dist: 0 });
    }
    this.bags.forEach((b, i) => consider(v.set(b.x, this.world.groundAt(b.x, b.z) + 0.3, b.z), 0.7, REACH, { kind: 'bag', i, dist: 0 }));
    if (!best) {
      // Wasser: auf die Oberfläche schauen oder darin stehen
      const ground = this.world.groundAt(this.player.pos.x, this.player.pos.z);
      if (ground < 0.05 && this.player.pos.y < 0.4) best = { kind: 'water', dist: 0 };
      else if (fwd.y < -0.15) {
        const t = -eye.y / fwd.y;
        if (t > 0 && t < REACH + 1.5) {
          const wx = eye.x + fwd.x * t;
          const wz = eye.z + fwd.z * t;
          if (this.world.groundAt(wx, wz) < -0.05) best = { kind: 'water', dist: t };
        }
      }
    }
    this.target = best;
    this.describeTarget();
  }

  private describeTarget(): void {
    const t = this.target;
    const sel = this.selected();
    const selDef = sel ? ITEMS[sel.id] : null;
    if (this.ghostKind) {
      this.hud.target(null);
      const p = this.placement;
      this.hud.prompt(p ? (p.ok ? `<kbd>Klick</kbd>${PLACE_LABEL[this.ghostKind]} platzieren · <kbd>R</kbd>drehen` : `${PLACE_LABEL[this.ghostKind]}: ${p.reason}`) : '');
      return;
    }
    if (!t) {
      this.hud.target(null);
      this.hud.prompt('');
      return;
    }
    switch (t.kind) {
      case 'node': {
        const n = this.world.nodes[t.id];
        const tool = selDef?.tool;
        const need = n.kind === 'erz' && tool?.kind !== 'hacke' ? ' (braucht eine Hacke)' : '';
        this.hud.target(NODE_LABEL[n.kind], this.world.hits[t.id] / ({ baum: 6, busch: 2, faser: 1, stein: 5, erz: 6 } as const)[n.kind]);
        this.hud.prompt(`<kbd>Klick</kbd>${n.kind === 'baum' ? 'Fällen' : n.kind === 'busch' || n.kind === 'faser' ? 'Pflücken' : 'Abbauen'}${need}`);
        break;
      }
      case 'creature': {
        const c = t.c;
        const sp = SPECIES[c.species];
        const st = stats(c);
        const food = ITEMS[sp.tameFood].name;
        const ko = c.mode === 'bewusstlos';
        const name = `${c.tamed ? (c.name ?? sp.name) : sp.name} · Stufe ${c.level}${c.tamed ? (c.saddled ? ' · gesattelt' : ' · zahm') : ko ? ' · bewusstlos' : ''}`;
        let info = '';
        if (ko) info = `Zähmung ${Math.floor(c.tame * 100)} % · Wirksamkeit ${Math.round(c.eff * 100)} % · Vorrat: ${c.stash} ${food}`;
        else if (!c.tamed && sp.tameMethod === 'passiv' && c.tame > 0) info = `Zähmung ${Math.floor(c.tame * 100)} %`;
        else if (!c.tamed) info = sp.tameMethod === 'betaeuben' ? `Zähmen: bewusstlos schlagen, dann ${food}` : `Zähmen: wach mit ${food} füttern`;
        else info = `Schaden ${st.damage.toFixed(0)} · ${c.mode === 'warten' ? 'wartet' : 'folgt'}`;
        this.hud.creature({ name, health: c.health / st.health, torpor: c.tamed ? null : c.torpor / st.torpor, tame: ko || (sp.tameMethod === 'passiv' && c.tame > 0) ? c.tame : null, info });
        let prompt: string;
        if (c.tamed) {
          const saddle = sp.saddle;
          const ride = saddle && c.saddled ? '<kbd>E</kbd>aufsteigen' : saddle && this.inv.count(saddle) ? `<kbd>E</kbd>${ITEMS[saddle].name} anlegen` : `<kbd>E</kbd>füttern mit ${food}`;
          prompt = `${ride} · <kbd>C</kbd>${c.mode === 'warten' ? 'folgen' : 'warten'}`;
        } else if (ko) {
          prompt = `<kbd>E</kbd>${sel?.id === 'daemmerbeere' ? 'Dämmerbeere geben (hält im Schlaf)' : `${food} in den Vorrat${this.inv.count(sp.tameFood) ? '' : ' (fehlt)'}`}`;
        } else {
          const k = ITEMS[sel?.id ?? 'holz'].tool?.kind;
          prompt = `<kbd>Klick</kbd>${k === 'knueppel' || k === 'blasrohr' ? 'betäuben' : 'angreifen'}${sp.tameMethod === 'passiv' ? ` · <kbd>E</kbd>füttern mit ${food}` : ''}`;
        }
        this.hud.prompt(prompt);
        break;
      }
      case 'structure': {
        const s = t.s;
        this.hud.target(PLACE_LABEL[s.kind]);
        const act: Partial<Record<PlaceKind, string>> = { truhe: '<kbd>E</kbd>öffnen', schlafmatte: `<kbd>E</kbd>${isNight(this.time) ? 'schlafen bis zum Morgen' : 'als Schlafplatz wählen'}`, lagerfeuer: '<kbd>E</kbd>Braten zubereiten (Tab)', werkbank: '<kbd>E</kbd>Fertigen', schmelzofen: '<kbd>E</kbd>Erz schmelzen (Tab)' };
        this.hud.prompt(act[s.kind] ?? '');
        break;
      }
      case 'bag':
        this.hud.target('Beutel');
        this.hud.prompt('<kbd>E</kbd>aufheben');
        break;
      case 'water':
        this.hud.target(null);
        this.hud.prompt(sel?.id === 'feldflasche' ? '<kbd>E</kbd>Feldflasche füllen' : '<kbd>E</kbd>trinken');
        break;
    }
  }

  /** Linke Maustaste: platzieren, abbauen oder angreifen */
  primary(): void {
    if (this.riding) {
      if (this.attackCd > 0) return;
      this.attackCd = 0.8;
      return this.rideBite();
    }
    if (this.ghostKind) return this.place();
    if (this.attackCd > 0) return;
    this.attackCd = 0.5;
    this.swing = 1;
    const t = this.target;
    // Rohstoffe werden mit einem Hieb von oben abgebaut, Tiere seitlich geschlagen
    this.avatar.anim?.once(t?.kind === 'node' ? 'abbauen' : 'schlag', 1.3);
    const sel = this.selected();
    const tool = sel ? ITEMS[sel.id].tool : undefined;
    if (tool?.kind === 'blasrohr') return this.shoot(tool.torpor ?? 0, tool.damage);
    if (!t) return;
    if (t.kind === 'node') {
      const n = this.world.nodes[t.id];
      const got = harvestYield(n.kind, tool);
      this.giveAll(got);
      if (tool) this.wearSelected();
      (n.kind === 'baum' ? sfx.wood : n.kind === 'busch' || n.kind === 'faser' ? sfx.leaves : sfx.stone)();
      this.xp(n.kind === 'erz' ? 3 : n.kind === 'baum' || n.kind === 'stein' ? 2 : 1);
      if (this.world.hitNode(t.id, this.player.pos) && n.kind === 'baum') this.hud.log('Der Baum fällt.', '');
      if (!tool && (n.kind === 'stein' || n.kind === 'erz' || n.kind === 'baum') && this.rand() < 0.25) this.hurtPlayer(1, 'Mit blossen Händen …');
    } else if (t.kind === 'creature') {
      const c = t.c;
      if (c.tamed) return void this.hud.log('Du schlägst nicht nach deinem eigenen Tier.', 'bad');
      const melee = derived(this.progress).melee;
      // Fäuste und Knüppel betäuben, Klingen verletzen
      const dmg = (tool ? tool.damage * (tool.kind === 'waffe' || tool.kind === 'knueppel' ? 1 : 0.6) : 5) * melee;
      const torpor = (tool?.torpor ?? (tool ? 0 : 7)) * melee;
      sfx.hit();
      if (tool) this.wearSelected();
      this.strike(c, dmg, torpor);
    }
  }

  /** Blasrohr: Dämmerpfeil entlang der Blickrichtung, trifft das erste Tier bis 40 m */
  private shoot(torpor: number, damage: number): void {
    if (!this.inv.remove('daemmerpfeil', 1)) return void this.hud.log('Keine Dämmerpfeile.', 'bad');
    this.attackCd = 1.1;
    this.wearSelected();
    sfx.dart();
    const eye = this.aimOrigin();
    const fwd = this.player.forward();
    let hit: CreatureState | null = null;
    let best = 40;
    for (const c of this.creatures) {
      if (c.mode === 'tot' || c.tamed) continue;
      const s = SPECIES[c.species].size;
      const center = new THREE.Vector3(c.x, this.creatureBase(c) + 0.9 * s, c.z);
      const to = center.sub(eye);
      const along = to.dot(fwd);
      if (along < 0 || along > best) continue;
      if (to.addScaledVector(fwd, -along).length() < 1.3 * s) {
        best = along;
        hit = c;
      }
    }
    // Leuchtspur des Pfeils
    const end = eye.clone().addScaledVector(fwd, hit ? best : 40);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([eye.clone().addScaledVector(fwd, 0.8).add(new THREE.Vector3(0, -0.15, 0)), end]), new THREE.LineBasicMaterial({ color: 0x9fb4ff, transparent: true, opacity: 0.9 }));
    this.world.scene.add(line);
    setTimeout(() => {
      this.world.scene.remove(line);
      line.geometry.dispose();
    }, 180);
    if (!hit) return;
    const melee = derived(this.progress).melee;
    this.strike(hit, damage, torpor * melee);
    if (hit.mode !== 'bewusstlos' && hit.mode !== 'tot') this.hud.log(`Treffer: ${SPECIES[hit.species].name} betäubt ${Math.round((hit.torpor / stats(hit).torpor) * 100)} %`, '');
  }

  /** Treffer an einer wilden Kreatur durch Spieler oder Reittier */
  private strike(c: CreatureState, dmg: number, torpor: number): void {
    const res = hurt(c, dmg, torpor);
    this.models.get(c.uid)?.anim?.once('treffer');
    if (res === 'tot') this.kill(c);
    if (res === 'bewusstlos') {
      this.hud.log(`${SPECIES[c.species].name} (Stufe ${c.level}) ist bewusstlos. Gib ihm ${ITEMS[SPECIES[c.species].tameFood].name} mit E.`, 'good');
      this.xp(5);
    }
  }

  xp(n: number): void {
    const up = gainXp(this.progress, n);
    if (up > 0) {
      this.hud.log(`Stufe ${this.progress.level} erreicht! Punkte im Inventar (Tab) verteilen.`, 'good');
      sfx.tame();
    }
  }

  private wearSelected(): void {
    if (this.inv.wear(this.hot)) this.hud.log('Dein Werkzeug ist zerbrochen.', 'bad');
  }

  private giveAll(items: Partial<Record<ItemId, number>>): void {
    for (const [id, n] of Object.entries(items) as [ItemId, number][]) {
      if (!n) continue;
      const left = this.inv.add(id, n);
      if (left < n) this.hud.gain(ITEMS[id].name, n - left);
      if (left > 0) this.hud.log(`Inventar voll: ${left} ${ITEMS[id].name} verloren`, 'bad');
    }
  }

  private kill(c: CreatureState): void {
    const sp = SPECIES[c.species];
    this.hud.log(`${sp.name} erlegt.`, 'good');
    this.giveAll(sp.loot);
    this.xp(10 + c.level * 3);
  }

  /** Taste E */
  interact(): void {
    const t = this.target;
    const sel = this.selected();
    if (!t) return;
    if (t.kind === 'water') {
      if (sel?.id === 'feldflasche') {
        this.inv.slots[this.hot] = { id: 'feldflasche_voll', n: 1 };
        this.hud.log('Feldflasche gefüllt.', 'good');
      } else {
        this.vitals.thirst = clamp(this.vitals.thirst + 22, 0, 100);
        this.hud.log('Du trinkst.', '');
      }
      sfx.drink();
    } else if (t.kind === 'bag') {
      const b = this.bags[t.i];
      b.items = b.items.filter((s) => {
        const left = this.inv.add(s.id, s.n);
        if (left === 0 && s.dur !== undefined) {
          // Haltbarkeit zurückschreiben: das zuletzt hinzugefügte Werkzeug dieses Typs
          const slot = [...this.inv.slots].reverse().find((x) => x?.id === s.id);
          if (slot) slot.dur = s.dur;
        }
        s.n = left;
        return left > 0;
      });
      if (b.items.length === 0) {
        this.world.scene.remove(b.mesh);
        this.bags.splice(t.i, 1);
        this.hud.log('Beutel aufgehoben.', 'good');
      } else this.hud.log('Nicht alles hatte Platz.', 'bad');
    } else if (t.kind === 'creature') {
      const c = t.c;
      const sp = SPECIES[c.species];
      if (c.tamed) {
        // Sattel anlegen, aufsteigen oder füttern
        if (sp.saddle && c.saddled) return this.mount(c);
        if (sp.saddle && this.inv.remove(sp.saddle, 1)) {
          c.saddled = true;
          this.hud.log(`${ITEMS[sp.saddle].name} angelegt. Nochmals E zum Aufsteigen.`, 'good');
          sfx.place();
          return;
        }
        if (this.inv.remove(sp.tameFood, 1)) {
          const max = stats(c).health;
          c.health = Math.min(max, c.health + max * 0.3);
          this.hud.log(`${c.name ?? sp.name} frisst und erholt sich.`, 'good');
          sfx.eat();
        }
        return;
      }
      if (c.mode === 'bewusstlos' && sel?.id === 'daemmerbeere') {
        this.inv.removeAt(this.hot);
        c.torpor = Math.min(stats(c).torpor, c.torpor + 25);
        return void this.hud.log(`${sp.name} schläft tiefer.`, '');
      }
      if (!this.inv.count(sp.tameFood)) return void this.hud.log(`${sp.name} frisst nur ${ITEMS[sp.tameFood].name}.`, 'bad');
      const r = feed(c, sp.tameFood);
      if (r === 'unruhig') return void this.hud.log(`${sp.name} ist zu aufgebracht zum Fressen.`, 'bad');
      if (r === 'erst_betaeuben') return void this.hud.log(`${sp.name} lässt sich so nicht zähmen. Schlag es mit Fäusten oder einem Knüppel bewusstlos.`, 'bad');
      this.inv.remove(sp.tameFood, 1);
      sfx.eat();
      if (r === 'gezaehmt') this.onTamed(c);
      else if (r === 'eingelagert') this.hud.log(`${ITEMS[sp.tameFood].name} in den Vorrat gelegt (${c.stash}).`, '');
      else this.hud.log(`${sp.name} frisst (${Math.floor(c.tame * 100)} %).`, '');
    } else if (t.kind === 'structure') {
      const s = t.s;
      if (s.kind === 'truhe') {
        s.store ??= [];
        this.chest = s;
        this.togglePanel('inv');
      } else if (s.kind === 'schlafmatte') {
        this.bed = { x: s.x, z: s.z };
        if (isNight(this.time)) {
          if (this.time > 0.5) this.day += 1;
          this.time = 0.27;
          this.vitals.hunger = clamp(this.vitals.hunger - 15, 0, 100);
          this.vitals.thirst = clamp(this.vitals.thirst - 15, 0, 100);
          this.vitals.health = clamp(this.vitals.health + 30, 0, 100);
          this.hud.log('Du schläfst bis zum Morgen.', 'good');
        } else this.hud.log('Hier wachst du nach dem Tod wieder auf.', 'good');
      } else this.togglePanel('inv');
    }
  }

  private onTamed(c: CreatureState): void {
    const sp = SPECIES[c.species];
    const n = this.creatures.filter((x) => x.tamed && x.species === c.species).length;
    c.name = `${sp.name} ${n}`;
    this.hud.log(`${sp.name} ist gezähmt (Stufe ${c.level}) und folgt dir!`, 'good');
    sfx.tame();
    this.xp(20 + c.level * 5);
    const m = this.models.get(c.uid);
    if (m) (m.body.material as THREE.MeshStandardMaterial).emissive.setHex(0x1a2a10);
  }

  // ---------- Reiten ----------

  mount(c: CreatureState): void {
    this.riding = c;
    c.mode = 'geritten';
    this.player.vel.set(0, 0, 0);
    this.player.yaw = c.heading + Math.PI;
    if (!this.fireEnergy.has(c.uid)) this.fireEnergy.set(c.uid, 100);
    this.hud.log(`Du reitest ${c.name ?? SPECIES[c.species].name}. E steigt ab.`, 'good');
  }

  dismount(): void {
    const c = this.riding;
    if (!c) return;
    this.riding = null;
    if (c.mode !== 'tot') c.mode = 'warten';
    // Seitlich absteigen
    const x = c.x + Math.cos(this.player.yaw) * 2;
    const z = c.z - Math.sin(this.player.yaw) * 2;
    this.player.pos.set(x, this.world.groundAt(x, z) + 0.3, z);
    this.player.vel.set(0, 0, 0);
  }

  /** Steuerung des Reittiers: Maus lenkt, W/S fahren, Umschalt sprintet */
  private rideStep(dt: number): void {
    const c = this.riding!;
    if (c.mode === 'tot') return this.dismount();
    const st = stats(c);
    const k = this.player.keys;
    const f = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 0.4 : 0);
    const sprint = k.has('ShiftLeft') && f > 0;
    const speed = f * st.speed * (sprint ? 1.7 : 1.1);
    c.heading = this.player.yaw + Math.PI;
    const dx = Math.sin(c.heading);
    const dz = Math.cos(c.heading);
    const nx = c.x + dx * speed * dt;
    const nz = c.z + dz * speed * dt;
    const size = SPECIES[c.species].size;
    const flyer = SPECIES[c.species].flyer;
    if (flyer) {
      // Leertaste steigt, Strg sinkt; nach vorne fliegend hält es die Höhe
      const up = (k.has('Space') ? 1 : 0) - (k.has('ControlLeft') || k.has('KeyX') ? 1 : 0);
      c.alt = Math.min(60, Math.max(0, (c.alt ?? 0) + up * 7 * dt));
      const floor = Math.max(this.world.groundAt(nx, nz), 0) - Math.max(this.world.groundAt(c.x, c.z), 0);
      if ((c.alt ?? 0) < floor + 0.3 && (c.alt ?? 0) > 0.5) c.alt = floor + 0.3;
    }
    const airborne = flyer && (c.alt ?? 0) > 1;
    const blocked = this.creatureBlocked(c, nx, nz);
    // Reittiere schwimmen nicht, Flieger überqueren das Wasser
    if ((!blocked || airborne) && (this.world.groundAt(nx, nz) > 0.1 || airborne)) {
      c.x = nx;
      c.z = nz;
    }
    this.player.moving = f !== 0;
    this.player.sprinting = false;
    this.player.inWater = false;
    const m = this.models.get(c.uid)!;
    this.poseCreature(c, m, Math.abs(speed), false, performance.now() / 1000, dt);
    const seat = this.seatPos(c, m);
    this.player.pos.set(seat.x, seat.y + (EYE - PLAYER_HIP) - EYE, seat.z);
    const view = this.player.view;
    this.player.view = 'first';
    this.player.syncCamera();
    this.player.view = view;
    // Von hinten schaut die Kamera über das Tier, damit Kopf und Mähne nicht die Sicht nehmen
    if (view === 'third') this.player.pullBack(3.2 + size * 2.4, 0, 1.0 + size * 0.45);
    const e = this.fireEnergy.get(c.uid) ?? 100;
    this.fireEnergy.set(c.uid, Math.min(100, e + dt * 9));
    (c as CreatureState & { speedNow?: number }).speedNow = Math.abs(speed);
  }

  /** Feueratem der Glutmähne: Kegel von 10 m, trifft alles davor und setzt es in Brand */
  breathe(c: CreatureState, dir: THREE.Vector3, targets: (CreatureState | 'spieler')[]): void {
    const m = this.models.get(c.uid);
    const st = stats(c);
    m?.anim?.once('feuer');
    if (m) {
      const mouth = m.mouth.clone().multiplyScalar(modelScale(c.species)).applyAxisAngle(new THREE.Vector3(0, 1, 0), c.heading);
      const origin = new THREE.Vector3(c.x, Math.max(this.world.groundAt(c.x, c.z), -0.6), c.z).add(mouth);
      const geo = new THREE.ConeGeometry(1.8, 9, 10, 1, true);
      geo.translate(0, -4.5, 0);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xff5a1a, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const fx = new THREE.Mesh(geo, mat);
      // Heller Kern im Feuerkegel
      const core = new THREE.Mesh(geo.clone().scale(0.45, 0.45, 0.85), new THREE.MeshBasicMaterial({ color: 0xffd15a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      fx.add(core);
      fx.position.copy(origin);
      // Object3D.lookAt dreht +z zum Ziel; der Kegel läuft entlang +z
      fx.lookAt(origin.clone().add(dir));
      this.world.scene.add(fx);
      this.breaths.push({ mesh: fx, t: 0.9 });
    }
    sfx.fire();
    for (const t of targets) {
      if (t === 'spieler') {
        if (this.riding === c) continue;
        this.hurtPlayer(st.damage * 0.8, `Von einer ${SPECIES[c.species].name} verbrannt.`);
        this.burning = Math.max(this.burning, 3);
      } else if (!SPECIES[t.species].fire) {
        t.burn = Math.max(t.burn, 4);
        if (!t.tamed) this.strike(t, st.damage * 0.9, 0);
        else hurt(t, st.damage * 0.9);
      }
    }
  }

  /** Spieler auf einer Glutmähne: F speit Feuer in Blickrichtung */
  private rideBreath(): void {
    const c = this.riding;
    if (!c || !SPECIES[c.species].fire) return;
    const e = this.fireEnergy.get(c.uid) ?? 0;
    if (e < 35) return void this.hud.log('Die Glut muss sich erst wieder sammeln.', 'bad');
    this.fireEnergy.set(c.uid, e - 35);
    const dir = new THREE.Vector3(Math.sin(c.heading), 0, Math.cos(c.heading));
    const hits = this.creatures.filter((o) => {
      if (o === c || o.mode === 'tot' || o.tamed) return false;
      const v = new THREE.Vector3(o.x - c.x, 0, o.z - c.z);
      const d = v.length();
      return d < 11 && v.normalize().dot(dir) > 0.8;
    });
    this.breathe(c, dir, hits);
  }

  /** Reittier beisst, was vor ihm steht */
  private rideBite(): void {
    const c = this.riding!;
    const st = stats(c);
    const dir = new THREE.Vector3(Math.sin(c.heading), 0, Math.cos(c.heading));
    let best: CreatureState | null = null;
    let bd = 3 + SPECIES[c.species].size * 1.5;
    for (const o of this.creatures) {
      if (o === c || o.mode === 'tot' || o.tamed) continue;
      const v = new THREE.Vector3(o.x - c.x, 0, o.z - c.z);
      const d = v.length();
      if (d < bd && v.normalize().dot(dir) > 0.5) {
        bd = d;
        best = o;
      }
    }
    sfx.hit();
    this.models.get(c.uid)?.anim?.once('angriff', 1.2);
    if (best) this.strike(best, st.damage, 0);
  }

  private tickBreaths(dt: number): void {
    for (const b of [...this.breaths]) {
      b.t -= dt;
      for (const o of [b.mesh, ...b.mesh.children] as THREE.Mesh[]) (o.material as THREE.MeshBasicMaterial).opacity = Math.min(0.9, Math.max(0, b.t) * 1.4);
      b.mesh.scale.setScalar(1 + (0.9 - b.t) * 0.4);
      if (b.t <= 0) {
        this.world.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.children[0] as THREE.Mesh | undefined)?.geometry.dispose();
        this.breaths.splice(this.breaths.indexOf(b), 1);
      }
    }
  }

  /** Rechtsklick oder F: essen, trinken */
  useSlot(i: number): void {
    const s = this.inv.slots[i];
    if (!s) return;
    const def = ITEMS[s.id];
    if (!def.food) return;
    eat(this.vitals, def.food);
    if (s.id === 'feldflasche_voll') this.inv.slots[i] = { id: 'feldflasche', n: 1 };
    else this.inv.removeAt(i);
    if (def.food.health < 0) this.hud.log('Rohes Fleisch bekommt dir nicht gut.', 'bad');
    (s.id === 'feldflasche_voll' ? sfx.drink : sfx.eat)();
    this.refreshPanel();
  }

  private commandPet(): void {
    const t = this.target;
    let c = t?.kind === 'creature' && t.c.tamed ? t.c : null;
    if (!c) {
      // Sonst das nächste gezähmte Tier in 20 m
      let best = 20;
      for (const x of this.creatures) {
        const d = Math.hypot(x.x - this.player.pos.x, x.z - this.player.pos.z);
        if (x.tamed && x.mode !== 'tot' && d < best) {
          best = d;
          c = x;
        }
      }
    }
    if (!c) return;
    c.mode = c.mode === 'warten' ? 'folgen' : 'warten';
    this.hud.log(`${c.name ?? SPECIES[c.species].name}: ${c.mode === 'warten' ? 'wartet hier' : 'folgt dir'}`, '');
  }

  hurtPlayer(amount: number, cause: string): void {
    // Rohschaden in Lebenspunkten, gespeichert wird der Anteil am maximalen Leben
    this.vitals.health = clamp(this.vitals.health - (amount * 100) / derived(this.progress).maxHealth, 0, 100);
    this.lastCause = cause;
    sfx.hurt();
  }

  private die(cause: string): void {
    this.dismount();
    this.dead = true;
    if (document.pointerLockElement) document.exitPointerLock();
    const items = this.inv.slots.filter((s): s is Slot => !!s);
    if (items.length) this.dropBag(this.player.pos.x, this.player.pos.z, items);
    this.inv = new Inventory();
    this.queue = [];
    document.getElementById('death-cause')!.textContent = cause;
    document.getElementById('death')!.hidden = false;
  }

  respawn(): void {
    const sp = findSpawn(this.seed);
    const p = this.bed ?? this.world.freeSpot(sp.x, sp.z);
    this.player.pos.set(p.x, this.world.groundAt(p.x, p.z) + 1, p.z);
    this.player.vel.set(0, 0, 0);
    this.vitals = { ...freshVitals(), hunger: 60, thirst: 60 };
    this.dead = false;
    document.getElementById('death')!.hidden = true;
    this.lock();
  }

  private dropBag(x: number, z: number, items: Slot[]): void {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0x8a5a2b, emissive: 0x552200, flatShading: true }));
    mesh.position.set(x, this.world.groundAt(x, z) + 0.3, z);
    this.world.scene.add(mesh);
    this.bags.push({ x, z, items: items.map((s) => ({ ...s })), mesh });
  }

  // ---------- Fertigen und Truhen ----------

  stations(): Set<Station> {
    const set = new Set<Station>(['hand']);
    for (const k of ['werkbank', 'lagerfeuer', 'schmelzofen'] as const) if (this.nearKind(k, 5)) set.add(k);
    return set;
  }

  private nearKind(kind: PlaceKind, r: number): boolean {
    return this.structures.some((s) => s.kind === kind && Math.hypot(s.x - this.player.pos.x, s.z - this.player.pos.z) < r);
  }

  private underRoof(): boolean {
    return this.structures.some((s) => (s.kind === 'decke' || s.kind === 'dach') && Math.abs(s.x - this.player.pos.x) < GRID / 2 && Math.abs(s.z - this.player.pos.z) < GRID / 2 && s.y > this.player.pos.y);
  }

  enqueue(r: Recipe): boolean {
    if (!this.stations().has(r.station) || !this.inv.canCraft(r)) return false;
    for (const [id, n] of Object.entries(r.needs) as [ItemId, number][]) this.inv.remove(id, n);
    this.queue.push({ r, left: r.time });
    this.refreshPanel();
    return true;
  }

  private tickCrafting(dt: number): void {
    const job = this.queue[0];
    if (!job) return;
    job.left -= dt;
    if (job.left > 0) return;
    this.queue.shift();
    const left = this.inv.add(job.r.out, job.r.count);
    if (left > 0) this.dropBag(this.player.pos.x, this.player.pos.z, [{ id: job.r.out, n: left }]);
    this.hud.log(`Gefertigt: ${ITEMS[job.r.out].name}${left ? ' (Inventar voll, liegt im Beutel)' : ''}`, 'good');
    sfx.craft();
    this.refreshPanel();
  }

  private moveToChest(i: number): void {
    const s = this.inv.slots[i];
    if (!s || !this.chest) return;
    const store = (this.chest.store ??= []);
    if (store.length >= 16) return void this.hud.log('Die Truhe ist voll.', 'bad');
    store.push({ ...s });
    this.inv.slots[i] = null;
    this.refreshPanel();
  }

  private moveFromChest(i: number): void {
    const store = this.chest?.store;
    const s = store?.[i];
    if (!store || !s) return;
    const free = this.inv.slots.findIndex((x) => !x);
    if (free < 0) return void this.hud.log('Inventar voll.', 'bad');
    this.inv.slots[free] = { id: s.id as ItemId, n: s.n, dur: s.dur };
    store.splice(i, 1);
    this.refreshPanel();
  }

  // ---------- Bauen ----------

  private updateGhost(): void {
    const sel = this.selected();
    const kind = sel ? ITEMS[sel.id].place : undefined;
    if (!kind || this.panel || this.dead) {
      this.ghost.visible = false;
      this.ghostKind = null;
      this.placement = null;
      return;
    }
    if (this.ghostKind !== kind) {
      this.ghostKind = kind;
      this.ghost.geometry = this.geometryFor(kind);
    }
    const aim = this.aimPoint(GRID_KINDS.includes(kind) ? 7 : 4.5);
    if (!aim) {
      this.ghost.visible = false;
      this.placement = null;
      return;
    }
    const p = snap(kind, aim, this.player.yaw, this.rotStep, (x, z) => this.world.groundAt(x, z), this.structures);
    // Nicht in sich selbst bauen
    if (p.ok && GRID_KINDS.includes(kind) && Math.abs(p.x - this.player.pos.x) < (kind === 'wand' || kind === 'zaun' || kind === 'fenster' ? 0.6 : GRID / 2 + 0.3) && Math.abs(p.z - this.player.pos.z) < (kind === 'wand' || kind === 'zaun' || kind === 'fenster' ? 0.6 : GRID / 2 + 0.3) && kind !== 'decke' && kind !== 'dach' && Math.abs(p.y - this.player.pos.y) < 2) {
      p.ok = false;
      p.reason = 'Du stehst im Weg';
    }
    this.placement = p;
    this.ghost.visible = true;
    this.ghost.position.set(p.x, p.y, p.z);
    this.ghost.rotation.y = (p.rot * Math.PI) / 2;
    (this.ghost.material as THREE.MeshBasicMaterial).color.setHex(p.ok ? 0x7fff7f : 0xff6a5a);
  }

  /** Punkt auf Gelände oder Bauteil, auf den der Spieler zielt */
  private aimPoint(max: number): { x: number; z: number } | null {
    const eye = this.aimOrigin();
    const fwd = this.player.forward();
    for (let t = 0.5; t < max; t += 0.2) {
      const x = eye.x + fwd.x * t;
      const y = eye.y + fwd.y * t;
      const z = eye.z + fwd.z * t;
      if (y <= this.world.groundAt(x, z)) return { x, z };
      for (const b of this.boxes) if (Math.abs(x - b.x) < b.hx && Math.abs(y - b.y) < b.hy && Math.abs(z - b.z) < b.hz) return { x, z };
    }
    // Ins Leere gezielt: Punkt in Maximalentfernung auf Bodenhöhe
    return { x: eye.x + fwd.x * max * 0.7, z: eye.z + fwd.z * max * 0.7 };
  }

  private place(): void {
    const p = this.placement;
    const kind = this.ghostKind;
    if (!p || !kind) return;
    if (!p.ok) return void this.hud.log(p.reason ?? 'Hier nicht möglich.', 'bad');
    const sel = this.selected();
    if (!sel) return;
    this.inv.removeAt(this.hot);
    this.addStructure({ uid: this.uid++, kind, x: p.x, y: p.y, z: p.z, rot: p.rot, store: kind === 'truhe' ? [] : undefined });
    sfx.place();
    if (kind === 'schlafmatte' && !this.bed) {
      this.bed = { x: p.x, z: p.z };
      this.hud.log('Schlafplatz gesetzt.', 'good');
    }
  }

  private geometryFor(kind: PlaceKind): THREE.BufferGeometry {
    return blockStructure(kind).geometry;
  }

  addStructure(s: Structure): void {
    this.uid = Math.max(this.uid, s.uid + 1);
    this.structures.push(s);
    const mesh = new THREE.Mesh(this.geometryFor(s.kind), blockStructure(s.kind).materials);
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.y = (s.rot * Math.PI) / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.world.scene.add(mesh);
    this.structMeshes.set(s.uid, mesh);
    if (s.kind === 'lagerfeuer') {
      const flame = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.8, 0.4), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85 }));
      flame.position.set(s.x, s.y + 0.55, s.z);
      this.world.scene.add(flame);
      this.flames.push(flame);
    }
    this.boxes.push(...colliders(s));
  }

  private updateFires(dt: number): void {
    const fires = this.structures.filter((s) => s.kind === 'lagerfeuer').sort((a, b) => Math.hypot(a.x - this.player.pos.x, a.z - this.player.pos.z) - Math.hypot(b.x - this.player.pos.x, b.z - this.player.pos.z));
    const t = performance.now() / 1000;
    this.fireLights.forEach((l, i) => {
      const f = fires[i];
      if (!f) {
        l.intensity = 0;
        return;
      }
      l.position.set(f.x, f.y + 1.2, f.z);
      l.intensity = 9 + Math.sin(t * 13 + i) * 1.5 + Math.sin(t * 7.3) * 1.2;
    });
    for (const fl of this.flames) {
      fl.scale.set(1 + Math.sin(t * 11 + fl.id) * 0.08, 1 + Math.sin(t * 9 + fl.id) * 0.18, 1 + Math.cos(t * 10) * 0.08);
      fl.rotation.y += dt * 2;
    }
  }

  // ---------- Werkzeug in der Hand ----------

  private updateHeld(dt: number): void {
    const sel = this.selected();
    const tool = sel ? ITEMS[sel.id].tool : undefined;
    const key = sel?.id ?? '';
    if (key !== this.heldKey) {
      this.heldKey = key;
      this.held?.parent?.remove(this.held);
      this.held = tool ? blockTool(tool.kind, sel!.id.startsWith('metall')) : null;
      this.heldIn = null;
    }
    // Werkzeug: in der Ansicht von hinten in der rechten Hand der Figur, sonst vor der Kamera
    const holder = this.player.view === 'third' && this.avatar.hand ? this.avatar.hand : this.camera;
    if (this.held && this.heldIn !== holder) {
      holder.add(this.held);
      this.heldIn = holder;
    }
    if (this.held && holder !== this.camera) {
      this.held.visible = !this.riding;
      this.held.scale.setScalar(1);
      // Griff in der Faust, Kopf nach vorne
      this.held.position.set(0, -0.05, 0.03);
      this.held.rotation.set(Math.PI / 2, 0, 0);
      return;
    }
    if (this.held) this.held.scale.setScalar(0.55);
    this.swing = Math.max(0, this.swing - dt * 3.5);
    if (this.held) this.held.visible = !this.riding;
    if (this.held) {
      const s = Math.sin(this.swing * Math.PI);
      const bob = this.player.moving && this.player.onGround ? Math.sin(performance.now() / 120) * 0.015 : 0;
      this.held.position.set(0.42, -0.36 + bob, -0.8 - s * 0.12);
      this.held.rotation.set(-0.5 - s * 1.2, -0.3, -0.35);
    }
  }

  // ---------- Kreaturen ----------

  private biomeSpecies(b: Biome, night: boolean): SpeciesId | null {
    const r = this.rand();
    const wild = (sp: SpeciesId) => this.creatures.filter((c) => c.species === sp && !c.tamed && c.mode !== 'tot').length;
    // Grosse Arten bleiben selten, damit die Insel nicht überfüllt wird
    const rare = (sp: SpeciesId, max: number) => (wild(sp) < max ? sp : null);
    switch (b) {
      case 'strand':
        if (r < 0.14) return rare('ahuizotl', 6) ?? 'panzerschnecke';
        return r < 0.55 ? 'panzerschnecke' : r < 0.8 ? 'stelzhuhn' : rare('parasaurolophus', 4) ?? 'stelzhuhn';
      case 'wiese':
        if (r < 0.28) return 'stelzhuhn';
        if (r < 0.48) return 'moosbock';
        if (r < 0.64) return rare('parasaurolophus', 6) ?? 'moosbock';
        if (r < 0.78) return rare('triceratops', 4) ?? 'moosbock';
        if (r < 0.86) return rare('brachiosaurus', 2) ?? 'stelzhuhn';
        if (r < 0.91) return rare('raptor', 5) ?? 'stelzhuhn';
        if (r < 0.95) return rare('federschlange', 3) ?? 'stelzhuhn';
        return night ? 'grathund' : 'panzerschnecke';
      case 'wald':
        if (r < 0.3) return 'moosbock';
        if (r < 0.48) return rare('stegosaurus', 4) ?? 'moosbock';
        if (r < 0.64) return rare('raptor', 6) ?? 'grathund';
        if (r < 0.7) return rare('trex', 2) ?? 'grathund';
        if (night && r < 0.8) return rare('jaguargeist', 4) ?? 'grathund';
        if (r < 0.74) return rare('federschlange', 3) ?? 'moosbock';
        return r < (night ? 0.95 : 0.85) ? 'grathund' : 'stelzhuhn';
      case 'fels':
      case 'gipfel':
        // Glutmähnen leben am Grat, aber höchstens drei wilde gleichzeitig
        if (r < 0.22 && wild('glutmaehne') < 3) return 'glutmaehne';
        if (r < 0.3) return rare('trex', 2) ?? 'grathund';
        if (r < 0.42) return rare('kondor', 4) ?? 'grathund';
        if (b === 'gipfel' && r < 0.5) return rare('amaru', 1) ?? 'moosbock';
        return r < 0.75 ? 'grathund' : 'moosbock';
      default:
        return null;
    }
  }

  /** Wildstufe: meist niedrig, selten hoch; Glutmähnen ab Stufe 5 */
  private wildLevel(sp: SpeciesId): number {
    const l = 1 + Math.floor(Math.pow(this.rand(), 1.8) * MAX_WILD_LEVEL);
    return sp === 'glutmaehne' || sp === 'trex' ? Math.max(5, l) : l;
  }

  private spawnWild(initial: boolean): void {
    for (let tries = 0; tries < 12; tries++) {
      const a = this.rand() * Math.PI * 2;
      const d = initial ? 40 + this.rand() * 220 : 80 + this.rand() * 120;
      const x = this.player.pos.x + Math.cos(a) * d;
      const z = this.player.pos.z + Math.sin(a) * d;
      if (Math.abs(x) > WORLD_SIZE / 2 || Math.abs(z) > WORLD_SIZE / 2) continue;
      if (this.world.groundAt(x, z) < 0.6) continue;
      const sp = this.biomeSpecies(biomeAt(x, z, this.seed), isNight(this.time));
      if (!sp) continue;
      this.addCreature(spawnCreature(sp, x, z, this.wildLevel(sp)));
      // Herdentiere kommen in Gruppen
      const herd = HERD[sp];
      if (herd) {
        const n = herd[0] + Math.floor(this.rand() * (herd[1] - herd[0] + 1));
        for (let k = 0; k < n; k++) {
          const hx = x + (this.rand() - 0.5) * 14;
          const hz = z + (this.rand() - 0.5) * 14;
          if (this.world.groundAt(hx, hz) > 0.6) this.addCreature(spawnCreature(sp, hx, hz, this.wildLevel(sp)));
        }
      }
      return;
    }
  }

  /** Was ein wildes Tier über seine Herde und Raubtiere in der Nähe weiss */
  private herdSenses(c: CreatureState): Pick<Senses, 'herd' | 'threat'> {
    let sx = 0, sz = 0, n = 0;
    let alarm: { x: number; z: number; fight: boolean } | undefined;
    let threat: { x: number; z: number; d: number } | undefined;
    const sp = SPECIES[c.species];
    for (const o of this.creatures) {
      if (o === c || o.tamed || o.mode === 'tot' || o.mode === 'bewusstlos') continue;
      const d = Math.hypot(o.x - c.x, o.z - c.z);
      if (d > 30) continue;
      if (o.species === c.species) {
        sx += o.x; sz += o.z; n++;
        if (!alarm && d < 22 && (o.mode === 'fliehen' || o.mode === 'jagen')) {
          alarm = o.mode === 'jagen' ? { x: this.player.pos.x, z: this.player.pos.z, fight: true } : { x: o.fleeX ?? this.player.pos.x, z: o.fleeZ ?? this.player.pos.z, fight: false };
        }
      } else if (sp.temper === 'passiv' && SPECIES[o.species].temper === 'jaeger' && (!threat || d < threat.d)) threat = { x: o.x, z: o.z, d };
    }
    // Jäger-Rudel jagen nicht wegen eines fliehenden Artgenossen
    if (alarm && sp.temper === 'jaeger') alarm = undefined;
    return { herd: n ? { x: sx / n, z: sz / n, n, alarm } : undefined, threat };
  }

  /** Setzt ein Tier an eine Stelle (Browser-Tests und Konsole) */
  debugSpawn(species: SpeciesId, x: number, z: number, level = 1): CreatureState {
    const c = spawnCreature(species, x, z, level);
    this.addCreature(c);
    return c;
  }

  addCreature(c: CreatureState): void {
    this.creatures.push(c);
    const m = voxelCreature(c.species);
    if (c.tamed) (m.body.material as THREE.MeshStandardMaterial).emissive.setHex(0x1a2a10);
    this.models.set(c.uid, m);
    this.world.scene.add(m.root);
  }

  private removeCreature(c: CreatureState): void {
    const m = this.models.get(c.uid);
    if (m) this.world.scene.remove(m.root);
    this.models.delete(c.uid);
    this.creatures.splice(this.creatures.indexOf(c), 1);
  }

  private tickCreatures(dt: number, night: boolean): void {
    const px = this.player.pos.x;
    const pz = this.player.pos.z;
    const now = performance.now() / 1000;
    // Gegner für Begleiter: das nächste wilde Tier, das gerade jagt
    let enemy: CreatureState | undefined;
    let ed = 18;
    for (const c of this.creatures) {
      if (c.tamed || c.mode !== 'jagen') continue;
      const d = Math.hypot(c.x - px, c.z - pz);
      if (d < ed) {
        ed = d;
        enemy = c;
      }
    }
    for (const c of [...this.creatures]) {
      const m = this.models.get(c.uid)!;
      const dist = Math.hypot(c.x - px, c.z - pz);
      const sp = SPECIES[c.species];
      const st = stats(c);
      if (c.mode === 'tot') {
        // Beine knicken ein, dann kippt das Tier zur Seite und verschwindet
        c.calm -= dt;
        if (m.anim) {
          m.anim.loop('sterben', 1, 0.15);
          if (dist < 160) m.anim.update(dt);
          const dead = (m.root.userData.deadT = ((m.root.userData.deadT as number | undefined) ?? 0) + dt);
          if (dead > 0.55) m.root.rotation.z = Math.min(Math.PI / 2, m.root.rotation.z + dt * (1 + m.root.rotation.z * 5));
        } else m.root.rotation.z = Math.min(Math.PI / 2, m.root.rotation.z + dt * 4);
        if (c.calm < -2.5) this.removeCreature(c);
        continue;
      }
      // Brand: Schaden über Zeit, Glutmähnen sind unempfindlich
      if (c.burn > 0) {
        c.burn = Math.max(0, c.burn - dt);
        if (!sp.fire) {
          const res = hurt(c, 5 * dt);
          if (res === 'tot') {
            if (c.tamed) this.hud.log(`${c.name ?? sp.name} ist verbrannt.`, 'bad');
            else this.kill(c);
          }
        }
      }
      (m.body.material as THREE.MeshStandardMaterial).emissive.setHex(c.burn > 0 && !sp.fire ? 0x802000 : c.tamed ? 0x1a2a10 : 0x000000);
      if (m.saddle) m.saddle.visible = c.saddled;
      if (m.mane && !m.anim) {
        const f = 1 + Math.sin(now * 9 + c.uid) * 0.06;
        m.mane.scale.set(f, 1 + Math.sin(now * 13 + c.uid) * 0.1, f);
      }
      if (c.mode === 'bewusstlos') {
        const res = tickUnconscious(c, dt);
        if (res === 'gezaehmt') this.onTamed(c);
        else if (res === 'aufgewacht') this.hud.log(`${sp.name} ist aufgewacht!`, 'bad');
        // Auf der Seite liegend, langsam atmend
        m.root.rotation.z = Math.min(Math.PI / 2.2, m.root.rotation.z + dt * 3);
        // Fliegende Tiere stürzen ab
        if (c.alt) c.alt = Math.max(0, c.alt - dt * 9);
        m.root.position.set(c.x, this.creatureBase(c) + 0.1, c.z);
        if (m.anim) {
          m.anim.loop('liegen', 1, 0.4);
          if (dist < 120) m.anim.update(dt);
        } else {
          m.body.scale.y = 1 + Math.sin(now * 2) * 0.03;
          m.legs.forEach((leg) => (leg.rotation.x = 0.3));
        }
        continue;
      }
      m.root.rotation.z = Math.max(0, m.root.rotation.z - dt * 3);
      if (!m.anim) m.body.scale.y = 1;
      if (c.mode === 'geritten') continue;
      // Weit entfernte wilde Tiere ruhen (keine KI, nur Darstellung)
      if (!c.tamed && dist > 160) {
        m.root.visible = dist < this.q.view;
        continue;
      }
      const target = this.riding && c.mode === 'jagen' ? this.riding : null;
      const intent = think(c, { px, pz, night, enemy: c.tamed ? enemy : undefined, ...(c.tamed ? {} : this.herdSenses(c)), loud: this.player.sprinting }, dt, this.rand);
      // Fliegende Jäger greifen erst an, wenn sie heruntergestossen sind
      if (sp.flyer && (c.alt ?? 0) > 2.5) intent.attack = undefined;
      // Wer zur Jagd ansetzt, brüllt zuerst
      if (m.anim && c.mode === 'jagen' && m.root.userData.lastMode !== 'jagen' && m.anim.has('bruellen') && dist < 90) m.anim.once('bruellen');
      m.root.userData.lastMode = c.mode;
      if (intent.attack || intent.breath) m.anim?.once(intent.breath && m.anim.has('feuer') ? 'feuer' : 'angriff');
      if (intent.breath) {
        const dir = new THREE.Vector3(intent.dx, 0, intent.dz).normalize();
        c.heading = Math.atan2(intent.dx, intent.dz);
        this.breathe(c, dir, [target ?? intent.breath]);
      } else if (intent.attack === 'spieler') {
        // Wer reitet, schützt sich mit seinem Tier: der Angriff trifft das Reittier
        if (target) {
          hurt(target, st.damage);
          if (target.mode === 'tot') this.hud.log(`${target.name ?? SPECIES[target.species].name} ist gefallen.`, 'bad');
        } else this.hurtPlayer(st.damage, `Von einem ${sp.name} getötet.`);
        sfx.growl();
      } else if (intent.attack) {
        if (c.tamed) this.strike(intent.attack, st.damage * 1.2, 0);
        else hurt(intent.attack, st.damage);
      }
      const speed = intent.speed * st.speed;
      if (sp.flyer) this.fly(c, dist, speed, dt);
      const airborne = (c.alt ?? 0) > 2;
      if (speed > 0) {
        const nx = c.x + intent.dx * speed * dt;
        const nz = c.z + intent.dz * speed * dt;
        const ok = this.world.groundAt(nx, nz) > 0.25 || c.tamed || airborne || sp.swims;
        const free = (x: number, z: number) => !this.creatureBlocked(c, x, z);
        // Erst gerade, dann an Hindernissen entlanggleiten
        if (ok && free(nx, nz)) {
          c.x = nx;
          c.z = nz;
        } else if (ok && free(nx, c.z)) c.x = nx;
        else if (ok && free(c.x, nz)) c.z = nz;
        else {
          c.tx = c.x - intent.dx * 15;
          c.tz = c.z - intent.dz * 15;
        }
        const want = Math.atan2(intent.dx, intent.dz);
        let d = want - c.heading;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        c.heading += d * Math.min(1, dt * 8);
      } else if (c.tamed && dist < 6) {
        // Zum Spieler drehen
        const want = Math.atan2(px - c.x, pz - c.z);
        let d = want - c.heading;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        c.heading += d * Math.min(1, dt * 3);
      }
      if (c.tamed && c.health < st.health) c.health = Math.min(st.health, c.health + dt * 0.5);
      // Ins Wasser gefallene Begleiter an Land holen
      if (c.tamed && dist > 60 && c.mode === 'folgen') {
        c.x = px - Math.sin(this.player.yaw) * -3;
        c.z = pz - Math.cos(this.player.yaw) * -3;
      }
      this.poseCreature(c, m, speed, night, now, dt, dist);
    }
    this.separate();
  }

  /** Höhe, auf der das Tier steht oder fliegt (Füsse) */
  private creatureBase(c: CreatureState): number {
    const g = this.world.groundAt(c.x, c.z);
    return (SPECIES[c.species].flyer || SPECIES[c.species].swims ? Math.max(g, SPECIES[c.species].flyer ? 0 : -0.9) : Math.max(g, -0.6)) + (c.alt ?? 0);
  }

  /** Flughöhe wilder und zahmer Flieger: kreisen hoch, stossen zum Angriff herab, landen beim Warten */
  private fly(c: CreatureState, dist: number, speed: number, dt: number): void {
    let want: number;
    switch (c.mode) {
      case 'jagen':
        want = dist < 10 ? 0.6 : 5;
        break;
      case 'fliehen':
        want = 16;
        break;
      case 'warten':
        want = 0;
        break;
      case 'folgen':
        want = speed > 0.1 ? 4 : 0;
        break;
      default:
        want = 7 + Math.sin(c.uid * 1.7 + performance.now() / 4000) * 2.5;
    }
    // Nie in Bäume oder Hänge: mindestens etwas über dem Gelände vor dem Tier
    const ahead = this.world.groundAt(c.x + Math.sin(c.heading) * 6, c.z + Math.cos(c.heading) * 6) - Math.max(this.world.groundAt(c.x, c.z), 0);
    if (want > 0) want = Math.max(want, ahead + 2);
    const a = c.alt ?? 0;
    c.alt = a + (want - a) * Math.min(1, dt * 1.2);
  }

  /** Kreis-Radius eines Tiers für Kollisionen */
  private bodyRadius(c: CreatureState): number {
    return 0.45 * SPECIES[c.species].size;
  }

  /** Steht dem Tier an dieser Stelle ein Bauteil, Stamm oder Fels im Weg? Grosse Tiere (ab T. rex) brechen Bäume um. */
  private creatureBlocked(c: CreatureState, x: number, z: number): boolean {
    const size = SPECIES[c.species].size;
    const g = this.world.groundAt(x, z);
    // Stufen: Tiere steigen höchstens etwa einen Block hoch; die Felswände im Gebirge sind auch für Reittiere Wände
    const g0 = this.world.groundAt(c.x, c.z);
    if ((c.alt ?? 0) <= 2 && g - g0 > (size >= 2 ? 1.2 : 1.05)) return true;
    // Glatter Boden: steiler als 50° hinauf ist eine Wand
    if ((c.alt ?? 0) <= 2 && g - g0 > 0.05 && g - g0 > Math.hypot(x - c.x, z - c.z) * 1.2) return true;
    if (this.boxes.some((b) => b.hy > 0.3 && Math.abs(x - b.x) < b.hx + 0.5 * size && Math.abs(z - b.z) < b.hz + 0.5 * size && b.y + b.hy > g + 0.6)) return true;
    if ((c.alt ?? 0) > 2) return false;
    const id = this.world.blockingNode(x, z, this.bodyRadius(c));
    if (id < 0) return false;
    const n = this.world.nodes[id];
    if (size >= 3 && n.kind === 'baum') {
      this.world.depleteNode(id, NODE_REGROW.baum);
      if (Math.hypot(x - this.player.pos.x, z - this.player.pos.z) < 40) sfx.wood();
      return false;
    }
    return true;
  }

  /** Spieler kollidiert mit Stämmen, Felsen und Tieren (nicht mit dem eigenen Reittier) */
  private solidForPlayer(x: number, z: number, r: number): boolean {
    if (this.world.blockingNode(x, z, r) >= 0) return true;
    for (const c of this.creatures) {
      if (c.mode === 'tot' || c === this.riding || (c.alt ?? 0) > 2) continue;
      // Körper als Kapsel entlang der Blickrichtung des Tiers (vorne Brust, hinten Hüfte)
      const half = 0.45 * SPECIES[c.species].size;
      const hx = Math.sin(c.heading) * half;
      const hz = Math.cos(c.heading) * half;
      const rr = this.bodyRadius(c) * 0.85 + r;
      const inside = (px: number, pz: number) => {
        const t = THREE.MathUtils.clamp(((px - c.x) * hx + (pz - c.z) * hz) / (half * half), -1, 1);
        const dx = px - (c.x + hx * t);
        const dz = pz - (c.z + hz * t);
        return dx * dx + dz * dz < rr * rr;
      };
      // Nur blockieren, wenn man nicht schon darin steckt (sonst bliebe man hängen)
      if (inside(x, z) && !inside(this.player.pos.x, this.player.pos.z)) return true;
    }
    return false;
  }

  /** Tiere schieben sich gegenseitig und den Spieler sanft auseinander, statt ineinander zu stehen */
  private separate(): void {
    const list = this.creatures.filter((c) => c.mode !== 'tot' && c !== this.riding && (c.alt ?? 0) < 2);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const ra = this.bodyRadius(a);
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const rr = ra + this.bodyRadius(b);
        const d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const push = (rr - d) * 0.5;
        // Schwere Tiere geben weniger nach
        const wa = SPECIES[b.species].size / (SPECIES[a.species].size + SPECIES[b.species].size);
        const wb = 1 - wa;
        const ax = a.x - (dx / d) * push * wa * 2;
        const az = a.z - (dz / d) * push * wa * 2;
        const bx = b.x + (dx / d) * push * wb * 2;
        const bz = b.z + (dz / d) * push * wb * 2;
        if (a.mode !== 'bewusstlos' && this.world.blockingNode(ax, az, ra) < 0) {
          a.x = ax;
          a.z = az;
        }
        if (b.mode !== 'bewusstlos' && this.world.blockingNode(bx, bz, this.bodyRadius(b)) < 0) {
          b.x = bx;
          b.z = bz;
        }
      }
      // Spieler: steckt er im Tier, wird er hinausgeschoben
      if (this.riding) continue;
      const dx = this.player.pos.x - a.x;
      const dz = this.player.pos.z - a.z;
      const rr = ra + 0.35;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6 && this.player.pos.y < this.world.groundAt(a.x, a.z) + SPECIES[a.species].size * 1.6) {
        const d = Math.sqrt(d2);
        const nx = a.x + (dx / d) * rr;
        const nz = a.z + (dz / d) * rr;
        if (this.world.blockingNode(nx, nz, 0.35) < 0) {
          this.player.pos.x = nx;
          this.player.pos.z = nz;
        }
      }
    }
  }

  /** Ansicht wechseln (V-Taste oder Einstellungen): 3. Person von hinten oder 1. Person aus den Augen; wird gespeichert */
  setView(view: 'third' | 'first', announce = true): void {
    this.player.view = view;
    settings.view = view;
    saveSettings();
    document.querySelectorAll<HTMLInputElement>('.settings input[data-key="view"]').forEach((el) => (el.checked = el.value === view));
    if (announce) this.hud.log(view === 'third' ? 'Ansicht: 3. Person (V)' : 'Ansicht: 1. Person (V)', '');
  }

  /** Weltposition des Sitzes auf einem Reittier */
  private seatPos(c: CreatureState, m: CreatureModel): THREE.Vector3 {
    if (m.seatObj) {
      m.root.updateMatrixWorld(true);
      return m.seatObj.getWorldPosition(new THREE.Vector3());
    }
    return new THREE.Vector3(c.x, Math.max(this.world.groundAt(c.x, c.z), -0.6) + m.seat * modelScale(c.species), c.z);
  }

  /** Spielfigur: sichtbar in der Ansicht von hinten und für andere Blickwinkel beim Reiten */
  private updateAvatar(dt: number): void {
    const a = this.avatar;
    const p = this.player;
    a.root.visible = p.view === 'third' && !this.dead;
    if (!a.anim) return;
    if (this.riding) {
      const m = this.models.get(this.riding.uid);
      const seat = m ? this.seatPos(this.riding, m) : p.pos;
      a.root.position.set(seat.x, seat.y - PLAYER_HIP, seat.z);
      a.root.rotation.y = this.riding.heading;
      a.anim.loop('reiten');
    } else {
      a.root.position.copy(p.pos);
      // Figur schaut in Laufrichtung, beim Stehen in Blickrichtung
      const v = Math.hypot(p.vel.x, p.vel.z);
      let want = p.yaw + Math.PI;
      if (v > 0.5) want = Math.atan2(p.vel.x, p.vel.z);
      let d = want - a.root.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      a.root.rotation.y += d * Math.min(1, dt * 12);
      const landed = p.onGround && !this.wasOnGround && this.airT > 0.3;
      const falling = !p.onGround && !p.inWater && this.airT > 0.35;
      this.footFx(dt, v);
      if (p.inWater) a.anim.loop('schwimmen');
      else if (!p.onGround && this.wasOnGround && p.vel.y > 1) a.anim.once('sprung', 1.2);
      else if (falling) a.anim.loop('fallen', 1, 0.3);
      if (landed) a.anim.once('landen', 1.1);
      if (p.inWater || falling) {
        // schon gesetzt
      } else if (v > 6) a.anim.loop('rennen', v / 8.5);
      else if (v > 0.5) a.anim.loop('gehen', Math.max(0.6, v / 4.2));
      else a.anim.loop('stehen');
    }
    this.wasOnGround = p.onGround;
    a.anim.update(dt);
  }

  /** Klangkulisse und Musik nachführen: Meer in der Nähe, Höhe, Wetter, Tageszeit */
  private seaNear = 0;
  private seaT = 0;
  private sound(dt: number): void {
    this.seaT -= dt;
    const c = this.menu ? this.camera.position : this.player.pos;
    if (this.seaT <= 0) {
      this.seaT = 0.5;
      let wet = 0;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        for (const r of [12, 30]) if (this.world.groundAt(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r) < WATER_LEVEL) wet += r === 12 ? 1.4 : 0.6;
      }
      this.seaNear = Math.min(1, wet / 12);
    }
    updateAmbience(dt, { day: this.world.daylight, rain: this.world.rain, sea: this.seaNear, height: THREE.MathUtils.clamp((c.y - 4) / 40, 0, 1), menu: this.menu, paused: this.paused || this.dead });
  }

  /** Staub beim Rennen, Aufprall nach Sprüngen, Spritzer im Wasser */
  private dustT = 0;
  private stepT = 0;
  private wasInWater = false;
  private airT = 0;
  private footFx(dt: number, speed: number): void {
    const p = this.player;
    const at = (dy: number) => new THREE.Vector3(p.pos.x, p.pos.y + dy, p.pos.z);
    if (!p.onGround) this.airT += dt;
    if (p.onGround && !this.wasOnGround && this.airT > 0.35) {
      this.world.burst(at(0.1), this.world.dustColors(p.pos.x, p.pos.z), 10);
    }
    if (p.onGround) this.airT = 0;
    if (p.inWater !== this.wasInWater) this.world.burst(new THREE.Vector3(p.pos.x, WATER_LEVEL + 0.1, p.pos.z), this.world.dustColors(p.pos.x, p.pos.z), 18);
    this.wasInWater = p.inWater;
    this.dustT -= dt;
    if (this.dustT <= 0 && speed > 0.5 && (p.onGround || p.inWater)) {
      this.dustT = p.inWater ? 0.35 : p.sprinting ? 0.16 : 0.45;
      const y = p.inWater ? WATER_LEVEL + 0.05 : p.pos.y + 0.05;
      this.world.burst(new THREE.Vector3(p.pos.x, y, p.pos.z), this.world.dustColors(p.pos.x, p.pos.z), p.sprinting ? 3 : 2);
    }
    // Schritte im Takt der Beine: Untergrund nach Gelände (Sand am Strand, Stein im Gebirge)
    this.stepT -= dt;
    if (this.stepT <= 0 && speed > 0.5 && (p.onGround || p.inWater)) {
      this.stepT = p.inWater ? 0.55 : p.sprinting ? 0.27 : 0.42;
      const g = this.world.groundAt(p.pos.x, p.pos.z);
      const onBuild = p.pos.y > g + 0.3;
      const surface = p.inWater ? 'wasser' : onBuild ? 'stein' : g < 2.6 ? 'sand' : g > 34 ? 'stein' : 'gras';
      footstep(surface, p.sprinting);
    }
  }

  private poseCreature(c: CreatureState, m: CreatureModel, speed: number, night: boolean, now: number, dt = 0, dist = 0): void {
    m.root.visible = true;
    // Auf Blockstufen weich hinauf- und hinuntergleiten statt zu springen
    const base = this.creatureBase(c);
    const y = m.root.userData.baseY as number | undefined;
    m.root.userData.baseY = y === undefined || dt === 0 || Math.abs(base - y) > 3 ? base : y + (base - y) * Math.min(1, dt * 12);
    m.root.position.set(c.x, m.root.userData.baseY, c.z);
    m.root.rotation.y = c.heading;
    if (m.anim) {
      const st = stats(c);
      const rel = speed / st.speed;
      // Schrittlänge des Modells wächst mit seiner Grösse: grosse Tiere setzen ihre Füsse langsamer
      const stride = Math.max(0.5, modelScale(c.species) * (SPECIES[c.species].size > 1.5 ? 1 : 1));
      if ((c.alt ?? 0) > 0.8 && m.anim.has('fliegen')) m.anim.loop('fliegen', speed > 0.05 ? Math.min(1.6, 0.8 + speed / 12) : 0.8);
      else if (speed < 0.05) m.anim.loop(c.species === 'brachiosaurus' && Math.sin(now * 0.05 + c.uid) > 0.6 ? 'fressen' : 'stehen');
      else if (rel < 0.95) m.anim.loop('gehen', Math.min(2, Math.max(0.5, speed / (1.6 * stride))));
      else m.anim.loop('rennen', Math.min(2, Math.max(0.6, speed / (4.5 * stride))));
      if (m.eyes) m.eyes.visible = night || SPECIES[c.species].fire === true;
      // Weit weg genügt ein seltenes Nachführen der Animation
      if (dist < 90 || (dist < this.q.view && Math.random() < 0.25)) m.anim.update(dist < 90 ? dt : dt * 4);
      return;
    }
    const phase = now * (4 + speed * 1.4);
    m.legs.forEach((leg, i) => (leg.rotation.x = speed > 0 ? Math.sin(phase + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * 0.6 : 0));
    if (m.head) m.head.rotation.x = speed > 0 ? Math.sin(phase * 2) * 0.2 : Math.sin(now / 0.7) * 0.1;
    if (m.eyes) m.eyes.visible = night || SPECIES[c.species].fire === true;
    if (c.species === 'panzerschnecke') m.body.scale.z = 1 + Math.sin(phase) * 0.05 * (speed > 0 ? 1 : 0);
  }
}
