import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, contactShadow, light, mesh, box, glowPlane, touchSpots } from './kit';
import { button, note, readouts, row } from '../ui/controls';
import { place } from '../world/models';
import { parseStoredNumber, readJSON, readString, write } from '../core/storage';
import { autopilot, COOLDOWN, createStar, H, moveStars, newRun, SHIP_H, SHIP_W, stepRun, W } from './orbit-rules';

// Web-Nachbau von Orbit Defender (C#, MonoGame). Die Regeln stehen in orbit-rules.ts, hier Bild, Schrift (5 × 7 Pixel) und
// Bedienung. Abweichung vom Original: Die Schrift ist grösser, weil der Bildschirm im Raum weiter weg steht als ein Monitor.
/** Rekord aus der ersten Fassung (eine Zahl); wird in die Bestenliste übernommen */
const HS_KEY = 'nexus.orbit.highscore.v2', LIST_KEY = 'nexus.orbit.highscores';
interface Best { score: number; level: number }
function loadBest(): Best[] {
  const v = readJSON<unknown>(LIST_KEY, null);
  if (Array.isArray(v)) return v.filter((e): e is Best => !!e && Number.isFinite(e.score) && Number.isFinite(e.level) && e.score > 0).map(({ score, level }) => ({ score: Math.floor(score), level: Math.floor(level) })).sort((a, b) => b.score - a.score).slice(0, 10);
  const old = parseStoredNumber(readString(HS_KEY), 0, 0, 1e9);
  return old ? [{ score: old, level: Math.floor(old / 350) + 1 }] : [];
}

const GLYPHS: Record<string, string> = {
  A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1E11111111111E', E: '1F10101E10101F', F: '1F10101E101010', G: '0E11101713110F',
  H: '1111111F111111', I: '1F04040404041F', J: '0702020202120C', K: '11121418141211', L: '1010101010101F', M: '111B1515111111', N: '11191513111111',
  O: '0E11111111110E', P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211', S: '0F10100E01011E', T: '1F040404040404', U: '1111111111110E',
  V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111', Y: '11110A04040404', Z: '1F01020408101F', 0: '0E11131519110E', 1: '040C040404040E',
  2: '0E11010204081F', 3: '1F02040201110E', 4: '02060A121F0202', 5: '1F101E0101110E', 6: '0608101E11110E', 7: '1F010204080808', 8: '0E11110E11110E',
  9: '0E11110F01020C', '.': '00000000000404'
};

/** Pixelschrift; align 0 = links, 0.5 = zentriert */
function pixelText(g: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, color: string, align = 0): void {
  g.fillStyle = color;
  let cx = Math.round((x - (text.length * 6 - 1) * px * align) / px) * px;
  for (const ch of text) {
    const hex = GLYPHS[ch];
    if (hex) for (let r = 0; r < 7; r++) {
      const bits = parseInt(hex.slice(r * 2, r * 2 + 2), 16);
      for (let c = 0; c < 5; c++) if (bits & (16 >> c)) g.fillRect(cx + c * px, y + r * px, px, px);
    }
    cx += 6 * px;
  }
}

