// Fahrzeuge aus der eigenen Mod «CVP Integration» des Modpacks Create Vanilla Plus (MIT-Lizenz) für Raum 09.
//   node modelle/cvp.mjs
// Übertragen aus TractorRenderer.java, TractorWheelMesh.java und TrailerRenderer.java (Mod-Version 0.3.13): gleiche Masse,
// gleiche Farben, gleiche Textur. Schreibt public/models/cvp/fahrzeuge.json. Einheit: Pixel (16 = 1 Block), y nach oben, Bug nach -z.
//
// Form der Daten: je Bauteil { b: Quader als x, y, z, Breite, Höhe, Tiefe hintereinander, at?, rot?, c?: Unterteile }.
// Räder: Vierecke zu je 12 Zahlen (vier Ecken) und einer Farbe.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const part = (b, c, at, rot) => ({ b: b.flat(), ...(c?.length ? { c } : {}), ...(at ? { at } : {}), ...(rot ? { rot } : {}) });
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));

const P = {};
P.paint = part([
  [-4.7, 8.4, -9.6, 9.4, 4.3, 8.9], [-4.3, 12.7, -9.2, 8.6, 1.1, 8.3], [-3.8, 13.8, -8.5, 7.6, .65, 6.5],
  [-4.4, 8, -10.85, .6, 4.95, 1.25], [3.8, 8, -10.85, .6, 4.95, 1.25], [-4.4, 12.95, -10.85, 8.8, .5, 1.25], [-3.8, 7.8, -10.8, 7.6, .45, 1.2],
  [-10.7, 13.5, 1.5, 4.8, .75, 8.2], [5.9, 13.5, 1.5, 4.8, .75, 8.2], [-6.6, 7.3, 2.2, .65, 6.2, 7.4], [5.95, 7.3, 2.2, .65, 6.2, 7.4], [-4.5, 7.3, 8.2, 9, 2.1, 1.8]]);
P.firewall = part([[-4.4, 8, -.8, 8.8, 3.5, 1.1]]);
P.frame = part([
  [-3.4, 4.7, -9.2, 6.8, 2.8, 18.5], [-3, 7.3, -9.2, 6, 1.2, 9], [-4.5, 5.3, -11, 1.1, 2.2, 2.1], [3.4, 5.3, -11, 1.1, 2.2, 2.1],
  [-5.7, 6.5, -.3, 11.4, .8, 9.6], [-6.2, 7, 2.2, .85, .8, 7.4], [5.35, 7, 2.2, .85, .8, 7.4],
  [-6, 4.3, -.3, .6, 2.4, .7], [5.4, 4.3, -.3, .6, 2.4, .7], [-6, 5.6, 2.5, .6, 1.1, .7], [5.4, 5.6, 2.5, .6, 1.1, .7],
  [-8.5, 3.8, -1.5, 3.1, .7, 2.6], [5.4, 3.8, -1.5, 3.1, .7, 2.6], [-8.5, 4, -7, 17, 1.1, 1.1], [-8.8, 5.7, 4.6, 17.6, 1.3, 1.3],
  [4.6, 9, -6.8, .8, .8, 4.6], [4.6, 9, -2.8, .8, 3.7, .8], [-1.2, 7, 9.5, 2.4, 1, 1.6]]);
