import './styles.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PROJECTS } from './data/projects';
import { AdaptiveQuality, guessTier, isTouchDevice, settingsFor, type QualityMode, type Tier } from './core/quality';
import { Director } from './core/director';
import { Ambience } from './core/audio';
import { createMaterials } from './world/materials';
import { buildHall, type Bay } from './world/hall';
import { FinalShader } from './shaders/atmosphere';
import { UI } from './ui/ui';
import type { Exhibit, ExhibitEnv } from './exhibits/types';
import { createUMR } from './exhibits/umr';
import { createFerrum } from './exhibits/ferrum';
import { createAgentDock } from './exhibits/agentdock';
import { createOrbit } from './exhibits/orbit';
import { createServer } from './exhibits/server';
import { createCountdown } from './exhibits/countdown';
import { createClassroom } from './exhibits/classroom';
import { createML } from './exhibits/ml';
import { createCVP } from './exhibits/cvp';
import { createBefund } from './exhibits/befund';
import { createUmbra } from './exhibits/umbra';

const FACTORIES: Record<string, (p: typeof PROJECTS[number], env: ExhibitEnv) => Exhibit> = {
  umr: createUMR, ferrum: createFerrum, agentdock: createAgentDock, orbit: createOrbit, server: createServer,
  countdown: createCountdown, classroom: createClassroom, ml: createML, cvp: createCVP, befund: createBefund, umbra: createUmbra
};

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

async function loadFonts() {
  const fonts = ['italic 100px "Instrument Serif"', '400 100px "Instrument Serif"', '500 40px "JetBrains Mono"', '400 30px "Inter Tight"'];
  await Promise.race([Promise.all(fonts.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 3000))]);
}