export function createOrbit(project: Project, env: ExhibitEnv): Exhibit {
  const { mats } = env;
  const root = new THREE.Group();

  // Bildschirmwand: Rahmen aus schwarzem Metall, Spielfläche als Textur
  // Spielfläche in 75 % Auflösung: das Hochladen der Textur kostet sonst auf schwachen GPUs viel
  const RES = 0.75;
  const screen = canvasScreen(W * RES, H * RES);
  const sw = 6.4, sh = 3.6;
  const frame = mesh(box(sw + 0.24, sh + 0.24, 0.16), mats.blackMetal);
  frame.position.set(0, 3.0, -10.38);
  root.add(frame);
  const scrMat = new THREE.MeshBasicMaterial({ map: screen.tex });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), scrMat);
  scr.position.set(0, 3.0, -10.29);
  root.add(scr);
  // Podest mit Steuerpult
  const stage = mesh(box(7.5, 0.12, 3.2), new THREE.MeshStandardMaterial({ color: 0x2b2f52, roughness: 0.62, metalness: 0.1 }));
  stage.position.set(0, 0.06, -6.6);
  root.add(stage);
  const trim = new THREE.MeshStandardMaterial({ color: 0x4aa2f2, emissive: 0x2a78c8, emissiveIntensity: 0.6, roughness: 0.4 });
  /** Steuerknüppel; er kippt mit der Eingabe */
  let lever = place(root, 'spielhalle/stick', mats, {}, -0.3, 1.2, -5.6);
  if (!place(root, 'spielhalle/pult', mats, { accent: trim }, 0, 0.12, -5.6)) {
  const desk = mesh(box(1.4, 0.95, 0.7), mats.concreteDark);
  desk.position.set(0, 0.6, -5.6);
  desk.rotation.x = 0;
  root.add(desk);
  const deskTop = mesh(box(1.45, 0.05, 0.75), mats.metal);
  deskTop.position.set(0, 1.1, -5.6);
  root.add(deskTop);
  const stick = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 12), mats.blackMetal);
  stick.position.y = 0.11;
  const knob = mesh(new THREE.SphereGeometry(0.055, 24, 16), mats.brass);
  knob.position.y = 0.23;
  const fireBtn = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 24), new THREE.MeshStandardMaterial({ color: 0x5ceac7, emissive: 0x145a4a, roughness: 0.4 }));
  fireBtn.position.set(0.3, 1.14, -5.6);
  lever = new THREE.Group();
  lever.position.set(-0.3, 1.12, -5.6);
  lever.add(stick, knob);
  root.add(lever, fireBtn);
  }
  // Leuchtfläche der Bildschirmwand: weiches, kühles Licht auf Boden und Pult
  // (als additiver Schein am Boden statt als Flächenlicht: siehe ExhibitEnv.stage)
  const glow = glowPlane(sw, 4.2, 0x6aa6e8, 0.14);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.02, -7.9);
  root.add(glow);

  // Zwei Spielautomaten an den Seiten; ihre Bildschirme zeigen dasselbe laufende Spiel
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.45, metalness: 0.3 });
  const marquee = canvasScreen(512, 128);
  {
    const g = marquee.ctx;
    g.fillStyle = '#070b12'; g.fillRect(0, 0, 512, 128);
    pixelText(g, 'ORBIT DEFENDER', 256, 42, 5, '#9ce2ff', 0.5);
    g.fillStyle = '#4aa2f2'; g.fillRect(40, 104, 432, 4);
    marquee.tex.needsUpdate = true;
  }
  const marqueeMat = new THREE.MeshBasicMaterial({ map: marquee.tex, toneMapped: false });
  const cabScreenMat = new THREE.MeshBasicMaterial({ map: screen.tex, color: new THREE.Color(0.95, 0.95, 0.95), toneMapped: false });
  for (const s of [-1, 1]) {
    const cab = new THREE.Group();
    cab.position.set(s * 3.5, 0, -8.4);
    cab.rotation.y = -s * 0.35;
    if (place(cab, 'spielhalle/automat', mats, { accent: trim }, 0, 0, 0)) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.2), marqueeMat); sign.position.set(0, 2.15, 0.313);
      const tube = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.4), cabScreenMat); tube.position.set(0, 1.64, 0.118); tube.rotation.x = -0.228;
      cab.add(sign, tube, contactShadow(1.5, 1.4, 0.55));
      root.add(cab);
      continue;
    }
    const bodyM = mesh(box(0.86, 1.05, 0.8), cabMat); bodyM.position.y = 0.525;
    const upper = mesh(box(0.86, 0.95, 0.42), cabMat); upper.position.set(0, 1.5, -0.19);
    const panel = mesh(box(0.86, 0.06, 0.42), cabMat); panel.position.set(0, 1.1, 0.12); panel.rotation.x = -0.32;
    const hood = mesh(box(0.86, 0.32, 0.5), cabMat); hood.position.set(0, 2.14, -0.12);
    const marq = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), marqueeMat); marq.position.set(0, 2.14, 0.131);
    const scrn = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.4), cabScreenMat); scrn.position.set(0, 1.56, 0.03); scrn.rotation.x = -0.18;
    const kick = new THREE.Mesh(new THREE.BoxGeometry(0.87, 0.02, 0.81), trim); kick.position.y = 0.02;
    const side1 = new THREE.Mesh(new THREE.BoxGeometry(0.005, 1.9, 0.02), trim); side1.position.set(0.432, 1.1, 0.25);
    const side2 = side1.clone(); side2.position.x = -0.432;
    const stk = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 8), mats.blackMetal); stk.position.set(-0.18, 1.17, 0.14);
    const ball = mesh(new THREE.SphereGeometry(0.035, 16, 12), trim); ball.position.set(-0.18, 1.23, 0.14);
    const b1 = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 16), mats.brass); b1.position.set(0.1, 1.13, 0.13); b1.rotation.x = -0.32;
    const b2 = b1.clone(); b2.position.x = 0.22;
    cab.add(bodyM, upper, panel, hood, marq, scrn, kick, side1, side2, stk, ball, b1, b2, contactShadow(1.5, 1.4, 0.55));
    root.add(cab);
  }

  // Orbit-Skulptur: Planet mit Messingringen; ohne das Modell ein geneigter Messingring
  if (!place(root, 'spielhalle/himmel', mats, {}, -4.45, 1.52, -5.6, 0.4, 0.95)) {
  const sculpt = mesh(new THREE.TorusGeometry(1.5, 0.03, 12, 160), mats.brass);
  sculpt.position.set(-4.6, 1.6, -5.6);
  sculpt.rotation.set(0.3, 0.6, 0.2);
  root.add(sculpt);
  const sculptBase = mesh(box(0.5, 0.1, 0.5), mats.concreteDark);
  sculptBase.position.set(-4.6, 0.05, -5.6);
  root.add(sculptBase);
  const rod = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8), mats.blackMetal);
  rod.position.set(-4.6, 0.15, -5.6);
  root.add(rod);
  }

  // ---------- Spiel ----------
  // 'attract' führt das Spiel vor und zeigt dazwischen das Menü des Originals
  let mode: 'attract' | 'play' | 'pause' | 'over' = 'attract', run = newRun(), rank = -1, show = 0;
  const DEMO = 26, MENU = 9;
  const held = { left: false, right: false, up: false, down: false, fire: false };
  const stars = Array.from({ length: 90 }, () => createStar(true));
  let best = loadBest();
  let out: (k: string, v: string) => void = () => {};
  let drawAcc = 0;
  const start = () => { run = newRun(); mode = 'play'; env.toast('WASD oder Pfeile fliegen, Leertaste schiesst, P macht Pause'); };

  const step = (dt: number) => {
    moveStars(stars, dt);
    if (mode === 'over' || mode === 'pause') return;
    if (mode === 'attract') {
      show = (show + dt) % (DEMO + MENU);
      if (show > DEMO) return;
      stepRun(run, autopilot(run), dt);
      if (run.lives <= 0) run = newRun();
      return;
    }
    const lost = stepRun(run, { dx: +held.right - +held.left, dy: +held.down - +held.up, fire: held.fire }, dt);
    if (!lost) return;
    env.toast(run.lives > 0 ? `Noch ${run.lives} Leben` : 'Run beendet');
    if (run.lives > 0) return;
    mode = 'over';
    const entry = { score: run.score, level: run.level };
    if (run.score > 0) best = [...best, entry].sort((a, b) => b.score - a.score).slice(0, 10);
    rank = best.indexOf(entry);
    if (rank >= 0) write(LIST_KEY, best);
  };

  const draw = () => {
    const g = screen.ctx, rect = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(Math.trunc(x), Math.trunc(y), Math.trunc(w), Math.trunc(h)); };
    const center = (t: string, y: number, px: number, c: string) => pixelText(g, t, W / 2, y, px, c, 0.5);
    const list = (y: number, n: number) => { if (!best.length) center('NOCH KEINE EINTRAEGE', y, 4, '#c8d3e0'); best.slice(0, n).forEach((e, i) => center(`${i + 1}. ${e.score} P  L${e.level}`, y + i * 36, 4, mode === 'over' && i === rank ? '#aaffdc' : '#c8d3e0')); };
    const menu = mode === 'attract' && show > DEMO;
    g.setTransform(RES, 0, 0, RES, 0, 0);
    rect(0, 0, W, H, '#070b12');
    rect(0, 0, W, H * 0.2, '#0b111d');
    rect(0, H - 90, W, 90, '#0c1822');
    for (const s of stars) { const v = Math.round(s.light * 255); rect(s.x, s.y, s.size, s.size, `rgb(${v} ${v} ${v})`); }
    if (menu) {
      center('ORBIT DEFENDER', 56, 8, '#9ce2ff');
      center('ARCADE IM WELTRAUM', 136, 4, '#ffffff');
      center('KLICK AUFS PULT STARTET', 188, 4, '#aaffdc');
      center('WASD ODER PFEILE  SPACE SCHIESSEN  P PAUSE', 236, 4, '#c8d3e0');
      center('TOP 10 HIGHSCORES', 300, 4, '#ffdfa5');
      list(348, 10);
      screen.tex.needsUpdate = true;
      return;
    }
    const { x, y } = run;
    rect(x - SHIP_W * 0.5, y - SHIP_H * 0.2, SHIP_W * 0.32, SHIP_H * 0.58, '#4aa2f2'); rect(x + SHIP_W * 0.18, y - SHIP_H * 0.2, SHIP_W * 0.32, SHIP_H * 0.58, '#4aa2f2');
    rect(x - SHIP_W * 0.16, y - SHIP_H * 0.5, SHIP_W * 0.32, SHIP_H, '#d9ecff');
    rect(x - SHIP_W * 0.1, y - SHIP_H * 0.37, SHIP_W * 0.2, SHIP_H * 0.28, '#7ad5ff');
    for (const s of run.shots) rect(s.x - 3, s.y, 6, 18, '#5ceac7');
    for (const r of run.rocks) {
      const n = Math.trunc(r.size);
      rect(r.x - n * 0.5, r.y - n * 0.5, n, n, '#996f56'); rect(r.x - n * 0.22, r.y - n * 0.22, n * 0.44, n * 0.44, '#e2bc99');
    }
    pixelText(g, `SCORE ${run.score}  LIVES ${run.lives}  LEVEL ${run.level}  TIME ${run.time.toFixed(1)}`, 24, 20, 4, '#ffffff');
    rect(24, 60, 232, 12, '#2e3d4f'); rect(24, 60, 232 * (1 - run.cooldown / COOLDOWN), 12, '#5ceac7');
    if (mode === 'attract') center('VORFUEHRUNG  KLICK AUFS PULT STARTET', H - 48, 4, '#aaffdc');
    if (mode === 'pause' || mode === 'over') { g.fillStyle = `rgb(4 5 8 / ${mode === 'pause' ? 0.55 : 0.6})`; g.fillRect(0, 0, W, H); }
    if (mode === 'pause') { center('PAUSE', 316, 8, '#ffffff'); center('P FORTSETZEN', 404, 4, '#aaffdc'); }
    if (mode === 'over') {
      center('RUN BEENDET', 180, 8, '#ffbfbf');
      center(`SCORE ${run.score}  LEVEL ${run.level}`, 268, 4, '#ffffff');
      center(rank >= 0 ? 'HIGHSCORE GESPEICHERT' : run.score ? 'NICHT IN DEN TOP 10' : 'NOCH KEINE PUNKTE', 312, 4, '#a4d6ff');
      center('KLICK AUFS PULT STARTET', 356, 4, '#aaffdc');
      list(424, 6);
    }
    screen.tex.needsUpdate = true;
  };
  // Die Vorführung beginnt mitten im Flug statt vor leerem Himmel
  for (let i = 0; i < 240; i++) step(1 / 30);
  show = 0;
  draw();

  const KEYS: Record<string, keyof typeof held> = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', ' ': 'fire' };
  const release = () => { for (const k of Object.keys(held) as (keyof typeof held)[]) held[k] = false; };
  const hold = (b: HTMLButtonElement, set: (v: boolean) => void) => {
    const on = (e: Event) => { e.preventDefault(); set(true); };
    const off = () => set(false);
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointerleave', off);
    b.addEventListener('pointercancel', off);
  };

  // Das Pult startet das Spiel; in einer laufenden Runde bleibt es ohne Wirkung
  const spots = touchSpots(root, [{ at: [0, 0.85, -5.6], size: [1.7, 1.6, 1], act: () => { if (mode === 'attract' || mode === 'over') start(); } }]);

  return {
    project,
    root,
    accent: '#9ce2ff',
    tap: 'Klick aufs Pult startet das Spiel',
    hover: spots.hover,
    pointer: spots.pointer,
    focus: new THREE.Vector3(0, 2.6, -8.5),
    view: new THREE.Vector3(-1.2, 2.2, 1.6),
    light: light([0, 6.9, -4.6], [0, 0, -6], 0xeaf2ff, 70, 0.5),
    update(dt, _t, active) {
      if (!active && mode === 'play') return; // steht still, solange man nicht im Raum ist
      step(Math.min(dt, 0.05));
      if (mode === 'over' && !active) mode = 'attract';
      drawAcc += dt;
      // Im Spiel 30 Bilder pro Sekunde, in der Vorführung und ausserhalb des Raums 15
      if (drawAcc > (mode === 'play' && active ? 1 / 30 : 1 / 15)) { drawAcc = 0; draw(); }
      if (lever) { lever.rotation.z = (+held.left - +held.right) * 0.22; lever.rotation.x = (+held.down - +held.up) * 0.22; }
      const own = mode !== 'attract';
      out('score', own ? String(run.score) : '–');
      out('level', own ? String(run.level) : '–');
      out('high', String(best[0]?.score ?? 0));
      out('lives', own ? String(run.lives) : '–');
    },
    buildControls(host) {
      button(host, 'Spielen', start, 'primary');
      const r = row(host);
      r.classList.add('pad');
      for (const [label, key] of [['Links', 'left'], ['Hoch', 'up'], ['Runter', 'down'], ['Rechts', 'right'], ['Feuer', 'fire']] as const) hold(button(r, label, () => {}), (v) => (held[key] = v));
      out = readouts(host, [
        { key: 'score', label: 'Punkte', value: '–' },
        { key: 'lives', label: 'Leben', value: '–' },
        { key: 'level', label: 'Level', value: '1' },
        { key: 'high', label: 'Rekord (lokal)', value: String(best[0]?.score ?? 0) }
      ]);
      note(host, 'Tastatur: WASD oder Pfeiltasten fliegen, Leertaste schiesst, P macht Pause. Regeln, Masse und Farben sind aus dem C#-Original übertragen; nur die Schrift ist grösser. Die Bestenliste liegt nur in diesem Browser.');
    },
    onLeave() { release(); if (mode === 'play' || mode === 'pause') { mode = 'attract'; run = newRun(); show = 0; } },
    key(e, down) {
      if ((mode === 'play' || mode === 'pause') && e.key.toLowerCase() === 'p') {
        if (down && !e.repeat) { release(); mode = mode === 'play' ? 'pause' : 'play'; }
        return true;
      }
      if (mode !== 'play') return false;
      const k = KEYS[e.key.toLowerCase()];
      if (!k) return false;
      held[k] = down;
      return true;
    }
  };
}