P.steel = part([[-5.3, 6.8, -11, 10.6, 1.3, 1], [-4, 12.8, -10.43, 8, .4, .25], [-4.35, 11.6, -9, .2, .55, 5.7], [4.15, 11.6, -9, .2, .55, 5.7]]);
P.grille_recess = part([[-3.8, 8.2, -10.18, 7.6, 3.25, .12]]);
P.grille_rim = part([[-3.8, 8.15, -10.93, .33, 3.3, .76], [3.47, 8.15, -10.93, .33, 3.3, .76], [-3.47, 8.15, -10.93, 6.94, .22, .76], [-3.47, 11.22, -10.93, 6.94, .25, .76], [-3.8, 11.47, -10.93, 7.6, 1.48, .7]]);
P.farm_grille = part(range(10, (n) => [-3.25 + n * .7, 8.4, -10.56, .16, 2.78, .22]));
P.field_grille = part([], range(6, (n) => part([[-3.44, -.08, -.18, 6.88, .16, .36]], null, [0, 8.6 + n * .45, -10.54], [-.3, 0, 0])));
P.haul_grille = part([[-.16, 8.4, -10.68, .32, 2.78, .32], ...range(6, (n) => [[-3.4, 8.5 + n * .45, -10.55, 3.12, .14, .26], [.28, 8.5 + n * .45, -10.55, 3.12, .14, .26]]).flat()]);
P.seat = part([
  [-3.1, 12.5, 3.5, 6.2, 1.5, 4.9], [-3.1, 14, 7.8, 6.2, 4.8, 1], [-3.5, 13.1, 7.7, .4, 3.2, 1.1], [3.1, 13.1, 7.7, .4, 3.2, 1.1],
  [-3.55, 15.8, 4.2, .5, .5, 4.6], [3.05, 15.8, 4.2, .5, .5, 4.6], [-.35, 12.1, -3.8, .7, 4.5, .7]],
[part([[-2.6, -.15, -.18, 5.2, .3, .36], [-.15, -2.6, -.18, .3, 5.2, .36]],
  range(8, (n) => part([[-.18, -1.08, -.23, .36, 2.16, .46]], null, [Math.cos(n * Math.PI / 4) * 2.6, Math.sin(n * Math.PI / 4) * 2.6, 0], [0, 0, n * Math.PI / 4])),
  [0, 17, -3], [-.75, 0, 0])]);
P.steering_base = part([[-.35, 0, -.35, .7, 16, .7]]);
P.seat_support = part([[-.8, 0, -.8, 1.6, 16, 1.6]]);
P.pedals = part([[-4, -.64, -2.1, 3.8, .64, 4.2], [.2, -.64, -2.1, 3.8, .64, 4.2]]);
P.pedal_supports = part([[-2.65, 0, -.4, .9, 16, .8], [1.75, 0, -.4, .9, 16, .8]]);
P.lamps = part([[-3.5, 11.72, -11.02, 1.65, .92, .19], [1.85, 11.72, -11.02, 1.65, .92, .19]]);
P.details = part([
  [-3.65, 11.57, -11.01, 1.95, 1.22, .18], [1.7, 11.57, -11.01, 1.95, 1.22, .18], [-4.76, 9, -8, .15, 2.4, 5.8], [4.61, 9, -8, .15, 2.4, 5.8],
  [-3.6, 5.3, 1, 7.2, 2.6, 6], [-7.4, 5.2, .3, 2.4, .5, 3.3], [5, 5.2, .3, 2.4, .5, 3.3], [4.35, 12.5, -3.05, 1.3, .3, 1.3], [-1.5, 7, 10.5, 3, .7, 2.2],
  ...range(4, (n) => [[-7.1, 5.65 + n * .18, .6, .32, .13, 2.7], [6.8, 5.65 + n * .18, .6, .32, .13, 2.7]]).flat()]);
P.paint_trim = part([
  [-4.79, 12.35, -8.7, .13, .35, 7.1], [4.66, 12.35, -8.7, .13, .35, 7.1], [-.42, 11.93, -11.12, .84, .5, .16],
  [-10.8, 13.7, 2.1, .18, .3, 6.8], [10.62, 13.7, 2.1, .18, .3, 6.8], [-5.5, 7.5, -10.95, .6, .5, .3], [4.9, 7.5, -10.95, .6, .5, .3],
  ...range(5, (n) => [[-4.87, 9.3, -7.4 + n * 1.05, .13, 1.6, .22], [4.74, 9.3, -7.4 + n * 1.05, .13, 1.6, .22]]).flat()]);
