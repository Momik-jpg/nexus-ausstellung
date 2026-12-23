// 3D-Ausstellung. Wird erst geladen, wenn jemand die 3D-Ansicht will (eigener Chunk).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ScenePass } from './core/scenepass';
import { TemporalPass } from './core/temporal';
import { guideKeepsKey } from './core/guide';
import { guard, type Failure } from './core/lifecycle';
import { light as bayLight } from './exhibits/kit';
import { ENV_SIZE, reflectRoom } from './world/reflections';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { configureScans } from './world/scans';
import { PROJECTS } from './data/projects';
import { AdaptiveQuality, TIERS, frameStats, guessTier, isTouchDevice, renderMsaaFor, pixelRatioFor, resolutionReport, routeStats, settingsFor, type CompareRow, type RouteResult, type QualityMode, type Tier , mean, type DiagnoseResult, type DiagnoseRow } from './core/quality';
import { GpuTimer } from './core/gputimer';
import { Director } from './core/director';
import { bayAt, type Obstacle } from './core/walk';
import { Ambience } from './core/audio';
import { BROKEN_GLSL, calmHighlights } from './core/calm';
import { createMaterials } from './world/materials';
import { buildHall, setDustPixelRatio, type Bay } from './world/hall';
import { preloadModels } from './world/models';
import { preloadGear } from './world/gear';
import { preloadVehicles } from './world/vehicles';
import { loadInterior } from './world/interior';
import { HALL_OBSTACLES, HALL_PACKS } from './world/greenery';
import { veilOpacity } from './world/placement';
import { FinalShader } from './shaders/atmosphere';
import type { UI } from './ui/ui';
import { comfortControls, Plan } from './ui/plan';
import { COMFORT_KEY, parseComfort } from './core/comfort';
import { readJSON } from './core/storage';
import { button } from './ui/controls';
import type { Exhibit, ExhibitEnv } from './exhibits/types';

/** Räume näher als das werden vorbereitet */
const BUILD_RADIUS = 42;
/** Führung: So lange bleibt die Kamera nach der Ankunft in einem Raum stehen */
const GUIDE_DWELL_MS = 12000;

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

async function loadFonts(maxMs: number) {
  // Die Wandgravuren werden in Canvas-Texturen gezeichnet und brauchen die echten Schriften.
  const fonts = ['300 100px "IBM Plex Sans"', '400 100px "IBM Plex Sans"', '600 100px "IBM Plex Sans"', '400 40px "IBM Plex Mono"', '500 40px "IBM Plex Mono"'];
  await Promise.race([Promise.all(fonts.map((f) => document.fonts.load(f))).catch(() => undefined), new Promise((r) => setTimeout(r, maxMs))]);
}

export interface EngineOptions {
  ui: UI;
  canvas: HTMLCanvasElement;
  qualityMode: QualityMode;
  reducedMotion: boolean;
  onQualityStored(mode: QualityMode): void;
  /** Raumwechsel nach aussen melden (für die Adresse im Browser) */
  onRoute(projectId: string | null): void;
  onSuggestLite(): void;
  onContextLost(): void;
}

export interface Engine {
  gpu: string;
  enter(roomId?: string | null): void;
  /** Führung: geht nacheinander durch alle Räume und bleibt in jedem kurz stehen; jede Eingabe beendet sie */
  guide(): void;
  guideNext(): void;
  guideStop(): void;
  goTo(index: number): void;
  back(): void;
  /** Ansteuern ohne erneute Meldung nach aussen (Browser-Zurück) */
  route(projectId: string | null): void;
  setQuality(mode: QualityMode): void;
  setReducedMotion(on: boolean): void;
  sound(): boolean;
  /** Rendering und Ton anhalten (2D-Ansicht, Tab im Hintergrund) */
  setActive(on: boolean): void;
  /**
   * Misst die genannten Stufen nacheinander bei gleicher Kameraposition und stellt danach die vorige Einstellung wieder her.
   * Nur ein Renderer, damit die Messung sich nicht selbst verfälscht.
   */
  compare(tiers: Tier[], onStep?: (tier: Tier) => void): Promise<CompareRow[]>;
  /**
   * Messroute: baut zuerst alle Räume (Aufwärmen), geht dann in `seconds` Sekunden gleichmässig vom Eingang bis ans
   * Ende der Halle und misst die Bildabstände. Stufe und Auflösung bleiben währenddessen fest.
   * @returns null, wenn die Route nicht starten kann (nicht in der Halle oder eine Messung läuft)
   */
  measureRoute(seconds: number, onProgress?: (phase: 'warmup' | 'measure', fraction: number) => void): Promise<RouteResult | null>;
  /**
   * Durchgangsdiagnose: misst bei fester Kamera und fester Stufe zuerst das volle Bild und schaltet dann je einen Teil ab
   * (Verdeckung, Bloom, Kantenglättung, Schatten, Spiegelung, Transmission, halbe Pixelzahl). Kann der Browser die Zeit
   * der Grafikkarte messen, kommt sie je Durchgang dazu. Danach ist alles wie zuvor.
   * @returns null, wenn schon eine Messung läuft
   */
  diagnose(onStep?: (label: string, index: number, count: number) => void): Promise<DiagnoseResult | null>;
  /** Stellt die Demo eines Raums auf eine benannte Stelle ein (Direktlink aus der Projektansicht) */
  showPoint(projectId: string, key: string): void;
}

