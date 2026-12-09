// Das Spiel: verbindet Welt, Spieler, Kreaturen, Bauen, Fertigung, Lebenswerte und Speichern.
import * as THREE from 'three';
import { World } from './world.ts';
import { Player, type Box } from './player.ts';
import { Hud } from './hud.ts';
import { sfx } from './sfx.ts';
import { creatureModel, structureGeometry, toolModel, flatMat, type CreatureModel } from './models.ts';
import { ITEMS, harvestYield, type ItemId, type Recipe, type Station, type PlaceKind } from '../logic/items.ts';
import { Inventory, HOTBAR, type Slot } from '../logic/inventory.ts';
import { freshVitals, tickVitals, eat, isNight, clockLabel, DAY_LENGTH, clamp, type Vitals } from '../logic/survival.ts';
import { SPECIES, think, hurt, feed, spawnCreature, setUidBase, type CreatureState, type SpeciesId } from '../logic/creatures.ts';
import { snap, collider, GRID, GRID_KINDS, type Structure, type Placement } from '../logic/building.ts';
import { findSpawn, biomeAt, WORLD_SIZE, type Biome } from '../logic/terrain.ts';
import { SAVE_KEY, SAVE_VERSION, serialize, type SaveData } from '../logic/save.ts';
import { rng } from '../logic/rng.ts';

export type Quality = 'niedrig' | 'hoch' | 'ultra';
const QUALITY: Record<Quality, { pr: number; shadows: number; view: number }> = {
  niedrig: { pr: 0.85, shadows: 0, view: 170 },
  hoch: { pr: 1.5, shadows: 1024, view: 280 },
  ultra: { pr: 2, shadows: 2048, view: 400 }
};