P.farm_details = part([[-4.8, 7.1, 9.2, .6, 14.3, .6], [4.2, 7.1, 9.2, .6, 14.3, .6], [-4.8, 20.8, 9.2, 9.6, .6, .6]]);
P.cab_details = part([
  [-5.4, 17.7, -.9, 10.8, .45, .5], [-5.85, 24.55, -1.2, 11.7, .25, 12.1], [-5.4, 17.3, -.2, .4, .4, 10.2], [5, 17.3, -.2, .4, .4, 10.2],
  [-7.4, 22, -.5, 2.2, .25, .25], [5.2, 22, -.5, 2.2, .25, .25], [-7.7, 20.7, -.65, .5, 2.3, 1.4], [7.2, 20.7, -.65, .5, 2.3, 1.4],
  [-5.85, 16.4, 3.2, .3, .25, 1.25], [5.55, 16.4, 3.2, .3, .25, 1.25], [-5.85, 16.4, 3.2, .8, .25, .25], [5.05, 16.4, 3.2, .8, .25, .25],
  [-5.85, 16.4, 4.2, .8, .25, .25], [5.05, 16.4, 4.2, .8, .25, .25], [1.5, 19.2, -.76, .6, .6, .25]],
[part([[-.13, -3.1, -.07, .26, 3.5, .14]], null, [1.8, 19.5, -.7], [0, 0, -.38])]);
P.glass = part([[-4.83, 18.2, -.56, 9.66, 6.2, .04], [-5.12, 18.2, .15, .04, 6.2, 9.2], [5.08, 18.2, .15, .04, 6.2, 9.2], [-4.83, 18.4, 9.94, 9.66, 6, .04]]);
P.tail_lights = part([[-10.4, 13.9, 9.35, 1.5, .6, .25], [8.9, 13.9, 9.35, 1.5, .6, .25]]);
P.haul_details = part([
  [-5.4, 7.2, -.35, .75, 17.3, .75], [4.65, 7.2, -.35, .75, 17.3, .75], [-5.4, 17.7, -.35, 10.8, .55, .6], [-6.2, 6.5, -13, 12.4, 1.6, 2.8],
  [-5.4, 11, -4.5, 1.3, 6, 1.3], [-5.75, 15.6, -4.85, 2, 1.4, 2], [-6.9, 21.2, -.2, 1.6, .3, .3], [5.3, 21.2, -.2, 1.6, .3, .3],
  [-7.1, 19.6, -.6, .5, 2.1, 1.3], [6.6, 19.6, -.6, .5, 2.1, 1.3]]);
P.haul_glass = part([[-4.6, 18.3, -.35, 9.2, 5.9, .04]]);
P.header_paint = part([[-23, 3.3, -28, 1.3, 6.6, 12], [21.7, 3.3, -28, 1.3, 6.6, 12], [-21.7, 3.3, -18.1, 43.4, 4.2, 1.1], [-21.7, 3.3, -27.1, 43.4, .8, 10.1]]);
P.header_frame = part([[-5.25, 5.3, -19, 1.1, 1.7, 4.5], [4.15, 5.3, -19, 1.1, 1.7, 4.5], [-22, 4, -19.1, 44, 1.4, 1.2]]);
P.header_steel = part([[-22.7, 3.9, -28.5, 45.4, .55, 1.3], ...range(15, (n) => [-21.7 + n * 3, 3.65, -29.5, 1.3, .45, 2.2])]);
P.header_reel = part([[-22.2, -.55, -.55, 44.4, 1.1, 1.1]], [
  ...range(4, (n) => part([[-20.8, 2.8, -.35, 41.6, .7, .7], [-19.7, 0, -.3, .65, 3.2, .6], [19.05, 0, -.3, .65, 3.2, .6],
    ...range(10, (t) => [-19 + t * 4.2, 3.1, -.22, .45, 1, .45])], null, null, [n * Math.PI / 2, 0, 0])),
  part([[22.1, -1.3, -1.3, .6, 2.6, 2.6]], range(8, (n) => part([[-.35, -.35, -.35, .7, .7, .7]], null, [22.4, Math.cos(n * Math.PI / 4) * 1.55, Math.sin(n * Math.PI / 4) * 1.55])))
], [0, 7.6, -23]);
P.cab = part([
  [-5.7, 24.8, -1, 11.4, .7, 11.7], [-5.4, 7.2, -.6, .55, 17.6, .55], [4.85, 7.2, -.6, .55, 17.6, .55], [-5.4, 7.2, 9.8, .55, 17.6, .55], [4.85, 7.2, 9.8, .55, 17.6, .55],
  [-5.4, 17.8, 9.8, 10.8, .5, .55], [-5.4, 7.2, 0, .55, 6.6, 10], [4.85, 7.2, 0, .55, 6.6, 10], [-5.4, 13.7, 3, .55, 4, 1.7], [4.85, 13.7, 3, .55, 4, 1.7]]);