/** Wirft, wenn WebGL 2 nicht verfügbar ist */
export async function startEngine(o: EngineOptions): Promise<Engine> {
  // Die Demos laden gleichzeitig mit den Modellen und Einrichtungen
  const exhibits = import('./exhibits');
  exhibits.catch(() => undefined);
  const { ui, canvas } = o;
  // Kantenglättung übernimmt der Composer (MSAA ab Stufe Hoch). Stufe Niedrig rendert direkt.
  calmHighlights();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const { tier: guessed, gpu } = guessTier(renderer.getContext());
  const quality = new AdaptiveQuality(guessed, o.qualityMode);
  let settings = settingsFor(quality.tier);
  let pixelRatio = 1;

  // Die Fehlerabfrage nach jedem Übersetzen wartet auf den Grafiktreiber; im Betrieb braucht sie niemand
  renderer.debug.checkShaderErrors = import.meta.env.DEV;

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); o.onContextLost(); });

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  // Schatten werden nicht automatisch jedes Bild neu berechnet, sondern gezielt angefordert (siehe Bildschleife)
  renderer.shadowMap.autoUpdate = false;
  let shadowTick = 0, shadowDirty = true;
  const lastSun = new THREE.Vector3(Infinity, 0, 0);
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0b0c);
  scene.fog = new THREE.FogExp2(0x0a0b0c, 0.0065);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04, 0.1, 100, { size: ENV_SIZE }).texture;
  pmrem.dispose();
  scene.environmentIntensity = 0.6;

  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.05, 220);
  const director = new Director(camera, canvas);
  director.reducedMotion = o.reducedMotion;
  const audio = new Ambience();

  ui.setLoading('Schriften werden geladen');
  await loadFonts(1200);
  ui.setLoading('Oberflächen werden geladen');
  await nextFrame();
  // Kleine Texturen nur auf Stufe Niedrig und auf Touch-Geräten mit Stufe Mittel; wer Hoch oder Ultra wählt, bekommt die grossen
  const small = quality.tier === 'low' || (isTouchDevice() && quality.tier === 'medium');
  // Schräg gesehene Böden und Wände bleiben mit hoher anisotroper Filterung scharf
  const aniso = Math.min(small ? 4 : 16, renderer.capabilities.getMaxAnisotropy());
  const mats = await createMaterials(small ? 512 : 1024, small, aniso);

  // Pflanzenmodelle vor dem Bau laden. Kamen sie erst später an, entstanden ihre beiden Shader mitten im Gehen, und
  // der Grafikprozess stand dafür je rund 1,4 s (im Browser-Trace als ein einzelner langer WebGL-Befehl sichtbar).
  // Höchstens 6 s warten: Bei schlechter Verbindung wachsen die Pflanzen wie bisher nach, und Räume, die vor den
  // Modellen der Exponate gebaut werden, zeigen deren einfache Formen (siehe world/models.ts).
  ui.setLoading('Modelle werden geladen');
  // Einrichtungen, die gleich im Blick sind: die ersten vier Räume und der Raum aus der Adresse
  const first = PROJECTS.filter((p, i) => i < 4 || p.id === location.hash.slice(1)).map((p) => p.id);
  await Promise.race([Promise.all([preloadModels(), preloadGear(), preloadVehicles(), ...[...HALL_PACKS, ...first].map(loadInterior)]), new Promise<void>((r) => window.setTimeout(r, 6000))]);

  ui.setLoading('Halle wird gebaut');
  await nextFrame();
  // Fester Lichtsatz für die Räume (siehe ExhibitEnv.stage): ein Punktlicht und ein Spot mit Schatten.
  // Sie bestehen von Anfang an, damit sich die Zahl der Lichter und Schatten nie ändert.
  const stagePoint = new THREE.PointLight(0xffffff, 0, 6, 2);
  const stageSpot = new THREE.SpotLight(0xffffff, 0, 18, 0.55, 0.35, 1.6);
  stageSpot.shadow.mapSize.set(1024, 1024);
  stageSpot.shadow.bias = -0.0006;
  stageSpot.shadow.camera.near = 0.3;
  // Die Schattenkarte dieses Spots rechnet nur, wenn sein Raum es anfordert
  stageSpot.shadow.autoUpdate = false;
  scene.add(stagePoint, stageSpot, stageSpot.target);
  const stageOwner = new Map<THREE.Light, THREE.Object3D>();
  const env: ExhibitEnv = {
    renderer, camera, mats, settings: () => settings,
    reducedMotion: () => director.reducedMotion, toast: (m) => ui.toast(m), resetView: () => resetRoomView(),
    prepare: (object) => { queueTextures(object); return precompile(object, scene).then(() => undefined, () => undefined); },
    stage: { point: stagePoint, spot: stageSpot, claim: (light, owner) => { stageOwner.set(light, owner); } }
  };
  let resetRoomView: () => void = () => undefined;
  configureScans(small, aniso);
  const hall = buildHall(PROJECTS, mats, settings, aniso);
  scene.add(hall.group);

  // Lichtpool: wenige Spots, die den nächstgelegenen gebauten Räumen zugeteilt werden (konstante Shaderkosten)
  // Gemeldet: «beim Gehen ist immer nur ein Licht an». Mit 3 Spots bekamen nur die drei nächsten Räume Licht, und
  // weil die Räume abwechselnd links und rechts alle 7 m liegen, tauschten die Ränge beim Gehen ständig: Ein Raum
  // wurde hell, der vorherige dunkel. Ab Stufe Hoch reichen 6 Spots für alle Räume, die man vom Gang aus offen
  // sieht (rund ±20 m). Die Zahl bleibt für die Sitzung fest, sonst müssten alle Shader neu übersetzt werden.
  const POOL = TIERS.indexOf(quality.tier) >= TIERS.indexOf('high') ? 6 : 3;
  const pool = Array.from({ length: POOL }, () => {
    const s = new THREE.SpotLight(0xffffff, 0, 16, 0.6, 0.6, 1.4);
    scene.add(s, s.target);
    return s;
  });

  // Postprocessing
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 }));
  // Kantenglättung nur im Szenendurchgang; die Ziele des Composers bleiben ohne MSAA (siehe scenepass.ts)
  const scenePass = new ScenePass(scene, camera);
  composer.addPass(scenePass);
  // Umgebungsverdeckung: dunkelt Ecken, Fugen und Kontaktstellen ab (nur Hoch und Ultra)
  const gtao = new GTAOPass(scene, camera, 256, 256);
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = 0.85;
  gtao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 12 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  // AO in halber Auflösung: weich genug, kostet aber nur ein Viertel der Pixel
  const gtaoSetSize = gtao.setSize.bind(gtao);
  gtao.setSize = (w: number, h: number) => gtaoSetSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
  composer.addPass(gtao);
  // Tiefe aus dem Szenendurchgang, Richtungen daraus berechnet. Früher zeichnete der Pass die Szene dafür noch einmal
  // (in der Halle auf Ultra 294 von 1207 Zeichenaufrufen je Bild). Glas und Lichtschächte schreiben keine Tiefe
  // und werfen darum weiterhin keine Verdeckung. Erst ohne Vorgabe bauen, dann umstellen (r180 stürzt sonst ab).
  gtao.setGBuffer(scenePass.depthTexture);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.5, 0.95);
  // Auch hinter der Umgebungsverdeckung darf kein ungültiger Bildpunkt ins Leuchten geraten (siehe BROKEN_GLSL)
  bloom.materialHighPassFilter.fragmentShader = BROKEN_GLSL + bloom.materialHighPassFilter.fragmentShader
    .replace('float v = luminance', 'if (broken(texel.rgb)) texel = vec4(0.0);\n\t\t\tfloat v = luminance');
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const temporal = new TemporalPass(camera, scenePass.depthTexture);
  scenePass.before = () => temporal.shift();
  scenePass.after = () => temporal.undo();
  composer.addPass(temporal);
  const finalPass = new ShaderPass(FinalShader);
  composer.addPass(finalPass);

  // Eingriffe der Durchgangsdiagnose in die Bildgrösse; im Normalbetrieb neutral
  const diag = { scale: 1, noMsaa: false };
  const gpuTimer = new GpuTimer(renderer.getContext() as WebGL2RenderingContext);
  /** Solange gesetzt, wird jeder Durchgang einzeln gemessen */
  let timing = false;
  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    pixelRatio = pixelRatioFor(settings, w, h, quality.resScale * diag.scale);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h);
    // Fenster, Pixeldichte und Stufe bestimmen MSAA. Eine adaptive Drosselung darf MSAA nicht erhöhen.
    const samples = diag.noMsaa ? 0 : renderMsaaFor(settings, w, h);
    scenePass.samples = samples;
    // Renderziele exakt so gross wie der Zeichenpuffer (ganze Pixel). Mit CSS-Grösse × Faktor entstanden
    // gebrochene Zielgrössen wie 5129,43 × 2885,31.
    const buf = renderer.getDrawingBufferSize(new THREE.Vector2());
    composer.setPixelRatio(1);
    composer.setSize(buf.x, buf.y);
    // Bloom rechnet ohnehin in halber Auflösung, das genügt auch hier
    bloom.resolution.set(buf.x, buf.y);
    setDustPixelRatio(hall, pixelRatio);
    hall.resizeMirror();
  };
  window.addEventListener('resize', resize);

  const applyTier = (t: Tier) => {
    settings = settingsFor(t);
    renderer.shadowMap.enabled = settings.shadows;
    // Schatten des Raumspots hängen nur an der Stufe, nie am Betreten eines Raums
    stageSpot.castShadow = settings.shadows;
    shadowDirty = true;
    mats.applyTier(settings);
    hall.applyTier(settings);
    bloom.enabled = settings.bloom;
    gtao.enabled = settings.ao;
    // Tiefe für die Verdeckung und für die zeitliche Glättung
    scenePass.keepDepth = temporal.enabled = settings.postprocessing;
    temporal.reset();
    // Der Blick durch Glas wird als eigenes Bild der Szene vorgerechnet; dessen Auflösung bestimmt die Stufe
    renderer.transmissionResolutionScale = settings.transmissionScale;
    // Filmkorn zurückhaltend: stärker wirkt es wie Bildrauschen
    finalPass.uniforms.uGrain.value = 0.01;
    hall.bays.forEach((b) => b.exhibit?.setTier?.(settings));
    resize();
    ui.setTier(t, quality.mode);
  };
  quality.onTier = applyTier;
  quality.onResolution = () => resize();
  quality.onSuggestLite = () => o.onSuggestLite();
  applyTier(quality.tier);

  /**
   * Shader vorab übersetzen, und zwar die Variante, die später gezeichnet wird: Mit Nachbearbeitung geht das Bild
   * in ein Zwischenziel (linearer Farbraum, kein Tonwert im Material), ohne sie direkt auf die Zeichenfläche.
   * Ohne diese Angabe übersetzte three.js vorab die falsche Variante und beim ersten Zeichnen blockierend die richtige.
   */
  const precompile = (object: THREE.Object3D, targetScene: THREE.Scene | null = null): Promise<unknown> => {
    // Auch anfangs unsichtbare Teile übersetzen (Türschleier, Knochenansicht, Vergleichsmodell): Sonst entsteht ihr
    // Shader blockierend in dem Bild, in dem sie zum ersten Mal erscheinen (gemessen: 40 bis 240 ms).
    const hidden: THREE.Object3D[] = [];
    object.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    renderer.setRenderTarget(settings.postprocessing ? composer.renderTarget1 : null);
    try { return renderer.compileAsync(object, camera, targetScene); } finally {
      renderer.setRenderTarget(null);
      for (const o of hidden) o.visible = false;
    }
  };

  /**
   * Schatten-Shader vorab übersetzen. compileAsync erfasst nur die Materialien der Szene, nicht die Tiefenmaterialien,
   * mit denen three.js die Schattenkarten zeichnet. Diese entstehen erst, wenn ein Schattenwerfer zum ersten Mal in
   * eine Schattenkamera gerät, und zwar blockierend mitten im Bild. Gemessen (WebGL-Mitschnitt beim Gang durch die
   * Halle, Stufe Hoch): nach dem Laden entstand genau ein Programm, eine Tiefenvariante für instanzierte Teile mit
   * eigener Farbe je Instanz. Deshalb einmal die ganze Szene zeichnen, mit `object` ohne Sichtbarkeitsprüfung:
   * Dabei entstehen alle Schattenvarianten seiner Teile (und die Schattenkarte des Raumspots).
   * Ziel ist das Zwischenbild des Composers (volle Grösse, überschreibt der nächste Szenendurchgang ohnehin). Ein
   * 1 × 1-Ziel war falsch: Das Glas-Vorbild richtet seine Grösse nach dem aktuellen Ziel (1 × 0,5 → 0 Pixel), WebGL
   * meldete dann hunderte Fehler «Framebuffer is incomplete», und das Glas-Vorbild wurde jedes Mal neu angelegt.
   */
  const warmShadows = (object: THREE.Object3D) => {
    if (!renderer.shadowMap.enabled) return;
    const restore: (() => void)[] = [];
    // Vorfahren müssen sichtbar sein (ein Raum ist während des Aufbaus ausgeblendet)
    for (let o: THREE.Object3D | null = object; o; o = o.parent) {
      if (!o.visible) { const x = o; x.visible = true; restore.push(() => { x.visible = false; }); }
    }
    object.traverse((o) => {
      if (!o.visible) { o.visible = true; restore.push(() => { o.visible = false; }); }
      if (o.frustumCulled) { o.frustumCulled = false; restore.push(() => { o.frustumCulled = true; }); }
    });
    renderer.shadowMap.needsUpdate = true;
    if (stageSpot.castShadow) stageSpot.shadow.needsUpdate = true;
    hall.suspendMirror(true);
    try {
      renderer.setRenderTarget(composer.renderTarget1);
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(null);
      hall.suspendMirror(false);
      for (const undo of restore) undo();
      // Die Schattenkarten enthalten jetzt Teile ausserhalb des Blickfelds: im nächsten Bild neu rechnen
      shadowDirty = true;
    }
  };

  // Texturen eines neuen Raums vorab hochladen, höchstens eine je Bild. Sonst lädt der Treiber jede Textur in dem
  // Bild hoch, in dem sie zum ersten Mal sichtbar wird (gemessen auf Hoch: 15 Uploads, zusammen rund 1 s beim Gehen).
  const textureQueue: THREE.Texture[] = [];
  const queued = new WeakSet<THREE.Texture>();
  const queueTextures = (object: THREE.Object3D) => {
    object.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m) return;
      for (const mat of Array.isArray(m) ? m : [m]) {
        for (const value of Object.values(mat)) {
          const t = value as THREE.Texture | null;
          if (t && t.isTexture && !queued.has(t)) { queued.add(t); textureQueue.push(t); }
        }
      }
    });
  };
  const uploadOneTexture = () => {
    while (textureQueue.length) {
      const t = textureQueue.shift()!;
      const img = t.image as { width?: number; complete?: boolean } | null;
      // Nur fertig geladene Bilder; was noch lädt, lädt three.js später wie bisher hoch
      if (!img || !img.width || img.complete === false) continue;
      renderer.initTexture(t);
      return;
    }
  };

  // Mattglas braucht ein Vorbild der ganzen Szene und Exponate stehen auch in der Schattenkarte der Sonne, obwohl
  // das Dach sie verdeckt. Beides nur im betretenen Raum; durch die Tür aus der Ferne sieht man den Unterschied nicht.
  const rich = new Map<number, { on: boolean; frost: THREE.Mesh[]; casters: THREE.Object3D[] }>();
  const setRich = (i: number, on: boolean) => {
    const root = hall.bays[i].exhibit!.root;
    let r = rich.get(i);
    if (!r) {
      r = { on: true, frost: [], casters: [] };
      root.traverse((o) => {
        if ((o as THREE.Mesh).material === mats.frostedGlass) r!.frost.push(o as THREE.Mesh);
        if (o.castShadow && !(o as THREE.Light).isLight) r!.casters.push(o);
      });
      rich.set(i, r);
    }
    if (r.on === on) return;
    r.on = on;
    for (const m of r.frost) m.material = on ? mats.frostedGlass : mats.frostedFar;
    for (const o of r.casters) o.castShadow = on;
    shadowDirty = true;
  };
  // Beide Glasarten beim Laden übersetzen (ein unsichtbares Teil genügt, siehe precompile)
  const frostProbe = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), mats.frostedFar);
  frostProbe.visible = false;
  scene.add(frostProbe);

  // ---------- Räume bei Bedarf bauen ----------
  const building = new Set<number>(), reflected = new Set<number>();
  let longestBuild = { ms: 0, room: '' };
  const fpsByRoom: [number, number][] = [];
  const { FACTORIES } = await exhibits;
  const ensureRoom = (i: number): Exhibit => {
    const bay = hall.bays[i];
    if (bay.exhibit) return bay.exhibit;
    // Der Aufbau läuft im Bild: seine Dauer messen, damit kurze Ruckler beim Näherkommen erklärbar sind
    const t0 = performance.now();
    // Exponate laufen in einer Hülle (core/lifecycle.ts): Fällt eines aus, steht nur dieser Raum still
    const onFail = (f: Failure) => {
      console.error(`Exponat «${bay.project.id}» ausgefallen (${f.where}): ${f.message}`);
      env.toast(`Die Demo «${bay.project.name}» ist ausgefallen. Die übrige Ausstellung läuft weiter.`);
    };
    const showFailure = (host: unknown, f: Failure) => {
      const p = document.createElement('p');
      p.className = 'ctl-warn';
      p.setAttribute('role', 'alert');
      p.textContent = `Diese Demo ist ausgefallen und steht still (${f.where}: ${f.message}). Die übrige Ausstellung funktioniert weiter; ein Neuladen der Seite startet die Demo neu.`;
      (host as HTMLElement).append(p);
    };
    let ex: Exhibit;
    try {
      ex = guard(FACTORIES[bay.project.id](bay.project, env), onFail, showFailure);
    } catch (e) {
      // Schon der Aufbau scheitert: ein leerer Raum mit Hinweis statt einer stehenden Ausstellung
      const f: Failure = { where: 'create', message: e instanceof Error ? `${e.name}: ${e.message}` : String(e) };
      onFail(f);
      ex = guard<Exhibit>({
        project: bay.project, root: new THREE.Group(), accent: '#c9c9cf',
        focus: new THREE.Vector3(0, 1.8, -5.5), view: new THREE.Vector3(0, 2, 1),
        light: bayLight([0, 6.5, -3], [0, 1, -5.5], 0xffffff, 120),
        update: () => undefined,
        buildControls: (host) => showFailure(host, f)
      }, onFail, showFailure);
    }
    ex.setTier?.(settings);
    hall.attach(i, ex, env.toast, env.prepare);
    const ms = performance.now() - t0;
    if (ms > longestBuild.ms) longestBuild = { ms, room: bay.project.room };
    // Shader des neuen Raums im Hintergrund vorbereiten, solange er noch ausgeblendet ist
    // compileAsync erfasst nur sichtbare Objekte; bis die Shader fertig sind, bleibt der Raum danach ausgeblendet
    bay.group.visible = true;
    building.add(i);
    queueTextures(bay.group);
    precompile(bay.group, scene).catch(() => undefined)
      .then(() => { try { warmShadows(bay.group); } catch { /* nur Vorbereitung */ } })
      .finally(() => building.delete(i));
    return ex;
  };
  const loadedRooms = () => hall.bays.filter((b) => b.exhibit).length;

  // Nur die Räume bauen, die von der Startkamera aus nah sind
  ui.setLoading('Erste Räume werden gebaut');
  await nextFrame();
  hall.bays.forEach((b, i) => { if (b.worldFocus.distanceTo(camera.position) < BUILD_RADIUS) ensureRoom(i); });

  ui.setLoading('Shader werden vorbereitet');
  await nextFrame();
  try { await precompile(scene); } catch { renderer.compile(scene, camera); }
  // Auch die Halle selbst (Pflanzen, Bänke): ihre Schattenwerfer liegen anfangs grösstenteils ausserhalb der Sonnenkamera
  warmShadows(scene);

  // Die übrigen Räume schon jetzt bauen und übersetzen, den nächsten zuerst. Das Übersetzen der Shader belegt die
  // Grafikkarte; läuft es später im Hintergrund, friert das Bild beim Gehen für Sekunden ein, obwohl das Skript nur
  // wenige Millisekunden braucht (gemessen auf der Live-Seite: einzelne Bilder von 0,7 bis 3,4 s). Während des
  // Ladens sieht das niemand. Das Zeitbudget hält die Ladezeit auf schwachen Geräten in Grenzen; was dann noch
  // fehlt, entsteht im Stand (siehe prebuild).
  ui.setLoading('Räume werden vorbereitet');
  await nextFrame();
  {
    const BUDGET_MS = 12000;
    const t0 = performance.now();
    const order = hall.bays.map((b, i) => ({ i, d: b.worldFocus.distanceTo(camera.position) })).filter((x) => !hall.bays[x.i].exhibit).sort((a, b) => a.d - b.d);
    for (const { i } of order) {
      if (performance.now() - t0 > BUDGET_MS) break;
      ensureRoom(i);
      while ((building.has(i) || textureQueue.length > 0) && performance.now() - t0 < BUDGET_MS + 4000) { uploadOneTexture(); await nextFrame(); }
    }
  }

  // ---------- Navigation ----------
  let started = false;
  let activeIndex = -1;
  const enterRoom = (i: number, report = true) => {
    const bay = hall.bays[i];
    const ex = ensureRoom(i);
    if (activeIndex >= 0 && activeIndex !== i) hall.bays[activeIndex].exhibit?.onLeave?.();
    activeIndex = i;
    ui.closeRoom(false);
    ui.setAccent(ex.accent);
    if (report) o.onRoute(bay.project.id);
    director.enterBay(bay, () => {
      ui.openRoom(i, (host) => { ex.buildControls(host); bay.details?.buildControls(host); }, ex.tap);
      plan.visit(i);
      ex.onEnter?.();
      audio.setRoom(bay.project.id);
      guideArrived(i);
    });
  };
  // Ausgangsansicht des aktiven Raums wiederherstellen (für «Ansicht zurücksetzen» in den Exponaten)
  resetRoomView = () => { if (activeIndex >= 0 && director.mode === 'room') director.enterBay(hall.bays[activeIndex]); };
  const leaveRoom = (report = true, fly = true) => {
    if (activeIndex < 0) return;
    if (director.isFlying) director.skipFlight();
    hall.bays[activeIndex].exhibit?.onLeave?.();
    hall.bays[activeIndex].details?.hover(null);
    ui.setHover(false);
    activeIndex = -1;
    ui.closeRoom();
    audio.setRoom(null);
    if (report) o.onRoute(null);
    if (fly) director.enterTour();
  };
  // ---------- Freies Gehen (Taste Z) ----------
  // Sockel der Exponate: Die Spielfigur geht um sie herum statt hindurch. Einmal je gebautem Raum ermittelt.
  const obstacleCache = new Map<number, Obstacle | null>(), furniture = new Map<number, Obstacle[]>();
  const walkObstacles = (): Obstacle[] => {
    const out: Obstacle[] = [...HALL_OBSTACLES];
    hall.bays.forEach((b, i) => {
      if (!b.exhibit) return;
      if (!obstacleCache.has(i)) {
        const box = new THREE.Box3().setFromObject(b.exhibit.root);
        let o: Obstacle | null = null;
        if (!box.isEmpty() && box.min.y < 1.6) {
          const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
          o = { x: c.x, z: c.z, r: THREE.MathUtils.clamp(Math.max(sz.x, sz.z) / 2, 0.4, 2.4) };
        }
        obstacleCache.set(i, o);
      }
      const o = obstacleCache.get(i);
      if (o) out.push(o);
      // Möbel: belegte Bodenfelder von 25 cm. Der Abstand der Figur ist grösser als nötig, darum etwas abgezogen
      if (!furniture.has(i) && b.details?.occupied.length) {
        const p = new THREE.Vector3();
        furniture.set(i, b.details.occupied.map(([x, z]) => { b.group.localToWorld(p.set(x, 0, z)); return { x: p.x, z: p.z, r: -0.15 }; }));
      }
      out.push(...(furniture.get(i) ?? []));
    });
    return out;
  };
  const toggleWalk = () => {
    if (director.mode === 'walk') {
      ui.setWalk(false);
      const i = bayAt(camera.position, hall.bays);
      // Steht man schon im Raum, fährt die Kamera innerhalb des Raums zur Ausgangsansicht statt durch die Tür hinaus und zurück
      if (i >= 0) { director.activeBay = hall.bays[i]; enterRoom(i); }
      else director.leaveWalk();
      return;
    }
    // Auch während einer Kamerafahrt: Z wirkt sofort, statt still ignoriert zu werden (auf dem Startbild nicht)
    if (director.mode !== 'tour' && director.mode !== 'room' && !director.isFlying) return;
    if (activeIndex >= 0) leaveRoom(true, false);
    director.enterWalk();
    ui.setWalk(true);
  };
  const start = () => {
    if (started) return;
    started = true;
    ui.showChrome();
    quality.reset();
    // Übrige Einrichtungen einzeln im Hintergrund holen, damit ein Sprung in einen fernen Raum nicht in leere Wände führt
    if (!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) void (async () => { for (const p of PROJECTS) await loadInterior(p.id); })();
  };
  const goTo = (i: number, report = true) => {
    start();
    if (director.mode === 'walk') ui.setWalk(false);
    if (director.isFlying) director.skipFlight();
    // Die Fahrt endet im nächsten Bild; der neue Flug startet danach
    requestAnimationFrame(() => enterRoom(i, report));
  };

  // ---------- Führung ----------
  // Die Kamera geht von selbst durch alle Räume und bleibt in jedem stehen. Sie ist ein Angebot: Jede Eingabe
  // (Zeiger, Rad, Taste) beendet sie dort, wo man gerade ist.
  let guide: { index: number; timer: number } | null = null;
  const guideState = (dwellMs: number) => ({ index: guide!.index, count: PROJECTS.length, name: PROJECTS[guide!.index].name, dwellMs });
  /** `byUser`: Der Besucher übernimmt im Raum; die Adresse soll dann den Raum nennen (ein Eintrag im Verlauf, nicht elf). */
  const guideStop = (byUser: boolean) => {
    if (!guide) return;
    window.clearTimeout(guide.timer);
    guide = null;
    ui.setGuide(null);
    if (byUser && activeIndex >= 0) o.onRoute(PROJECTS[activeIndex].id);
  };
  const guideGo = (i: number) => {
    if (guide) window.clearTimeout(guide.timer);
    guide = { index: i, timer: 0 };
    ui.setGuide(guideState(0));
    start();
    if (director.isFlying) director.skipFlight();
    requestAnimationFrame(() => { if (guide?.index === i) enterRoom(i, false); });
  };
  const guideNext = () => {
    if (!guide) return;
    if (guide.index + 1 < PROJECTS.length) { guideGo(guide.index + 1); return; }
    guideStop(true);
    ui.toast('Führung beendet. Du bist im letzten Raum und steuerst jetzt selbst.');
  };
  function guideArrived(i: number) {
    if (!guide || guide.index !== i) return;
    window.clearTimeout(guide.timer);
    guide.timer = window.setTimeout(guideNext, GUIDE_DWELL_MS);
    ui.setGuide(guideState(GUIDE_DWELL_MS));
  }
  {
    const takeOver = (e: Event) => {
      if (!guide) return;
      const t = e.target instanceof Element ? e.target : null;
      // Die Leiste der Führung selbst bedienen heisst nicht übernehmen
      if (t?.closest('.guide')) return;
      if (e instanceof KeyboardEvent && guideKeepsKey(e.key)) return;
      guideStop(true);
    };
    window.addEventListener('pointerdown', takeOver, true);
    window.addEventListener('keydown', takeOver, true);
    window.addEventListener('wheel', takeOver, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) guideStop(true); });
  }

  // ---------- Übersichtsplan und Regler ----------
  const plan = new Plan({
    bays: hall.bays,
    where: () => ({ room: activeIndex >= 0 ? activeIndex : bayAt(camera.position, hall.bays), x: camera.position.x, z: camera.position.z }),
    goTo: (i) => goTo(i),
    guide: () => guideGo(0),
    onVisited: (v) => ui.setVisited(v)
  });
  document.body.append(plan.dialog);
  const planBtn = button(ui.tools, 'Plan', () => plan.show());
  planBtn.className = 'tool-btn';
  planBtn.setAttribute('aria-label', 'Plan: Übersicht aller Räume');
  ui.tools.prepend(planBtn);
  const comfort = parseComfort(readJSON<unknown>(COMFORT_KEY, null));
  director.setComfort(comfort);
  comfortControls(ui.comfort, comfort, (c) => director.setComfort(c));

  const nearestBay = (): number | null => {
    if (director.mode === 'walk') {
      const inside = bayAt(camera.position, hall.bays);
      if (inside >= 0) return inside;
      // Im Gang: der Raum, auf dessen Öffnung man blickt und dem man nahe ist
      const dir = camera.getWorldDirection(new THREE.Vector3());
      let best: number | null = null, bd = 8;
      hall.bays.forEach((b, i) => {
        const to = b.doorstep.clone().sub(camera.position); to.y = 0;
        const d = to.length();
        if (d < bd && (d < 2.5 || to.normalize().dot(dir) > 0.35)) { bd = d; best = i; }
      });
      return best;
    }
    if (director.mode !== 'tour') return null;
    const z = camera.position.z;
    let best: number | null = null, bd = 6.5;
    hall.bays.forEach((b, i) => { const d = Math.abs(b.z - z - 3); if (d < bd) { bd = d; best = i; } });
    return best;
  };

  // ---------- Eingabe ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hits = hall.bays.map((b) => b.hit);
  let pointerConsumed = false;
  let touchY: number | null = null;
  /** Ziehen zum Umsehen beim freien Gehen */
  let drag: { x: number; y: number; moved: number } | null = null;
  const setNdc = (e: PointerEvent | MouseEvent) => { ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); };
  const pickBay = (): Bay | null => {
    const h = ray.intersectObjects(hits, false)[0];
    return h && h.distance < 40 ? hall.bays[h.object.userData.bayIndex as number] : null;
  };
  const activeExhibit = () => (activeIndex >= 0 && director.mode === 'room' ? hall.bays[activeIndex].exhibit : null);

  canvas.addEventListener('pointerdown', (e) => {
    if (director.isFlying) { director.skipFlight(); return; }
    setNdc(e);
    if (director.mode === 'walk') { drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture?.(e.pointerId); return; }
    const ex = activeExhibit();
    if (ex) {
      // Infotafel und Lichtschalter haben Vorrang vor der Demo des Raums
      pointerConsumed = hall.bays[activeIndex].details?.click(ray) || (ex.pointer?.(ray, 'down') ?? false);
      if (pointerConsumed) director.controls.enabled = false;
    } else if (director.mode === 'tour' && e.pointerType !== 'mouse') {
      touchY = e.clientY;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (director.mode === 'walk') {
      setNdc(e);
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        drag.x = e.clientX; drag.y = e.clientY;
        director.walkLook(dx, dy);
      } else ui.setHover(!!pickBay());
      return;
    }
    director.setParallax((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    setNdc(e);
    const ex = activeExhibit();
    if (ex) {
      ex.pointer?.(ray, 'move');
      ui.setHover((hall.bays[activeIndex].details?.hover(ray) ?? false) || (ex.hover?.(ray) ?? false));
    } else if (director.mode === 'tour') {
      if (touchY !== null) { director.scroll((touchY - e.clientY) * 0.0012); touchY = e.clientY; }
      ui.setHover(!!pickBay());
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    setNdc(e);
    const ex = activeExhibit();
    if (ex) {
      ex.pointer?.(ray, 'up');
      if (pointerConsumed) { director.controls.enabled = true; pointerConsumed = false; }
    }
  });
  canvas.addEventListener('click', (e) => {
    if (director.mode === 'walk') {
      // Nur ein Klick ohne Ziehen öffnet einen Raum
      const clicked = drag === null || drag.moved < 6;
      drag = null;
      setNdc(e);
      const b = clicked ? pickBay() : null;
      if (b) { ui.setWalk(false); enterRoom(hall.bays.indexOf(b)); }
      return;
    }
    if (director.mode !== 'tour') return;
    setNdc(e);
    const b = pickBay();
    if (b) enterRoom(hall.bays.indexOf(b));
  });
  canvas.addEventListener('pointercancel', () => { touchY = null; drag = null; });
  window.addEventListener('pointerup', () => { touchY = null; if (drag && drag.moved >= 6) drag = null; });
  canvas.addEventListener('wheel', (e) => {
    if (director.mode === 'tour') director.scroll(e.deltaY * 0.00035);
  }, { passive: true });

  const keys = new Set<string>();
  window.addEventListener('keydown', (e) => {
    if (!active) return;
    // Das Ziel ist nicht immer ein Element (z. B. das Fenster selbst): dann wie ein Tastendruck auf der Seite behandeln
    const t = e.target instanceof Element ? (e.target as HTMLElement) : document.body;
    // Eingabefelder, offene Dialoge und Hinweise haben Vorrang vor der Szenensteuerung
    if (t.closest('input, textarea, select, dialog, .notice') || ui.dialogOpen) return;
    if (director.isFlying && (e.key === 'Escape' || e.key === ' ')) { director.skipFlight(); e.preventDefault(); return; }
    const ex = activeExhibit();
    if (ex?.key?.(e, true)) { e.preventDefault(); return; }
    if (!started && e.key !== 'Escape') return;
    const onButton = !!t.closest('button, a');
    if ((e.key === 'z' || e.key === 'Z') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { toggleWalk(); e.preventDefault(); return; }
    if ((e.key === 'm' || e.key === 'M') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { plan.show(); e.preventDefault(); return; }
    if (director.mode === 'walk') {
      if (e.key === 'Escape') { toggleWalk(); return; }
      if (e.key === 'Enter' && !onButton) { const n = nearestBay(); if (n !== null) { ui.setWalk(false); enterRoom(n); } return; }
      keys.add(e.key.toLowerCase());
      if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault();
      return;
    }
    if (e.key === 'Escape') { if (activeIndex >= 0) leaveRoom(); return; }
    if (!started) return;
    if (director.mode === 'tour') {
      if (e.key === 'Enter' && !onButton) { const n = nearestBay(); if (n !== null) enterRoom(n); return; }
      keys.add(e.key.toLowerCase());
    } else if (director.mode === 'room' && !onButton) {
      if (e.key === 'ArrowRight') enterRoom((activeIndex + 1) % PROJECTS.length);
      if (e.key === 'ArrowLeft') enterRoom((activeIndex + PROJECTS.length - 1) % PROJECTS.length);
    }
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.key.toLowerCase());
    hall.bays[activeIndex]?.exhibit?.key?.(e, false);
  });
  window.addEventListener('blur', () => keys.clear());

  // ---------- Schleife ----------
  const clock = new THREE.Clock();
  const focus = new THREE.Vector3();
  let statAcc = 0;
  const bufSize = new THREE.Vector2();
  renderer.info.autoReset = false;
  let lastCalls = 0, lastTriangles = 0;
  let measuring: number[] | null = null;
  let comparing = false;
  let viewShift = 0;
  /** Vergrösserung der Oberfläche auf sehr grossen Bildschirmen (CSS-Variable --zoom) */
  let uiZoom = 1;
  const readZoom = () => { uiZoom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1; };
  readZoom();
  window.addEventListener('resize', readZoom);
  let lastNear: number | null = -1;
  const lightScore = hall.bays.map(() => 0);
  const poolBay = pool.map(() => -1);
  const poolLevel = pool.map(() => 0);

  const frame = () => {
    const raw = clock.getDelta();
    // Die Leistungsmessung bekommt die echte Frame-Zeit, Simulation und Kamera eine begrenzte
    quality.tick(raw);
    if (measuring) measuring.push(raw * 1000);
    const dt = Math.min(raw, 0.1);
    const t = clock.elapsedTime;

    if (director.mode === 'tour') {
      const f = (keys.has('arrowup') || keys.has('w') ? 1 : 0) - (keys.has('arrowdown') || keys.has('s') ? 1 : 0);
      if (f) director.scroll(f * dt * 0.09);
    } else if (director.mode === 'walk') {
      const k = (...n: string[]) => (n.some((x) => keys.has(x)) ? 1 : 0);
      director.walkBays = hall.bays;
      director.walkObstacles = walkObstacles();
      director.walkInput = {
        forward: k('arrowup', 'w') - k('arrowdown', 's'),
        strafe: k('d') - k('a'),
        turn: k('arrowright', 'e') - k('arrowleft', 'q'),
        run: keys.has('shift')
      };
    }
    director.update(dt, t);
    // Im Raum den Bildmittelpunkt nach links schieben, damit das Objekt nicht hinter dem Panel liegt
    const w = window.innerWidth, h = window.innerHeight;
    const shiftTarget = activeIndex >= 0 && w > 760 ? Math.min(220 * uiZoom, w * 0.16) : 0;
    viewShift = THREE.MathUtils.lerp(viewShift, shiftTarget, 1 - Math.exp(-3 * dt));
    if (Math.abs(viewShift) > 0.5) camera.setViewOffset(w, h, viewShift, 0, w, h);
    else if (camera.view?.enabled) camera.clearViewOffset();
    director.focusPoint(focus);
    hall.update(dt, t, focus, camera.position);
    // Schatten nur bei Bedarf neu berechnen: im Raum jedes Bild (Exponate bewegen sich, das Schattentheater lebt davon),
    // im Gang und auf dem Startbild nur, wenn die Schattenkarte gewandert ist, sonst jedes vierte Bild
    shadowTick++;
    const sunMoved = !hall.sun.position.equals(lastSun);
    if (sunMoved) lastSun.copy(hall.sun.position);
    if (director.mode === 'room' || director.isFlying || sunMoved || shadowDirty || shadowTick % 4 === 0) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }

    // Räume: höchstens einen neuen pro Bild bauen, entfernte ausblenden und nicht animieren
    let builtThisFrame = false;
    // Im Raum nur den eigenen und den gegenüberliegenden Raum zeichnen; die übrigen liegen hinter Wänden
    const inRoom = director.mode === 'room' && activeIndex >= 0;
    const activeZ = inRoom ? hall.bays[activeIndex].z : 0;
    hall.bays.forEach((b, i) => {
      const d = b.worldFocus.distanceTo(camera.position);
      if (!b.exhibit && d < BUILD_RADIUS && !builtThisFrame) { ensureRoom(i); builtThisFrame = true; }
      // Vom Gang aus bleibt jede Öffnung geschlossen: Räume ab 52 m und Räume im Aufbau waren früher ganz ausgeblendet,
      // und durch die leere Öffnung schien der Himmel als fast weisse Fläche.
      b.group.visible = !inRoom || Math.abs(b.z - activeZ) <= 7;
      // Auf schwachen Stufen nur nahe Exponate zeichnen; ferne Räume zeigen ihre Hülle
      // Exponat und Ausstattung ferner Räume ausblenden: Vom Gang aus sieht man durch die Türöffnung nur die nahen.
      // (Gemessen in der Halle auf Hoch: 480 von 649 sichtbaren Bauteilen gehörten zu fünf Räumen.)
      const near = !building.has(i) && (i === activeIndex || d < settings.exhibitRadius);
      if (b.exhibit) b.exhibit.root.visible = near;
      if (b.details) b.details.group.visible = near;
      if (b.exhibit && !building.has(i)) setRich(i, i === activeIndex);
      // Schleier in der Türöffnung: deckt ganz, bevor der Inhalt verschwindet, und ist im eigenen Raum aus
      const veil = i === activeIndex ? 0 : near ? veilOpacity(d, settings.exhibitRadius) : 1;
      b.veil.visible = veil > 0.01;
      b.veil.material.opacity = veil;
      for (const o of b.shell) o.visible = veil < 1;
      const isActive = i === activeIndex && director.mode === 'room';
      if (b.exhibit && (d < 30 || isActive)) b.exhibit.update(dt, t, isActive);
      if (b.details && (d < 34 || isActive)) b.details.update(dt);
      lightScore[i] = b.exhibit ? d : Infinity;
    });

    // Steht die Einrichtung eines Raums, bekommt er sein eigenes Rundumbild (ein Raum je Bild)
    const bare = hall.bays.findIndex((b, i) => b.exhibit?.root.visible && !reflected.has(i) && !building.has(i) && b.group.getObjectByName('interior'));
    if (bare >= 0) { reflected.add(bare); reflectRoom(renderer, scene, hall.bays[bare], mats); }

    // Lichter des festen Satzes ausschalten, deren Raum gerade nicht gezeichnet wird (sonst schienen sie durch Wände).
    // Der Raum setzt die Helligkeit in seinem nächsten update() selbst wieder.
    stageOwner.forEach((owner, light) => {
      for (let o: THREE.Object3D | null = owner; o; o = o.parent) if (!o.visible) { light.intensity = 0; break; }
    });

    // Lichtpool den nächsten gebauten Räumen zuteilen
    // Jeder Raum behält seinen Spot, solange er zu den nächsten gehört. Ein Spot wechselt den Raum nur,
    // wenn er dunkel ist: Der Rang blendet ihn vorher aus (kein sichtbares Umspringen beim Gehen).
    const ranked = lightScore.map((d, i) => [d, i]).sort((a, b) => a[0] - b[0]);
    const cutoff = ranked[POOL] && Number.isFinite(ranked[POOL][0]) ? ranked[POOL][0] : Infinity;
    const wanted = new Set(ranked.slice(0, POOL).filter(([d]) => Number.isFinite(d)).map(([, i]) => i));
    poolBay.forEach((b, k) => { if (b >= 0 && !wanted.has(b)) { poolBay[k] = -1; poolLevel[k] = 0; } });
    wanted.forEach((i) => { if (!poolBay.includes(i)) { const k = poolBay.indexOf(-1); if (k >= 0) { poolBay[k] = i; poolLevel[k] = 0; } } });
    pool.forEach((s, k) => {
      const i = poolBay[k];
      const bay = i >= 0 ? hall.bays[i] : null;
      if (!bay?.exhibit) { s.intensity = 0; return; }
      const d = lightScore[i];
      const L = bay.exhibit.light;
      s.position.copy(bay.worldLight.pos);
      s.target.position.copy(bay.worldLight.target);
      s.color.set(L.color);
      s.angle = L.angle;
      // Ausblenden mit der Entfernung und kurz bevor ein näherer Raum den Spot übernimmt
      const byRank = Number.isFinite(cutoff) ? THREE.MathUtils.smoothstep(cutoff - d, 0, 4) : 1;
      const target = THREE.MathUtils.smoothstep(34 - d, 0, 10) * byRank;
      poolLevel[k] += (target - poolLevel[k]) * (1 - Math.exp(-5 * dt));
      // Der Lichtschalter im Raum verstellt das Hauptlicht
      s.intensity = L.intensity * 0.52 * poolLevel[k] * (bay.details?.light ?? 1);
    });

    if (started) ui.setProgress(director.progress);
    const near = nearestBay();
    if (near !== lastNear) { ui.setPassing(started ? near : null); hall.setNear(started ? near : null); lastNear = near; }
    if (near !== null && director.mode === 'walk' && bayAt(camera.position, hall.bays) === near) plan.visit(near);

    finalPass.uniforms.uTime.value = t;
    uploadOneTexture();
    hall.beginFrame();
    // Zeichenaufrufe und Dreiecke des ganzen Bildes zählen (alle Durchläufe), nicht nur des letzten Render-Aufrufs
    renderer.info.reset();
    if (settings.postprocessing) composer.render(dt);
    else if (timing) { gpuTimer.begin('Szene'); renderer.render(scene, camera); gpuTimer.end(); }
    else renderer.render(scene, camera);
    if (timing) gpuTimer.poll();
    lastCalls = renderer.info.render.calls;
    lastTriangles = renderer.info.render.triangles;

    statAcc += raw;
    if (statAcc > 0.5) {
      statAcc = 0;
      // Bildrate je Raum mitschreiben (0 = Halle), damit sich langsame Stellen auf fremden Geräten finden lassen
      if (!director.isFlying) { const r = fpsByRoom[activeIndex + 1] ??= [0, 0]; r[0] += quality.stats.fps; r[1]++; }
      const buf = renderer.getDrawingBufferSize(bufSize);
      ui.setTech({
        gpu, tier: quality.tier, mode: quality.mode, stats: quality.stats, pixelRatio, loadedRooms: loadedRooms(), longestBuild, fpsByRoom,
        buffer: [buf.x, buf.y], samples: settings.postprocessing ? scenePass.samples : 0,
        resolution: resolutionReport(settings, window.innerWidth, window.innerHeight, buf.x, buf.y, quality.resScale)
      });
    }
  };

  // ---------- Aktiv / pausiert ----------
  let active = false;
  let wanted = true;
  // Räume, die in der Ladephase nicht mehr ins Zeitbudget passten, im Hintergrund bauen: einen nach dem anderen,
  // den nächsten zuerst, und nur im Stand. Solange man geht oder fliegt, ruht der Aufbau, damit das Übersetzen der
  // Shader das Bild nicht anhält; ein stehendes Bild verdeckt den Aussetzer.
  let lastProgress = -1, lastMove = 0;
  const prebuild = () => {
    if (hall.bays.every((b) => b.exhibit)) return;
    if (director.isFlying || Math.abs(director.progress - lastProgress) > 1e-4) { lastProgress = director.progress; lastMove = performance.now(); }
    const still = performance.now() - lastMove > 1500;
    if (active && still && building.size === 0 && textureQueue.length === 0 && !comparing) {
      let next = -1, best = Infinity;
      hall.bays.forEach((b, i) => { const d = b.worldFocus.distanceTo(camera.position); if (!b.exhibit && d < best) { best = d; next = i; } });
      if (next >= 0) ensureRoom(next);
    }
    window.setTimeout(prebuild, 600);
  };
  window.setTimeout(prebuild, 1200);
  const run = (on: boolean) => {
    if (on === active) return;
    active = on;
    if (on) {
      clock.getDelta();
      quality.reset();
      renderer.setAnimationLoop(frame);
      audio.pause(false);
    } else {
      renderer.setAnimationLoop(null);
      audio.pause(true);
      keys.clear();
    }
  };
  document.addEventListener('visibilitychange', () => run(wanted && !document.hidden));
  run(!document.hidden);

  // Nur im Dev-Server: Zugriff für Leistungsmessungen in der Konsole
  if (import.meta.env.DEV) {
    (window as unknown as { __nexus: unknown }).__nexus = { renderer, scene, camera, quality, director, hall, composer, gtao, bloom, temporal, get engine() { return engine; } };
  }

  const engine: Engine = {
    gpu,
    guide() { guideGo(0); },
    guideNext,
    guideStop: () => guideStop(true),
    enter(roomId) {
      guideStop(false);
      const wasStarted = started;
      start();
      const i = roomId ? PROJECTS.findIndex((p) => p.id === roomId) : -1;
      if (i >= 0) { if (i !== activeIndex) goTo(i, false); }
      else if (!wasStarted) director.enterTour();
    },
    goTo: (i) => goTo(i),
    back: () => leaveRoom(),
    route(id) {
      guideStop(false);
      if (!started) return;
      const i = id ? PROJECTS.findIndex((p) => p.id === id) : -1;
      if (i < 0) { if (activeIndex >= 0) leaveRoom(false); return; }
      if (i !== activeIndex) goTo(i, false);
    },
    setQuality(mode) { quality.setMode(mode); o.onQualityStored(mode); ui.setTier(quality.tier, quality.mode); },
    setReducedMotion(on) { director.reducedMotion = on; if (on) director.setParallax(0, 0); },
    sound: () => audio.toggle(),
    setActive(on) { wanted = on; run(on && !document.hidden); },
    async measureRoute(seconds, onProgress) {
      if (comparing || !started || director.mode !== 'tour') return null;
      comparing = true;
      quality.frozen = true;
      const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
      let hidden = document.hidden;
      const onHide = () => { if (document.hidden) hidden = true; };
      document.addEventListener('visibilitychange', onHide);
      // Gleichmässig von a nach b gehen; die Kamera folgt dem Ziel mit ihrer normalen Dämpfung
      const walk = async (from: number, to: number, ms: number, phase: 'warmup' | 'measure') => {
        const t0 = performance.now();
        for (;;) {
          const k = Math.min(1, (performance.now() - t0) / ms);
          director.setProgress(from + (to - from) * k);
          onProgress?.(phase, k);
          if (k >= 1) return;
          await wait(80);
        }
      };
      try {
        // Aufwärmen: einmal zügig durch die Halle, damit alle Räume gebaut und ihre Shader übersetzt sind
        await walk(director.progress, 1, 14000, 'warmup');
        await wait(1500);
        director.setProgress(0);
        await wait(4000);
        measuring = [];
        await walk(0, 1, seconds * 1000, 'measure');
        const ms = measuring;
        measuring = null;
        const buf = renderer.getDrawingBufferSize(new THREE.Vector2());
        return {
          available: !hidden && ms.length >= seconds * 5, seconds, frames: ms.length, ...routeStats(ms),
          tier: quality.tier, mode: quality.mode, resScale: quality.resScale, buffer: [buf.x, buf.y],
          samples: settings.postprocessing ? scenePass.samples : 0,
          css: [window.innerWidth, window.innerHeight], dpr: window.devicePixelRatio || 1, rooms: loadedRooms(), gpu
        };
      } finally {
        measuring = null;
        quality.frozen = false;
        quality.reset();
        comparing = false;
        document.removeEventListener('visibilitychange', onHide);
      }
    },
    showPoint(projectId, key) {
      const i = PROJECTS.findIndex((p) => p.id === projectId);
      if (i >= 0) ensureRoom(i).showPoint?.(key);
    },
    async diagnose(onStep) {
      if (comparing) return null;
      comparing = true;
      quality.frozen = true;
      const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
      let hidden = document.hidden;
      const onHide = () => { if (document.hidden) hidden = true; };
      document.addEventListener('visibilitychange', onHide);
      // Jeden Durchgang des Composers in eine Zeitmessung einfassen (nur während der Diagnose)
      const PASS_LABEL = ['Szene (mit Schatten, Spiegelung, Glas, Kantenglättung)', 'Umgebungsverdeckung (GTAO)', 'Bloom', 'Tonwert und Farbraum', 'Zeitliche Glättung', 'Korn und Vignette'];
      const wrapped = composer.passes.map((p, i) => {
        const original = p.render;
        p.render = function (this: typeof p, ...args: Parameters<typeof original>) {
          gpuTimer.begin(PASS_LABEL[i] ?? `Durchgang ${i + 1}`);
          try { original.apply(this, args); } finally { gpuTimer.end(); }
        };
        return () => { p.render = original; };
      });
      // Varianten: je ein Teil abgeschaltet. `use` meldet, ob der Teil auf dieser Stufe überhaupt läuft.
      const variants: { key: string; label: string; use: boolean; off: () => void; on: () => void }[] = [
        { key: 'all', label: 'Alles an', use: true, off: () => undefined, on: () => undefined },
        { key: 'ao', label: 'ohne Umgebungsverdeckung', use: settings.postprocessing && settings.ao, off: () => { gtao.enabled = false; }, on: () => { gtao.enabled = settings.ao; } },
        { key: 'bloom', label: 'ohne Bloom', use: settings.postprocessing && settings.bloom, off: () => { bloom.enabled = false; }, on: () => { bloom.enabled = settings.bloom; } },
        { key: 'msaa', label: 'ohne Kantenglättung (MSAA)', use: settings.postprocessing && scenePass.samples > 0, off: () => { diag.noMsaa = true; resize(); }, on: () => { diag.noMsaa = false; resize(); } },
        { key: 'temporal', label: 'ohne zeitliche Glättung', use: settings.postprocessing, off: () => { temporal.enabled = false; }, on: () => { temporal.enabled = true; temporal.reset(); } },
        { key: 'shadows', label: 'ohne Schatten', use: settings.shadows, off: () => { hall.sun.castShadow = false; }, on: () => { hall.sun.castShadow = true; shadowDirty = true; } },
        { key: 'mirror', label: 'ohne Bodenspiegelung', use: settings.reflections, off: () => hall.muteMirror(true), on: () => hall.muteMirror(false) },
        { key: 'transmission', label: 'Glas ohne Transmission', use: settings.transmission, off: () => { mats.applyTier({ ...settings, transmission: false }); }, on: () => { mats.applyTier(settings); } },
        { key: 'pixels', label: 'halbe Pixelzahl', use: true, off: () => { diag.scale = Math.SQRT1_2; resize(); }, on: () => { diag.scale = 1; resize(); } },
        // Kontrolle: dasselbe wie am Anfang. Weicht sie stark ab, hat sich das Gerät während der Diagnose verändert.
        { key: 'all2', label: 'Alles an (Kontrolle am Ende)', use: true, off: () => undefined, on: () => undefined }
      ].filter((v) => v.use);
      const rows: DiagnoseRow[] = [];
      const buf = renderer.getDrawingBufferSize(new THREE.Vector2()).clone();
      const head = {
        tier: quality.tier, buffer: [buf.x, buf.y] as [number, number], samples: settings.postprocessing ? scenePass.samples : 0,
        shadowMap: settings.shadows ? settings.shadowMapSize : 0, mirror: hall.mirrorSize(), calls: lastCalls, triangles: lastTriangles,
        css: [window.innerWidth, window.innerHeight] as [number, number], dpr: window.devicePixelRatio, gpu,
        where: activeIndex >= 0 ? `Raum ${PROJECTS[activeIndex].room}` : `Halle, ${Math.round(director.progress * 100)} % des Wegs`
      };
      try {
        for (const [i, v] of variants.entries()) {
          onStep?.(v.label, i, variants.length);
          v.off();
          try {
            // Aufwärmen: neue Shader-Varianten und Renderziele entstehen, die ersten Bilder zählen nicht
            await wait(1300);
            gpuTimer.reset();
            timing = true;
            measuring = [];
            await wait(2400);
            const ms = measuring;
            measuring = null;
            // Die letzten Abfragen brauchen noch einige Bilder, bis ihr Ergebnis vorliegt
            await wait(200);
            timing = false;
            const st = frameStats(ms);
            const passes = gpuTimer.available && gpuTimer.samples.size
              ? [...gpuTimer.samples].map(([label, list]) => ({ label, ms: mean(list) }))
              : null;
            rows.push({
              key: v.key, label: v.label, frames: ms.length, frameMedianMs: st.medianMs, frameP95Ms: st.p95Ms,
              gpuMs: passes ? passes.reduce((s, p) => s + p.ms, 0) : null, passes
            });
          } finally {
            v.on();
          }
        }
      } finally {
        timing = false;
        measuring = null;
        wrapped.forEach((undo) => undo());
        gpuTimer.reset();
        diag.scale = 1; diag.noMsaa = false;
        resize();
        quality.frozen = false;
        comparing = false;
        document.removeEventListener('visibilitychange', onHide);
      }
      return { ...head, available: !hidden && rows.every((r) => r.frames >= 20), gpuTimer: gpuTimer.available && rows.every((r) => r.passes !== null), rows };
    },
    async compare(tiers, onStep) {
      if (comparing) return [];
      comparing = true;
      const before = quality.mode;
      const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
      const rows: CompareRow[] = [];
      quality.frozen = true;
      try {
        for (const t of tiers) {
          onStep?.(t);
          quality.setMode(t);
          ui.setTier(quality.tier, quality.mode);
          // Aufwärmen: Renderziele neu angelegt, Shader-Varianten übersetzt
          await wait(1800);
          measuring = [];
          await wait(3200);
          const ms = measuring;
          measuring = null;
          const buf = renderer.getDrawingBufferSize(new THREE.Vector2());
          const st = frameStats(ms);
          rows.push({
            tier: t, available: ms.length >= 20 && !document.hidden, frames: ms.length, medianMs: st.medianMs, p95Ms: st.p95Ms,
            buffer: [buf.x, buf.y], samples: settings.postprocessing ? scenePass.samples : 0, calls: lastCalls, triangles: lastTriangles
          });
        }
      } finally {
        measuring = null;
        quality.frozen = false;
        quality.setMode(before);
        ui.setTier(quality.tier, quality.mode);
        comparing = false;
      }
      return rows;
    }
  };
  return engine;
}
