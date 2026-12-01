import * as THREE from 'three';
import type { Project } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { canvasScreen, light, mesh } from './kit';
import { button, note, readouts, row } from '../ui/controls';
import { readString, write } from '../core/storage';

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
  const screen = canvasScreen(W, H);
  const sw = 6.4, sh = 3.6;
  const frame = mesh(new THREE.BoxGeometry(sw + 0.24, sh + 0.24, 0.16), mats.blackMetal);
  frame.position.set(0, 3.0, -10.38);
  root.add(frame);
  const scrMat = new THREE.MeshBasicMaterial({ map: screen.tex, color: new THREE.Color(1.35, 1.35, 1.35) });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), scrMat);
  scr.position.set(0, 3.0, -10.29);
  root.add(scr);
  // Podest mit Steuerpult
  const stage = mesh(new THREE.BoxGeometry(7.5, 0.12, 3.2), mats.blackMetal);
  stage.position.set(0, 0.06, -6.6);
  root.add(stage);
  const desk = mesh(new THREE.BoxGeometry(1.4, 0.95, 0.7), mats.concreteDark);
  desk.position.set(0, 0.6, -5.6);
  desk.rotation.x = 0;
  root.add(desk);
  const deskTop = mesh(new THREE.BoxGeometry(1.45, 0.05, 0.75), mats.metal);
  deskTop.position.set(0, 1.1, -5.6);
  root.add(deskTop);
  const stick = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 12), mats.blackMetal);
  stick.position.set(-0.3, 1.23, -5.6);
  const knob = mesh(new THREE.SphereGeometry(0.055, 24, 16), mats.brass);
  knob.position.set(-0.3, 1.35, -5.6);
  const fireBtn = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 24), new THREE.MeshStandardMaterial({ color: 0xff7fb6, emissive: 0x6a1840, roughness: 0.4 }));
  fireBtn.position.set(0.3, 1.14, -5.6);
  root.add(stick, knob, fireBtn);
  // Orbit-Skulptur: geneigter Messingring
  const sculpt = mesh(new THREE.TorusGeometry(1.5, 0.03, 12, 160), mats.brass);
  sculpt.position.set(-4.2, 1.6, -7.8);
  sculpt.rotation.set(0.3, 0.6, 0.2);
  root.add(sculpt);
  const sculptBase = mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), mats.concreteDark);
  sculptBase.position.set(-4.2, 0.05, -7.8);
  root.add(sculptBase);
  const rod = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8), mats.blackMetal);
  rod.position.set(-4.2, 0.15, -7.8);
  root.add(rod);

  // ---------- Spiel ----------
  let mode: 'attract' | 'play' | 'over' = 'attract';
  let shipA = 0, score = 0, lives = 3, cooldown = 0, spawn = 0, time = 0;
  let rocks: Rock[] = [];
  let shots: Shot[] = [];
  let left = false, right = false, fire = false;
  let high = Number(readString(HS_KEY) || 0);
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
    g.font = '500 26px "JetBrains Mono"';
    g.fillText(`PUNKTE ${String(score).padStart(5, '0')}`, 40, 56);
    g.fillText(`REKORD ${String(high).padStart(5, '0')}`, W - 290, 56);
    g.fillText('♥'.repeat(Math.max(0, lives)), 40, 96);
    g.textAlign = 'center';
    if (mode === 'attract') {
      g.font = 'italic 84px "Instrument Serif"';
      g.fillText('Orbit Defender', CX, H - 120);
      g.font = '500 22px "JetBrains Mono"';
      g.fillText('DEMO · IM PANEL «SPIELEN» DRÜCKEN', CX, H - 70);
    } else if (mode === 'over') {
      g.font = 'italic 96px "Instrument Serif"';
      g.fillText('Planet verloren', CX, CY - 220);
      g.font = '500 24px "JetBrains Mono"';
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
      if (drawAcc > 1 / 30) { drawAcc = 0; draw(); }
      knob.position.x = -0.3 + ((right ? 1 : 0) - (left ? 1 : 0)) * 0.03;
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