async function boot() {
  const canvas = document.getElementById('gl') as HTMLCanvasElement;
  const uiHost = document.getElementById('ui')!;

  let renderer: THREE.WebGLRenderer;
  try {
    // Kantenglättung übernimmt der Composer (MSAA nur auf Stufe Hoch), Stufe Niedrig rendert direkt
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  } catch {
    const ui = new UI(uiHost, { enter() {}, goTo() {}, back() {}, quality() {}, sound: () => false }, 'keine');
    ui.renderFallback('WebGL konnte nicht gestartet werden');
    return;
  }
  const { tier: startTier, gpu } = guessTier(renderer.getContext());
  const quality = new AdaptiveQuality(startTier);
  let settings = settingsFor(startTier);

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(settings.pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0b0c);
  scene.fog = new THREE.FogExp2(0x0b0b0c, 0.011);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;

  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.05, 220);
  const director = new Director(camera, canvas);
  const audio = new Ambience();

  // UI-Handler werden unten verdrahtet
  let enterFn = () => {};
  let goToFn = (_i: number) => {};
  let backFn = () => {};
  const ui = new UI(uiHost, {
    enter: () => enterFn(),
    goTo: (i) => goToFn(i),
    back: () => backFn(),
    quality: (m: QualityMode) => { quality.setMode(m); ui.setTier(quality.tier, quality.mode); },
    sound: () => audio.toggle()
  }, gpu);
  ui.setTier(quality.tier, quality.mode);

  await loadFonts();
  ui.setLoading('Beton, Estrich und Metall werden berechnet');
  await nextFrame();
  const mats = createMaterials(isTouchDevice() ? 512 : 1024);
  mats.applyTier(settings);

  ui.setLoading('Räume werden gebaut');
  await nextFrame();
  const env: ExhibitEnv = { renderer, camera, mats, settings: () => settings, toast: (m) => ui.toast(m) };
  const exhibits = PROJECTS.map((p) => FACTORIES[p.id](p, env));
  const hall = buildHall(exhibits, mats, settings);
  scene.add(hall.group);

  // Lichtpool: wenige Spots, die den nächstgelegenen Räumen zugeteilt werden (konstante Shaderkosten)
  const POOL = 3;
  const pool = Array.from({ length: POOL }, () => {
    const s = new THREE.SpotLight(0xffffff, 0, 16, 0.6, 0.6, 1.4);
    scene.add(s, s.target);
    return s;
  });

  // Postprocessing
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 }));
  let usePost = true;
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.22, 0.5, 0.95);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const finalPass = new ShaderPass(FinalShader);
  composer.addPass(finalPass);

  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(settings.pixelRatio);
    renderer.setSize(w, h);
    composer.setPixelRatio(settings.pixelRatio);
    composer.setSize(w, h);
    bloom.resolution.set(w, h);
  };
  window.addEventListener('resize', resize);

  const applyTier = (t: Tier) => {
    settings = settingsFor(t);
    mats.applyTier(settings);
    hall.applyTier(settings);
    bloom.enabled = settings.bloom;
    usePost = t !== 'low';
    const samples = t === 'high' ? 4 : 0;
    composer.renderTarget1.samples = samples;
    composer.renderTarget2.samples = samples;
    composer.renderTarget1.dispose();
    composer.renderTarget2.dispose();
    finalPass.uniforms.uGrain.value = 0.045;
    exhibits.forEach((e) => e.setTier?.(settings));
    resize();
    ui.setTier(t, quality.mode);
  };
  quality.onChange = applyTier;
  applyTier(startTier);

  // Shader vorkompilieren, damit beim ersten Rundgang nichts ruckelt
  ui.setLoading('Shader werden kompiliert');
  await nextFrame();
  try { await renderer.compileAsync(scene, camera); } catch { renderer.compile(scene, camera); }
  ui.ready();

  // ---------- Navigation ----------
  let started = false;
  let activeIndex = -1;
  const enterRoom = (i: number) => {
    const bay = hall.bays[i];
    if (activeIndex >= 0 && activeIndex !== i) hall.bays[activeIndex].exhibit.onLeave?.();
    activeIndex = i;
    ui.closeRoom();
    ui.setAccent(bay.exhibit.accent);
    director.enterBay(bay, () => {
      ui.openRoom(i, (host) => bay.exhibit.buildControls(host));
      bay.exhibit.onEnter?.();
      audio.setRoom(true);
    });
  };
  const leaveRoom = () => {
    if (activeIndex < 0 || director.mode === 'flying') return;
    hall.bays[activeIndex].exhibit.onLeave?.();
    activeIndex = -1;
    ui.closeRoom();
    audio.setRoom(false);
    director.enterTour();
  };
  enterFn = () => {
    if (started) return;
    started = true;
    ui.showChrome();
    director.enterTour();
  };
  goToFn = (i) => { if (!started) { started = true; ui.showChrome(); } if (director.mode !== 'flying') enterRoom(i); };
  backFn = () => { if (activeIndex >= 0) leaveRoom(); };

  const nearestBay = (): number | null => {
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
  const setNdc = (e: PointerEvent) => { ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); };
  const pickBay = (): Bay | null => {
    const h = ray.intersectObjects(hits, false)[0];
    return h && h.distance < 40 ? hall.bays[h.object.userData.bayIndex as number] : null;
  };

  canvas.addEventListener('pointerdown', (e) => {
    setNdc(e);
    if (director.mode === 'room' && activeIndex >= 0) {
      pointerConsumed = hall.bays[activeIndex].exhibit.pointer?.(ray, 'down') ?? false;
      if (pointerConsumed) director.controls.enabled = false;
    } else if (director.mode === 'tour' && e.pointerType !== 'mouse') {
      touchY = e.clientY;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    director.setParallax((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    setNdc(e);
    if (director.mode === 'room' && activeIndex >= 0) {
      hall.bays[activeIndex].exhibit.pointer?.(ray, 'move');
    } else if (director.mode === 'tour') {
      if (touchY !== null) { director.scroll((touchY - e.clientY) * 0.0012); touchY = e.clientY; }
      ui.setHover(!!pickBay());
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    setNdc(e);
    if (director.mode === 'room' && activeIndex >= 0) {
      hall.bays[activeIndex].exhibit.pointer?.(ray, 'up');
      if (pointerConsumed) { director.controls.enabled = true; pointerConsumed = false; }
    }
  });
  canvas.addEventListener('click', (e) => {
    if (director.mode !== 'tour') return;
    setNdc(e as PointerEvent);
    const b = pickBay();
    if (b) enterRoom(hall.bays.indexOf(b));
  });
  canvas.addEventListener('pointercancel', () => { touchY = null; });
  window.addEventListener('pointerup', () => { touchY = null; });
  window.addEventListener('wheel', (e) => {
    if (!started && director.mode === 'intro') return;
    if (director.mode === 'tour') director.scroll(e.deltaY * 0.00035);
  }, { passive: true });

  const keys = new Set<string>();
  window.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select')) return;
    if (activeIndex >= 0 && director.mode === 'room' && hall.bays[activeIndex].exhibit.key?.(e, true)) { e.preventDefault(); return; }
    if (e.key === 'Escape') { if (activeIndex >= 0) leaveRoom(); return; }
    if (!started && e.key === 'Enter' && !t.closest('button')) { enterFn(); return; }
    if (director.mode === 'tour') {
      if (e.key === 'Enter' && !t.closest('button')) { const n = nearestBay(); if (n !== null) enterRoom(n); return; }
      keys.add(e.key.toLowerCase());
    } else if (director.mode === 'room') {
      if (e.key === 'ArrowRight' && !t.closest('button')) enterRoom((activeIndex + 1) % PROJECTS.length);
      if (e.key === 'ArrowLeft' && !t.closest('button')) enterRoom((activeIndex + PROJECTS.length - 1) % PROJECTS.length);
    }
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.key.toLowerCase());
    if (activeIndex >= 0) hall.bays[activeIndex].exhibit.key?.(e, false);
  });

  // ---------- Schleife ----------
  const clock = new THREE.Clock();
  const focus = new THREE.Vector3();
  let fpsAcc = 0;
  let viewShift = 0;
  let lastNear: number | null = -1;
  const lightScore = hall.bays.map(() => 0);

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    const t = clock.elapsedTime;
    quality.tick(dt);

    if (director.mode === 'tour') {
      const f = (keys.has('arrowup') || keys.has('w') ? 1 : 0) - (keys.has('arrowdown') || keys.has('s') ? 1 : 0);
      if (f) director.scroll(f * dt * 0.09);
    }
    director.update(dt, t);
    // Im Raum den Bildmittelpunkt nach links schieben, damit das Objekt nicht hinter dem Panel liegt
    const w = window.innerWidth, h = window.innerHeight;
    const shiftTarget = activeIndex >= 0 && w > 760 ? Math.min(220, w * 0.16) : 0;
    viewShift = THREE.MathUtils.lerp(viewShift, shiftTarget, 1 - Math.exp(-3 * dt));
    if (Math.abs(viewShift) > 0.5) camera.setViewOffset(w, h, viewShift, 0, w, h);
    else if (camera.view?.enabled) camera.clearViewOffset();
    director.focusPoint(focus);
    hall.update(dt, t, focus);

    // Räume aktualisieren und entfernte ausblenden
    hall.bays.forEach((b, i) => {
      const d = b.worldFocus.distanceTo(camera.position);
      b.group.visible = d < 52;
      const active = i === activeIndex && director.mode === 'room';
      if (d < 30 || active) b.exhibit.update(dt, t, active);
      lightScore[i] = d;
    });

    // Lichtpool den nächsten Räumen zuteilen
    const order = lightScore.map((d, i) => [d, i]).sort((a, b) => a[0] - b[0]).slice(0, POOL);
    order.forEach(([d, i], k) => {
      const s = pool[k];
      const bay = hall.bays[i];
      const L = bay.exhibit.light;
      s.position.copy(bay.worldLight.pos);
      s.target.position.copy(bay.worldLight.target);
      s.color.set(L.color);
      s.angle = L.angle;
      s.intensity = L.intensity * 0.4 * THREE.MathUtils.smoothstep(34 - d, 0, 10);
    });

    const near = nearestBay();
    if (near !== lastNear) { ui.setPassing(started ? near : null); lastNear = near; }

    finalPass.uniforms.uTime.value = t;
    if (usePost) composer.render(dt);
    else renderer.render(scene, camera);

    fpsAcc += dt;
    if (fpsAcc > 0.5) { fpsAcc = 0; ui.setFps(quality.fps); }
  });

  // Nur im Dev-Server: Zugriff für Leistungsmessungen in der Konsole
  if (import.meta.env.DEV) {
    (window as unknown as { __nexus: unknown }).__nexus = { renderer, scene, camera, quality, director, hall };
  }

  // Tab im Hintergrund: Uhr nicht weiterlaufen lassen
  document.addEventListener('visibilitychange', () => { if (!document.hidden) clock.getDelta(); });
}

void boot();
