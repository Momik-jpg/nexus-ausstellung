import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, contactShadow, light, mesh, box, glowPlane } from './kit';
import { button, note, readouts, row } from '../ui/controls';
import { place } from '../world/models';
import { parseStoredNumber, readString, write } from '../core/storage';

interface Rock { a: number; r: number; v: number; size: number; spin: number; rot: number; }
interface Shot { a: number; r: number; }

const W = 1280, H = 720;
const CX = W / 2, CY = H / 2;
const ORBIT = 150, PLANET = 64;
const HS_KEY = 'nexus.orbit.highscore';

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
  const scrMat = new THREE.MeshBasicMaterial({ map: screen.tex, color: new THREE.Color(1.35, 1.35, 1.35) });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), scrMat);
  scr.position.set(0, 3.0, -10.29);
  root.add(scr);
  // Podest mit Steuerpult
  const stage = mesh(box(7.5, 0.12, 3.2), mats.blackMetal);
  stage.position.set(0, 0.06, -6.6);
  root.add(stage);
  const pink = new THREE.MeshStandardMaterial({ color: 0xff7fb6, emissive: 0xff4f9a, emissiveIntensity: 0.9, roughness: 0.4 });
  /** Steuerknüppel; er kippt mit der Eingabe */
  let lever = place(root, 'spielhalle/stick', mats, {}, -0.3, 1.2, -5.6);
  if (!place(root, 'spielhalle/pult', mats, { accent: pink }, 0, 0.12, -5.6)) {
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
  const fireBtn = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 24), new THREE.MeshStandardMaterial({ color: 0xff7fb6, emissive: 0x6a1840, roughness: 0.4 }));
  fireBtn.position.set(0.3, 1.14, -5.6);
  lever = new THREE.Group();
  lever.position.set(-0.3, 1.12, -5.6);
  lever.add(stick, knob);
  root.add(lever, fireBtn);
  }
  // Leuchtfläche der Bildschirmwand: weiches, kühles Licht auf Boden und Pult
  // (als additiver Schein am Boden statt als Flächenlicht: siehe ExhibitEnv.stage)
  const glow = glowPlane(sw, 4.2, 0xb8c8ff, 0.26);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.02, -7.9);
  root.add(glow);

  // Zwei Spielautomaten an den Seiten; ihre Bildschirme zeigen dasselbe laufende Spiel
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.45, metalness: 0.3 });
  const trim = pink;
  const marquee = canvasScreen(512, 128);
  {
    const g = marquee.ctx;
    g.fillStyle = '#0d0d10'; g.fillRect(0, 0, 512, 128);
    g.fillStyle = '#ffd27a'; g.font = '600 54px "IBM Plex Sans"'; g.textAlign = 'center';
    g.fillText('ORBIT DEFENDER', 256, 82);
    g.fillStyle = '#ff7fb6'; g.fillRect(40, 104, 432, 4);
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
  let shipA = 0, score = 0, lives = 3, cooldown = 0, spawn = 0, time = 0;
  let rocks: Rock[] = [];
  let shots: Shot[] = [];
  let left = false, right = false, fire = false;
  // Ein veränderter Eintrag («abc») ergab früher NaN: Der Rekord zeigte «NaN» und liess sich nie mehr überbieten
  let high = parseStoredNumber(readString(HS_KEY), 0, 0, 1e9);
  let out: (k: string, v: string) => void = () => {};
  let drawAcc = 0;

  const reset = () => { score = 0; lives = 3; rocks = []; shots = []; spawn = 0; time = 0; shipA = -Math.PI / 2; };

  const start = () => { reset(); mode = 'play'; env.toast('Steuerung: ← → oder A / D, Leertaste feuert'); };

  const step = (dt: number) => {
    time += dt;
    // Eingabe oder Demo-Pilot
    let turn = 0, shoot = false;
    if (mode === 'play') {
      turn = (right ? 1 : 0) - (left ? 1 : 0);
      shoot = fire;
    } else {
      const target = rocks.reduce<Rock | null>((best, r) => (!best || r.r < best.r ? r : best), null);
      if (target) {
        let d = target.a - shipA;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        turn = Math.sign(d) * Math.min(1, Math.abs(d) * 4);
        shoot = Math.abs(d) < 0.12;
      } else turn = 0.3;
    }
    shipA += turn * dt * 3.2;
    cooldown -= dt;
    if (shoot && cooldown <= 0) { shots.push({ a: shipA, r: ORBIT + 14 }); cooldown = 0.22; }
    for (const s of shots) s.r += dt * 620;
    shots = shots.filter((s) => s.r < 760);
    spawn -= dt;
    const rate = Math.max(0.45, 1.6 - time * 0.02);
    if (spawn <= 0) {
      spawn = rate;
      rocks.push({ a: Math.random() * Math.PI * 2, r: 720, v: 40 + Math.random() * 40 + time * 1.2, size: 14 + Math.random() * 22, spin: (Math.random() - 0.5) * 3, rot: 0 });
    }
    for (const r of rocks) { r.r -= r.v * dt; r.rot += r.spin * dt; }
    // Treffer
    for (const r of rocks) {
      const rx = Math.cos(r.a) * r.r, ry = Math.sin(r.a) * r.r;
      for (const s of shots) {
        const sx = Math.cos(s.a) * s.r, sy = Math.sin(s.a) * s.r;
        if (Math.hypot(rx - sx, ry - sy) < r.size + 4) { r.r = -999; s.r = 9999; if (mode === 'play') score += 10; }
      }
    }
    const hitPlanet = rocks.filter((r) => r.r > -900 && r.r < PLANET + r.size * 0.5);
    if (hitPlanet.length && mode === 'play') {
      lives -= hitPlanet.length;
      env.toast(lives > 0 ? `Einschlag! Noch ${lives} Leben` : 'Planet verloren');
      if (lives <= 0) {
        mode = 'over';
        if (score > high) { high = score; write(HS_KEY, String(high)); }
      }
    }
    rocks = rocks.filter((r) => r.r > PLANET + r.size * 0.5);
  };

  const draw = () => {
    const g = screen.ctx;
    g.setTransform(RES, 0, 0, RES, 0, 0);
    g.fillStyle = '#07060a';
    g.fillRect(0, 0, W, H);
    // Sterne (deterministisch)
    g.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 90; i++) {
      const x = (i * 9301 + 49297) % W, y = (i * 233280 + 1234) % H;
      g.fillRect(x, y, 1.5, 1.5);
    }
    g.save();
    g.translate(CX, CY);
    g.lineWidth = 2;
    g.shadowColor = '#ff7fb6';
    g.shadowBlur = 12;
    // Planet
    g.strokeStyle = '#ffd6e8';
    g.beginPath(); g.arc(0, 0, PLANET, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,214,232,0.25)';
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(0, 0, PLANET, Math.abs(i) * 18 + 4, 0, 0, Math.PI * 2); g.stroke(); }
    // Umlaufbahn
    g.setLineDash([4, 10]);
    g.strokeStyle = 'rgba(255,127,182,0.35)';
    g.beginPath(); g.arc(0, 0, ORBIT, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    // Schiff
    g.save();
    g.rotate(shipA);
    g.translate(ORBIT, 0);
    g.strokeStyle = '#ff7fb6';
    g.beginPath(); g.moveTo(16, 0); g.lineTo(-10, -10); g.lineTo(-5, 0); g.lineTo(-10, 10); g.closePath(); g.stroke();
    g.restore();
    // Schüsse
    g.strokeStyle = '#fff1c4';
    for (const s of shots) {
      g.beginPath();
      g.moveTo(Math.cos(s.a) * s.r, Math.sin(s.a) * s.r);
      g.lineTo(Math.cos(s.a) * (s.r - 14), Math.sin(s.a) * (s.r - 14));
      g.stroke();
    }
    // Asteroiden
    g.strokeStyle = '#e8e3f0';
    g.shadowColor = '#9fb4ff';
    for (const r of rocks) {
      g.save();
      g.translate(Math.cos(r.a) * r.r, Math.sin(r.a) * r.r);
      g.rotate(r.rot);
      g.beginPath();
      for (let k = 0; k < 7; k++) {
        const ang = (k / 7) * Math.PI * 2;
        const rad = r.size * (0.75 + ((k * 37) % 10) / 30);
        if (k === 0) g.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad); else g.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      g.closePath(); g.stroke();
      g.restore();
    }
    g.restore();
    g.shadowBlur = 0;
    // HUD
    g.fillStyle = '#ffd6e8';
    g.font = '500 26px "IBM Plex Mono"';
    g.fillText(`PUNKTE ${String(score).padStart(5, '0')}`, 40, 56);
    g.fillText(`REKORD ${String(high).padStart(5, '0')}`, W - 290, 56);
    g.fillText('♥'.repeat(Math.max(0, lives)), 40, 96);
    g.textAlign = 'center';
    if (mode === 'attract') {
      g.font = '600 84px "IBM Plex Sans"';
      g.fillText('Orbit Defender', CX, H - 120);
      g.font = '500 22px "IBM Plex Mono"';
      g.fillText('DEMO · IM PANEL «SPIELEN» DRÜCKEN', CX, H - 70);
    } else if (mode === 'over') {
      g.font = '600 96px "IBM Plex Sans"';
      g.fillText('Planet verloren', CX, CY - 220);
      g.font = '500 24px "IBM Plex Mono"';
      g.fillText(`${score} PUNKTE · «SPIELEN» FÜR NEUSTART`, CX, CY + 250);
    }
    g.textAlign = 'left';
    screen.tex.needsUpdate = true;
  };
  reset();
  draw();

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
    accent: '#ff9cc6',
    focus: new THREE.Vector3(0, 2.6, -8.5),
    view: new THREE.Vector3(-1.2, 2.2, 1.6),
    light: light([0, 6.9, -4.6], [0, 0, -6], 0xffe8f2, 90, 0.5),
    update(dt, _t, active) {
      if (!active && mode === 'play') return; // pausiert, solange man nicht im Raum ist
      step(Math.min(dt, 0.05));
      if (mode === 'over' && !active) mode = 'attract';
      drawAcc += dt;
      // Im Spiel 30 Bilder pro Sekunde, in der Vorführung und ausserhalb des Raums 15
      if (drawAcc > (mode === 'play' && active ? 1 / 30 : 1 / 15)) { drawAcc = 0; draw(); }
      if (lever) lever.rotation.z = ((left ? 1 : 0) - (right ? 1 : 0)) * 0.22;
      out('score', String(score));
      out('high', String(high));
      out('lives', mode === 'play' ? String(lives) : '–');
    },
    buildControls(host) {
      button(host, 'Spielen', start, 'primary');
      const r = row(host);
      r.classList.add('pad');
      const l = button(r, '◀ Links', () => {});
      const f = button(r, 'Feuer', () => {});
      const rr = button(r, 'Rechts ▶', () => {});
      hold(l, (v) => (left = v));
      hold(rr, (v) => (right = v));
      hold(f, (v) => (fire = v));
      out = readouts(host, [
        { key: 'score', label: 'Punkte', value: '0' },
        { key: 'lives', label: 'Leben', value: '–' },
        { key: 'high', label: 'Rekord (lokal)', value: String(high) }
      ]);
      note(host, 'Tastatur: ← → oder A / D drehen, Leertaste feuert. Das Minispiel ist eine Hommage für NEXUS, nicht das C#-Original.');
    },
    onLeave() { left = right = fire = false; if (mode === 'play') mode = 'attract'; },
    key(e, down) {
      if (mode !== 'play') return false;
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') { left = down; return true; }
      if (k === 'arrowright' || k === 'd') { right = down; return true; }
      if (k === ' ') { fire = down; return true; }
      return false;
    }
  };
}