P.reinforced = part([[-5.8, 6, -12, 11.6, 1.8, 24], [-5.4, 13.9, -8.5, 10.8, 1.1, 8.8], [-3, 6.8, 11, 6, 1.4, 3.5], [-6, 24.3, 0, 12, .65, 11], [-5.4, 7.2, 9.5, .8, 17.1, .8], [4.6, 7.2, 9.5, .8, 17.1, .8]]);
P.mount_pins = part([[-4.6, 5.4, -11.2, 1.2, 1.6, 1.4], [3.4, 5.4, -11.2, 1.2, 1.6, 1.4]]);
P.rear_mount = part([[-2.8, 6.4, 8.8, 1, 2, 2.5], [1.8, 6.4, 8.8, 1, 2, 2.5], [-3.4, 7, 10.2, 6.8, .8, .6], [-.45, 6.8, 11.65, .9, 1.3, .9]]);
P.plow = part([[-14, -4.4, 5.5, 28, 1.2, 1.5], [-1, -.6, -.5, 2, 1.2, 7.3], [-1, -4.4, 5.2, 2, 4, 1.5]], range(5, (i) => [
  part([[-.4, -5.8, 6.2, .8, 2.6, 2.8]], null, [-11 + i * 5.5, 0, 0]), part([[-2, -1.4, -.4, 4, 2.8, .8]], null, [-11 + i * 5.5, -5.4, 8.5], [0, .45, .2])]).flat());
P.seeder = part([[-12, -2.4, 5.5, 24, 5.2, 5], [-1, -.6, -.5, 2, 1.2, 7.3], [-12, -2.9, 5.8, 24, .6, 4.4], [-12, 2.8, 5.5, 24, .5, 5]],
  range(5, (i) => part([[-.4, -6.8, 7.4, .8, 4, .8], [-1.1, -6.8, 7.1, 2.2, .5, 2]], null, [-10 + i * 5, 0, 0])));

// ---------- Anhänger (Masse in Blöcken, hier in Pixel umgerechnet) ----------
const TRAILERS = [
  { w: 1.85, l: 3.2, y: .53, h: 1.15, nose: 2.55, r: .35 }, { w: 2.4, l: 4.8, y: .59, h: 1.35, nose: 3.5, r: .4 }, { w: 2.2, l: 4.2, y: .53, h: 2.25, nose: 3.2, r: .36 }];
