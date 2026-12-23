import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, contactShadow, light, mesh, box, glowPlane } from './kit';
import { button, note, readouts, row } from '../ui/controls';
import { place } from '../world/models';
import { parseStoredNumber, readString, write } from '../core/storage';

// Web-Nachbau von Orbit Defender (C#, MonoGame): gleiche Spielregeln, Masse, Farben und Texte wie im Original,
// neu geschrieben für den Browser. Alles besteht aus Rechtecken, auch die Schrift (5 × 7 Pixel).
interface Star { x: number; y: number; s: number; v: number }
interface Rock { x: number; y: number; size: number; vx: number; vy: number }
interface Shot { x: number; y: number }

const W = 1280, H = 720;
const SHIP_W = 56, SHIP_H = 34, SHIP_SPEED = 430, SHOT_SPEED = 650, COOLDOWN = 0.22;
// Eigener Schlüssel: Punkte aus dem früheren Minispiel zählten anders
const HS_KEY = 'nexus.orbit.highscore.v2';

const GLYPHS: Record<string, string> = {
  A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1E11111111111E', E: '1F10101E10101F', F: '1F10101E101010', G: '0E11101713110F',
  H: '1111111F111111', I: '0E04040404040E', J: '0702020202120C', K: '11121418141211', L: '1010101010101F', M: '111B1515111111', N: '11191513111111',
  O: '0E11111111110E', P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211', S: '0F10100E01011E', T: '1F040404040404', U: '1111111111110E',
  V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111', Y: '11110A04040404', Z: '1F01020408101F', 0: '0E11131519110E', 1: '040C040404040E',
  2: '0E11010204081F', 3: '1F02040201110E', 4: '02060A121F0202', 5: '1F101E0101110E', 6: '0608101E11110E', 7: '1F010204080808', 8: '0E11110E11110E',
  9: '0E11110F01020C', '.': '0000000000000C'
};