const REACH = 3.4;
const WILD_TARGET = 34;
const NODE_LABEL = { baum: 'Baum', busch: 'Beerenbusch', faser: 'Faserpflanze', stein: 'Gestein', erz: 'Kupferader' } as const;
const PLACE_LABEL: Record<PlaceKind, string> = { lagerfeuer: 'Lagerfeuer', werkbank: 'Werkbank', schmelzofen: 'Schmelzofen', truhe: 'Truhe', schlafmatte: 'Schlafmatte', fundament: 'Fundament', wand: 'Wand', tuerrahmen: 'Türrahmen', decke: 'Decke', zaun: 'Palisade' };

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

  private models = new Map<number, CreatureModel>();
  private structMeshes = new Map<number, THREE.Mesh>();
  private structGeo = new Map<PlaceKind, THREE.BufferGeometry>();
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
  private heldKey = '';
  private rand: () => number;
  private uid = 1;
  private saveTimer = 0;
  private spawnTimer = 0;
  private clock = new THREE.Clock();
  private q: (typeof QUALITY)[Quality];
  private mouseDown = false;
  private lastCause = '';
  private rafId = 0;

  constructor(readonly canvas: HTMLCanvasElement, readonly seed: number, quality: Quality, save: SaveData | null) {
    this.q = QUALITY[quality];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'niedrig', powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.q.pr));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = this.q.shadows > 0;
    this.renderer.shadowMap.type = quality === 'ultra' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

    this.world = new World(seed);
    this.world.sun.shadow.mapSize.set(this.q.shadows || 512, this.q.shadows || 512);
    this.world.scene.add(this.camera);
    this.player = new Player(this.camera);
    this.rand = rng(seed + 99);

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
      fromChest: (i) => this.moveFromChest(i)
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
    const s = findSpawn(this.seed);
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
      bags: this.bags.map((b) => ({ x: b.x, z: b.z, items: b.items }))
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
      if (this.dead) return;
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
      if (e.code === 'KeyE') this.interact();
      if (e.code === 'KeyF') this.useSlot(this.hot);
      if (e.code === 'KeyR') this.rotStep = (this.rotStep + 1) % 4;
      if (e.code === 'KeyC') this.commandPet();
      if (e.code === 'Space') e.preventDefault();
    });
    addEventListener('keyup', (e) => this.player.keys.delete(e.code));
    addEventListener('blur', () => this.player.keys.clear());
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.paused || this.dead || this.panel) return;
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
      if (document.pointerLockElement === this.canvas) this.player.look(e.movementX, e.movementY, 0.0022);
    });
    addEventListener('wheel', (e) => {
      if (this.paused || this.panel) return;
      this.hot = (this.hot + (e.deltaY > 0 ? 1 : HOTBAR - 1)) % HOTBAR;
    });
    document.addEventListener('pointerlockchange', () => {
      // Esc im Spiel gibt den Mauszeiger frei: dann pausieren, ausser ein Fenster wurde absichtlich geöffnet
      if (document.pointerLockElement !== this.canvas && !this.panel && !this.dead && !this.paused) this.pause(true);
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
    if (this.panel === 'inv') this.hud.inventory(this.inv, this.hot, this.stations(), this.chest ? (this.chest.store as { id: ItemId; n: number }[]) : null);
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
      this.step(dt);
      this.renderer.render(this.world.scene, this.camera);
    };
    loop();
  }

  stop(): void {
    cancelAnimationFrame(this.rafId);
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
      this.player.update(dt, (x, z) => this.world.groundAt(x, z), this.boxes, this.vitals.stamina);
      const night = isNight(this.time);
      const nearFire = this.nearKind('lagerfeuer', 6);
      const dmg = tickVitals(this.vitals, { dt, sprinting: this.player.sprinting, moving: this.player.moving, cold: night && !this.underRoof(), nearFire, inWater: this.player.inWater });
      if (dmg > 0) this.lastCause = this.vitals.hunger <= 0 ? 'Verhungert.' : this.vitals.thirst <= 0 ? 'Verdurstet.' : 'Erfroren.';
      this.world.tickRegrow(dt);
      this.tickCreatures(dt, night);
      this.tickCrafting(dt);
      this.attackCd = Math.max(0, this.attackCd - dt);
      if (this.mouseDown && this.attackCd === 0 && !this.ghostKind) this.primary();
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
    this.updateFires(dt);
    this.world.updateSky(this.time, this.player.pos, this.q.view);
    this.camera.far = this.q.view * 1.2 + 900;
    this.hud.vitals(this.vitals);
    this.hud.clock(clockLabel(this.time), this.day);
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
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- Ziel, Interaktion, Kampf ----------

  private selected(): Slot | null {
    return this.inv.slots[this.hot];
  }

  private updateTarget(): void {
    const eye = this.player.eye();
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
      if (c.mode === 'tot') continue;
      const s = SPECIES[c.species].size;
      consider(v.set(c.x, this.world.groundAt(c.x, c.z) + 0.9 * s, c.z), 0.95 * s, REACH + 0.5, { kind: 'creature', c, dist: 0 });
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
        const label = c.tamed ? `${c.name ?? sp.name} (zahm, ${c.mode === 'warten' ? 'wartet' : 'folgt'})` : c.feeds > 0 ? `${sp.name} · Zähmung ${c.feeds}/${sp.tameFeeds}` : sp.name;
        this.hud.target(label, c.health / sp.health);
        const food = ITEMS[sp.tameFood].name;
        this.hud.prompt(c.tamed ? `<kbd>E</kbd>${sp.tameFood === sel?.id ? 'füttern und heilen' : `füttern mit ${food}`} · <kbd>C</kbd>${c.mode === 'warten' ? 'folgen' : 'warten'}` : `<kbd>Klick</kbd>angreifen · <kbd>E</kbd>zähmen mit ${food}${this.inv.count(sp.tameFood) ? '' : ' (fehlt)'}`);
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
    if (this.ghostKind) return this.place();
    if (this.attackCd > 0) return;
    this.attackCd = 0.5;
    this.swing = 1;
    const t = this.target;
    const sel = this.selected();
    const tool = sel ? ITEMS[sel.id].tool : undefined;
    if (!t) return;
    if (t.kind === 'node') {
      const n = this.world.nodes[t.id];
      const got = harvestYield(n.kind, tool);
      this.giveAll(got);
      if (tool) this.wearSelected();
      (n.kind === 'baum' ? sfx.wood : n.kind === 'busch' || n.kind === 'faser' ? sfx.leaves : sfx.stone)();
      if (this.world.hitNode(t.id) && n.kind === 'baum') this.hud.log('Der Baum fällt.', '');
      if (!tool && (n.kind === 'stein' || n.kind === 'erz' || n.kind === 'baum') && this.rand() < 0.25) this.hurtPlayer(1, 'Mit blossen Händen …');
    } else if (t.kind === 'creature') {
      const c = t.c;
      const dmg = tool ? tool.damage * (tool.kind === 'waffe' ? 1 : 0.6) : 6;
      sfx.hit();
      if (tool) this.wearSelected();
      if (c.tamed) return void this.hud.log('Du schlägst nicht nach deinem eigenen Tier.', 'bad');
      if (hurt(c, dmg)) this.kill(c);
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
        if (sel?.id === sp.tameFood || this.inv.count(sp.tameFood) > 0) {
          this.inv.remove(sp.tameFood, 1);
          c.health = Math.min(sp.health, c.health + sp.health * 0.3);
          this.hud.log(`${sp.name} frisst und erholt sich.`, 'good');
          sfx.eat();
        }
        return;
      }
      if (!this.inv.count(sp.tameFood)) return void this.hud.log(`${sp.name} mag nur ${ITEMS[sp.tameFood].name}.`, 'bad');
      const r = feed(c, sp.tameFood);
      if (r === 'unruhig') return void this.hud.log(`${sp.name} ist zu aufgebracht zum Fressen.`, 'bad');
      this.inv.remove(sp.tameFood, 1);
      sfx.eat();
      if (r === 'gezaehmt') {
        const n = this.creatures.filter((x) => x.tamed && x.species === c.species).length;
        c.name = `${sp.name} ${n}`;
        this.hud.log(`${sp.name} ist jetzt gezähmt und folgt dir!`, 'good');
        sfx.tame();
        const m = this.models.get(c.uid);
        if (m) (m.body.material as THREE.MeshStandardMaterial).emissive.setHex(0x1a2a10);
      } else this.hud.log(`${sp.name} frisst (${c.feeds}/${sp.tameFeeds}).`, '');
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
    this.vitals.health = clamp(this.vitals.health - amount, 0, 100);
    this.lastCause = cause;
    sfx.hurt();
  }

  private die(cause: string): void {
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
    const p = this.bed ?? findSpawn(this.seed);
    this.player.pos.set(p.x, this.world.groundAt(p.x, p.z) + 1, p.z);
    this.player.vel.set(0, 0, 0);
    this.vitals = { ...freshVitals(), hunger: 60, thirst: 60 };
    this.dead = false;
    document.getElementById('death')!.hidden = true;
    this.lock();
  }

  private dropBag(x: number, z: number, items: Slot[]): void {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 0), new THREE.MeshStandardMaterial({ color: 0x8a5a2b, emissive: 0x552200, flatShading: true }));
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
    return this.structures.some((s) => s.kind === 'decke' && Math.abs(s.x - this.player.pos.x) < GRID / 2 && Math.abs(s.z - this.player.pos.z) < GRID / 2 && s.y > this.player.pos.y);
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
    if (p.ok && GRID_KINDS.includes(kind) && Math.abs(p.x - this.player.pos.x) < (kind === 'wand' || kind === 'zaun' ? 0.6 : GRID / 2 + 0.3) && Math.abs(p.z - this.player.pos.z) < (kind === 'wand' || kind === 'zaun' ? 0.6 : GRID / 2 + 0.3) && kind !== 'decke' && Math.abs(p.y - this.player.pos.y) < 2) {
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
    const eye = this.player.eye();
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
    let g = this.structGeo.get(kind);
    if (!g) {
      g = structureGeometry(kind);
      this.structGeo.set(kind, g);
    }
    return g;
  }

  addStructure(s: Structure): void {
    this.uid = Math.max(this.uid, s.uid + 1);
    this.structures.push(s);
    const mesh = new THREE.Mesh(this.geometryFor(s.kind), flatMat);
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.y = (s.rot * Math.PI) / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.world.scene.add(mesh);
    this.structMeshes.set(s.uid, mesh);
    if (s.kind === 'lagerfeuer') {
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 5), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85 }));
      flame.position.set(s.x, s.y + 0.55, s.z);
      this.world.scene.add(flame);
      this.flames.push(flame);
    }
    const c = collider(s);
    if (c) this.boxes.push(c);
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
      if (this.held) this.camera.remove(this.held);
      this.held = tool ? toolModel(tool.kind, sel!.id.startsWith('metall')) : null;
      if (this.held) {
        this.held.scale.setScalar(0.55);
        this.camera.add(this.held);
      }
    }
    this.swing = Math.max(0, this.swing - dt * 3.5);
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
    switch (b) {
      case 'strand':
        return r < 0.7 ? 'panzerschnecke' : 'stelzhuhn';
      case 'wiese':
        return r < 0.5 ? 'stelzhuhn' : r < 0.85 ? 'moosbock' : night ? 'grathund' : 'panzerschnecke';
      case 'wald':
        return r < 0.45 ? 'moosbock' : r < (night ? 0.95 : 0.7) ? 'grathund' : 'stelzhuhn';
      case 'fels':
      case 'gipfel':
        return r < 0.7 ? 'grathund' : 'moosbock';
      default:
        return null;
    }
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
      this.addCreature(spawnCreature(sp, x, z));
      return;
    }
  }

  /** Setzt ein Tier an eine Stelle (Browser-Tests und Konsole) */
  debugSpawn(species: SpeciesId, x: number, z: number): CreatureState {
    const c = spawnCreature(species, x, z);
    this.addCreature(c);
    return c;
  }

  addCreature(c: CreatureState): void {
    this.creatures.push(c);
    const m = creatureModel(c.species);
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
      if (c.mode === 'tot') {
        // Kurz zur Seite kippen, dann verschwinden
        m.root.rotation.z = Math.min(Math.PI / 2, m.root.rotation.z + dt * 4);
        c.calm -= dt;
        if (c.calm < -2.5) this.removeCreature(c);
        continue;
      }
      // Weit entfernte wilde Tiere ruhen (keine KI, nur Darstellung)
      if (!c.tamed && dist > 160) {
        m.root.visible = dist < this.q.view;
        continue;
      }
      const intent = think(c, { px, pz, night, enemy: c.tamed ? enemy : undefined }, dt, this.rand);
      const sp = SPECIES[c.species];
      if (intent.attack === 'spieler') {
        this.hurtPlayer(sp.damage, `Von einem ${sp.name} getötet.`);
        sfx.growl();
      } else if (intent.attack) {
        if (hurt(intent.attack, sp.damage * 1.2)) this.hud.log(`${c.name ?? sp.name} hat einen ${SPECIES[intent.attack.species].name} erlegt.`, 'good');
      }
      const speed = intent.speed * sp.speed;
      if (speed > 0) {
        const nx = c.x + intent.dx * speed * dt;
        const nz = c.z + intent.dz * speed * dt;
        const ok = this.world.groundAt(nx, nz) > 0.25 || c.tamed;
        const blocked = this.boxes.some((b) => b.hy > 0.3 && Math.abs(nx - b.x) < b.hx + 0.5 * sp.size && Math.abs(nz - b.z) < b.hz + 0.5 * sp.size && b.y + b.hy > this.world.groundAt(nx, nz) + 0.6);
        if (ok && !blocked) {
          c.x = nx;
          c.z = nz;
        } else {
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
      if (c.tamed && c.health < sp.health) c.health = Math.min(sp.health, c.health + dt * 0.5);
      // Ins Wasser gefallene Begleiter an Land holen
      if (c.tamed && dist > 60 && c.mode === 'folgen') {
        c.x = px - Math.sin(this.player.yaw) * -3;
        c.z = pz - Math.cos(this.player.yaw) * -3;
      }
      m.root.visible = true;
      m.root.position.set(c.x, Math.max(this.world.groundAt(c.x, c.z), -0.6), c.z);
      m.root.rotation.y = c.heading;
      const phase = performance.now() / 1000 * (4 + speed * 1.4);
      m.legs.forEach((leg, i) => (leg.rotation.x = speed > 0 ? Math.sin(phase + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * 0.6 : 0));
      if (m.head) m.head.rotation.x = speed > 0 ? Math.sin(phase * 2) * 0.2 : Math.sin(performance.now() / 700) * 0.1;
      if (m.eyes) m.eyes.visible = night;
      if (c.species === 'panzerschnecke') m.body.scale.z = 1 + Math.sin(phase) * 0.05 * (speed > 0 ? 1 : 0);
    }
  }
}