TRAILERS.forEach(({ w, l, y, h, nose, r }, kind) => {
  const frame = [[-w * .34, y - .19, -l / 2, w * .12, .17, l], [w * .22, y - .19, -l / 2, w * .12, .17, l]];
  for (const z of [-l / 2 + .08, 0, l / 2 - .18]) frame.push([-w / 2, y - .17, z, w, .13, .12]);
  for (const z of kind === 1 ? [-.68, .68] : [.25]) {
    frame.push([-w / 2 - .2, r - .06, z - .06, w + .4, .12, .12]);
    for (const s of [-1, 1]) frame.push([s * w * .35 - .06, y - .25, z - .42, .12, .1, .84], [s * w * .35 - .08, r - .02, z - .12, .16, y - r, .24]);
  }
  const wall = kind === 2 ? .28 : h - y;
  const bed = [[-w / 2, y - .05, -l / 2, w, .1, l], [-w / 2, y, -l / 2, .09, wall, l], [w / 2 - .09, y, -l / 2, .09, wall, l], [-w / 2, y, -l / 2, w, wall, .09]];
  for (const s of [-1, 1]) bed.push([s * (w / 2 + .14) - .19, r * 2 + .05, kind === 1 ? -1.12 : -.2, .38, .06, kind === 1 ? 2.24 : .9]);
  const trim = [], cage = [], lamps = [];
  for (const s of [-1, 1]) {
    for (const z of [-l / 2 + .08, l / 2 - .16]) trim.push([s * (w / 2 - .06) - .04, y, z, .08, wall, .08]);
    trim.push([s * (w / 2 - .05) - .035, y + wall - .07, -l / 2, .07, .09, l]);
    for (let row = 0; row < 2 && kind !== 2; row++) trim.push([s * w / 2 - .025, y + .15 + row * .24, -l / 2 + .14, .05, .025, l - .28]);
    trim.push([s * (w / 2 - .18) - .09, y + .04, l / 2 - .01, .18, .12, .035]);
    lamps.push([s * (w / 2 - .18) - .065, y + .06, l / 2 + .025, .13, .08, .025]);
    if (kind === 2) {
      for (let z = -l / 2 + .06; z < l / 2; z += .52) cage.push([s * (w / 2 - .055) - .025, y + .25, z, .05, h - y - .25, .05]);
      cage.push([s * (w / 2 - .05) - .04, h - .07, -l / 2, .08, .07, l], [s * (w / 2 - .05) - .025, y + .85, -l / 2, .05, .05, l]);
    }
  }
  if (kind === 2) {
    for (let x = -w / 2 + .08; x < w / 2; x += .5) cage.push([x, y + .25, -l / 2, .05, h - y - .25, .05]);
    cage.push([-w / 2, h - .07, -l / 2, w, .07, .09], [-w / 2, h - .07, l / 2 - .09, w, .07, .09]);
  }
  const rh = kind === 2 ? h - y : wall, leaf = [[-w / 2, 0, -.04, w, rh, .08]];
  for (let k = .1; k < rh; k += .2) leaf.push([-w / 2 + .05, k, .04, w - .1, .025, .025]);
  const px = (list) => part(list.map((b) => b.map((n) => n * 16)));
  // Deichsel vom Rahmen zum Kupplungsbolzen, dazu die Stütze eines abgestellten Anhängers
  const pin = [0, .66, -nose], z = -l / 2 + .14, beams = [[[0, y - .1, z + .25], [0, y - .1, z - .25], .11], [[0, y - .1, z - .35], [0, .05, z - .35], .07]];
  for (const s of [-1, 1]) beams.push([[s * w * .32, y - .1, z], pin, .09]);
  const drawbar = beams.map(([a, b, t]) => { const d = b.map((n, i) => n - a[i]), flat = Math.hypot(d[0], d[2]); return part([[0, -t * 8, -t * 8, Math.hypot(...d) * 16, t * 16, t * 16]], null, a.map((n) => n * 16), [0, -Math.atan2(d[2], d[0]), Math.atan2(d[1], flat)]); });
  P[`t${kind}_chassis`] = px(frame); P[`t${kind}_bed`] = px(bed); P[`t${kind}_trim`] = px(trim); P[`t${kind}_cage`] = px(cage); P[`t${kind}_lamps`] = px(lamps);
  P[`t${kind}_bar`] = part([], drawbar.map((d) => part([], [part(d.b, null, null, [0, 0, d.rot[2]])], d.at, [0, d.rot[1], 0])));
  P[`t${kind}_pin`] = part([[-1.4, .66 * 16 - 1.2, -nose * 16 - 2, 2.8, 2.4, 4]]);
  P[`t${kind}_ramp`] = px(leaf);
});