/** Pixelschrift; align 0 = links, 0.5 = zentriert */
function pixelText(g: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, color: string, align = 0): void {
  g.fillStyle = color;
  let cx = Math.round(x - (text.length * 6 - 1) * px * align);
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
  let mode: 'attract' | 'play' | 'over' = 'attract';
  let x = W / 2, y = 630, score = 0, lives = 3, cooldown = 0, spawn = 0, time = 0;
  let rocks: Rock[] = [];
  let shots: Shot[] = [];
  const held = { left: false, right: false, up: false, down: false, fire: false };
  const stars: Star[] = Array.from({ length: 90 }, (_, i) => ({ x: (i * 9301 + 49297) % W, y: (i * 23327 + 1234) % H, s: 1 + (i % 3), v: 20 + (i * 37) % 70 }));
  // Ein veränderter Eintrag («abc») ergab früher NaN: Der Rekord zeigte «NaN» und liess sich nie mehr überbieten
  let high = parseStoredNumber(readString(HS_KEY), 0, 0, 1e9);
  let out: (k: string, v: string) => void = () => {};
  let drawAcc = 0;
  const level = () => Math.floor(score / 350) + 1;

  const reset = () => { score = 0; lives = 3; rocks = []; shots = []; spawn = 0.4; time = 0; cooldown = 0; x = W / 2; y = 630; };
  const start = () => { reset(); mode = 'play'; env.toast('WASD oder Pfeile fliegen, Leertaste schiesst'); };

  const loseLife = () => {
    if (mode !== 'play') return;
    lives--;
    env.toast(lives > 0 ? `Noch ${lives} Leben` : 'Run beendet');
    if (lives > 0) return;
    mode = 'over';
    if (score > high) { high = score; write(HS_KEY, String(high)); }
  };

  const step = (dt: number) => {
    for (const s of stars) { s.y += s.v * dt; if (s.y > H) s.y -= H; }
    if (mode === 'over') return;
    time += dt;
    let dx = 0, dy = 0, shoot = false;
    if (mode === 'play') {
      dx = +held.right - +held.left; dy = +held.down - +held.up; shoot = held.fire;
    } else {
      // Vorführung: zielt auf den tiefsten Asteroiden
      const aim = rocks.reduce<Rock | null>((best, r) => (!best || r.y > best.y ? r : best), null);
      if (aim) { const d = aim.x + aim.size / 2 + aim.vx * 0.5 - x; dx = Math.abs(d) < 8 ? 0 : Math.sign(d); shoot = Math.abs(d) < 26; }
    }
    const n = Math.hypot(dx, dy) || 1;
    x = Math.min(W - SHIP_W / 2, Math.max(SHIP_W / 2, x + dx / n * SHIP_SPEED * dt));
    y = Math.min(H - SHIP_H / 2, Math.max(SHIP_H / 2, y + dy / n * SHIP_SPEED * dt));
    cooldown = Math.max(0, cooldown - dt);
    if (shoot && cooldown <= 0) { shots.push({ x: x - 3, y: y - SHIP_H / 2 - 18 }); cooldown = COOLDOWN; }
    for (const s of shots) s.y -= SHOT_SPEED * dt;
    const L = level();
    spawn -= dt;
    if (spawn <= 0) {
      spawn = Math.max(0.32, 1.1 - 0.08 * (L - 1));
      const size = 30 + Math.random() * 52;
      rocks.push({ x: Math.random() * (W - size), y: -size, size, vx: (Math.random() - 0.5) * 90, vy: 125 * (1 + 0.13 * (L - 1)) + 25 + Math.random() * 70 });
    }
    for (const r of rocks) { r.x += r.vx * dt; r.y += r.vy * dt; if (r.x < 0 || r.x > W - r.size) { r.vx = -r.vx; r.x = Math.min(W - r.size, Math.max(0, r.x)); } }
    const gone = new Set<Rock | Shot>();
    for (const r of rocks) {
      for (const s of shots) if (!gone.has(s) && !gone.has(r) && s.x < r.x + r.size && s.x + 6 > r.x && s.y < r.y + r.size && s.y + 18 > r.y) {
        gone.add(r); gone.add(s);
        score += Math.round(14 + 0.58 * r.size + 4 * (L - 1));
      }
      if (gone.has(r)) continue;
      const hit = x - SHIP_W / 2 < r.x + r.size && x + SHIP_W / 2 > r.x && y - SHIP_H / 2 < r.y + r.size && y + SHIP_H / 2 > r.y;
      // Ein Treffer und ein durchgelassener Asteroid kosten je ein Leben
      if (hit || r.y > H) { gone.add(r); loseLife(); }
    }
    rocks = rocks.filter((r) => !gone.has(r));
    shots = shots.filter((s) => !gone.has(s) && s.y > -18);
  };

  const draw = () => {
    const g = screen.ctx;
    g.setTransform(RES, 0, 0, RES, 0, 0);
    g.fillStyle = '#070b12'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#0b111d'; g.fillRect(0, 0, W, H / 5);
    g.fillStyle = '#0c1822'; g.fillRect(0, H - 90, W, 90);
    g.fillStyle = '#d5dbe2';
    for (const s of stars) g.fillRect(s.x, s.y, s.s, s.s);
    if (mode !== 'over') {
      g.fillStyle = '#5ceac7';
      for (const s of shots) g.fillRect(s.x, s.y, 6, 18);
      for (const r of rocks) {
        g.fillStyle = '#996f56'; g.fillRect(r.x, r.y, r.size, r.size);
        g.fillStyle = '#e2bc99'; g.fillRect(r.x + r.size * 0.28, r.y + r.size * 0.28, r.size * 0.44, r.size * 0.44);
      }
      const l = x - SHIP_W / 2, t = y - SHIP_H / 2;
      g.fillStyle = '#4aa2f2'; g.fillRect(l, t + 15, 17, 19); g.fillRect(l + SHIP_W - 17, t + 15, 17, 19);
      g.fillStyle = '#d9ecff'; g.fillRect(x - 8.5, t, 17, SHIP_H);
      g.fillStyle = '#7ad5ff'; g.fillRect(x - 4, t + 7, 8, 10);
    }
    if (mode === 'play') {
      pixelText(g, `SCORE ${score}  LIVES ${lives}  LEVEL ${level()}  TIME ${time.toFixed(1)}`, 24, 22, 3, '#ffffff');
      g.fillStyle = '#2e3d4f'; g.fillRect(24, 56, 170, 10);
      g.fillStyle = '#5ceac7'; g.fillRect(24, 56, 170 * (1 - cooldown / COOLDOWN), 10);
    } else if (mode === 'attract') {
      pixelText(g, 'ORBIT DEFENDER', W / 2, 118, 8, '#9ce2ff', 0.5);
      pixelText(g, 'ARCADE IM WELTRAUM', W / 2, 206, 3, '#ffffff', 0.5);
      pixelText(g, 'IM PANEL SPIELEN WAEHLEN', W / 2, 260, 3, '#93f0b4', 0.5);
      pixelText(g, 'WASD ODER PFEILE  SPACE SCHIESSEN', W / 2, 300, 3, '#c8d2dc', 0.5);
      if (high) pixelText(g, `HIGHSCORE ${high}`, W / 2, 350, 3, '#ffe0a0', 0.5);
    } else {
      pixelText(g, 'RUN BEENDET', W / 2, 200, 8, '#9ce2ff', 0.5);
      pixelText(g, `SCORE ${score}  LEVEL ${level()}`, W / 2, 300, 4, '#ffffff', 0.5);
      pixelText(g, 'IM PANEL SPIELEN WAEHLEN', W / 2, 370, 3, '#93f0b4', 0.5);
    }
    screen.tex.needsUpdate = true;
  };
  reset();
  // Die Vorführung beginnt mitten im Flug statt vor leerem Himmel
  for (let i = 0; i < 120; i++) step(1 / 30);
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

  return {
    project,
    root,
    accent: '#9ce2ff',
    focus: new THREE.Vector3(0, 2.6, -8.5),
    view: new THREE.Vector3(-1.2, 2.2, 1.6),
    light: light([0, 6.9, -4.6], [0, 0, -6], 0xeaf2ff, 70, 0.5),
    update(dt, _t, active) {
      if (!active && mode === 'play') return; // pausiert, solange man nicht im Raum ist
      step(Math.min(dt, 0.05));
      if (mode === 'over' && !active) mode = 'attract';
      drawAcc += dt;
      // Im Spiel 30 Bilder pro Sekunde, in der Vorführung und ausserhalb des Raums 15
      if (drawAcc > (mode === 'play' && active ? 1 / 30 : 1 / 15)) { drawAcc = 0; draw(); }
      if (lever) { lever.rotation.z = (+held.left - +held.right) * 0.22; lever.rotation.x = (+held.down - +held.up) * 0.22; }
      out('score', mode === 'attract' ? '–' : String(score));
      out('level', mode === 'attract' ? '–' : String(level()));
      out('high', String(high));
      out('lives', mode === 'play' ? String(lives) : '–');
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
        { key: 'high', label: 'Rekord (lokal)', value: String(high) }
      ]);
      note(host, 'Tastatur: WASD oder Pfeiltasten fliegen, Leertaste schiesst. Regeln, Masse und Farben folgen dem C#-Original; dieser Nachbau läuft im Browser und speichert den Rekord nur hier.');
    },
    onLeave() { release(); if (mode === 'play') mode = 'attract'; },
    key(e, down) {
      if (mode !== 'play') return false;
      const k = KEYS[e.key.toLowerCase()];
      if (!k) return false;
      held[k] = down;
      return true;
    }
  };
}