// ---------- Räder ----------
const point = (x, r, a) => [x, Math.cos(a) * r, Math.sin(a) * r];
const surface = (f, r) => r * (f <= .3 ? 1 : 1 - (f - .3) * (.19 / .25));
const normal = (p) => { const a = p[1].map((n, i) => n - p[0][i]), b = p[2].map((n, i) => n - p[0][i]); return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; };
function wheel(R, W) {
  const out = [], SEG = 16;
  const quad = (p, colour) => out.push([...p.flat(), colour]);
  const ring = (x0, r0, x1, r1, colour, reverse) => { for (let n = 0; n < SEG; n++) { const a = n * Math.PI * 2 / SEG, b = (n + 1) * Math.PI * 2 / SEG; const p = [point(x0, r0, a), point(x0, r0, b), point(x1, r1, b), point(x1, r1, a)]; if (reverse) [p[1], p[3]] = [p[3], p[1]]; quad(p, colour); } };
  const face = (p, colour, n) => { const m = normal(p); if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0) [p[1], p[3]] = [p[3], p[1]]; quad(p, colour); };
  const xs = [-.49, -.55, -.3, .3, .55, .49], rs = [.58, .81, 1, 1, .81, .58];
  for (let i = 0; i < 5; i++) ring(xs[i] * W, rs[i] * R, xs[i + 1] * W, rs[i + 1] * R, i === 2 ? 0x23292a : 0x2c3232, false);
  const rimX = [.56, .58, .32, .29, .5, .5], rimR = [.59, .53, .46, .22, .18, 0], tone = [0xbebeb3, 0x747f7b, 0x9da69e, 0x53645f, 0x788781];
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) ring(s * rimX[i] * W, rimR[i] * R, s * rimX[i + 1] * W, rimR[i + 1] * R, tone[i], s < 0);
  const rows = R > 5 ? 10 : 8, across = [.025, .3, .49], height = R > 5 ? .18 : .14, lead = .25, half = R > 5 ? .055 : .07;
  for (let k = 0; k < rows; k++) for (const s of [-1, 1]) for (let n = 0; n < 2; n++) {
    const f0 = across[n], f1 = across[n + 1], x0 = s * f0 * W, x1 = s * f1 * W, angle = k * Math.PI * 2 / rows;
    const a0 = angle + lead * f0 / .49, a1 = angle + lead * f1 / .49, mid = (a0 + a1) / 2, r0 = surface(f0, R), r1 = surface(f1, R);
    const top = [point(x0, r0 + height, a0 - half), point(x0, r0 + height, a0 + half), point(x1, r1 + height, a1 + half), point(x1, r1 + height, a1 - half)];
    const low = [point(x0, r0 - .25, a0 - half), point(x0, r0 - .25, a0 + half), point(x1, r1 - .25, a1 + half), point(x1, r1 - .25, a1 - half)];
    const c = Math.cos(mid), q = Math.sin(mid);
    face([...top], 0x343c3a, [0, c, q]); face([low[0], top[0], top[3], low[3]], 0x293231, [0, q, -c]); face([low[1], low[2], top[2], top[1]], 0x293231, [0, -q, c]);
    if (n === 0) face([low[0], low[1], top[1], top[0]], 0x293231, [-s, 0, 0]); else face([low[3], top[3], top[2], low[2]], 0x293231, [s, 0, 0]);
  }
  return out;
}
const hub = (R, W) => part([
  ...range(6, (n) => { const y = Math.cos(n * Math.PI / 3) * R * .29, z = Math.sin(n * Math.PI / 3) * R * .29; return [[-W * .3 - .15, y - .12, z - .12, .19, .24, .24], [W * .3 - .03, y - .12, z - .12, .19, .24, .24]]; }).flat(),
  [-W * .575 - .08, -R * .56, -.08, .14, .22, .16], [W * .575 - .06, -R * .56, -.08, .14, .22, .16]]);

const data = { parts: P, wheels: { rear: { quads: wheel(6, 4), hub: hub(6, 4) }, front: { quads: wheel(4.05, 3), hub: hub(4.05, 3) } } };
const out = fileURLToPath(new URL('../public/models/cvp/', import.meta.url));
mkdirSync(out, { recursive: true });
writeFileSync(`${out}fahrzeuge.json`, JSON.stringify(data, (_, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v));
let boxes = 0, sum = 0;
const walk = (p) => { boxes += p.b.length / 6; for (const n of p.b) sum += Math.abs(n); p.c?.forEach(walk); };
for (const [name, p] of Object.entries(P)) if (!/^t\d/.test(name)) { boxes = 0; sum = 0; walk(p); console.log(name, boxes, sum.toFixed(2)); }
