// Wiederkehrende Bauteile der Räume: Leisten, Leuchten, Regale, Bücher, Kisten, Sitzmöbel.
import { PlaneGeometry } from 'three';
import { B, H, OBERLICHT, T, drehteil, kugel, leiste, platte, quader, ring, rohr, zufall, zylinder } from './werkzeug.mjs';

export const SCHWARZ = '#17181a', STAHL = '#9aa0a6', MESSING = '#b98f4e', KUPFER = '#b8663c', EICHE = '#d8bd97', NUSS = '#7a5a42', WEISS = '#dcd9d2';
export const HINTEN = -T + 0.02, SEITE = B - 0.02;

/** Führt `f` an jeder der drei Wände aus: Ursprung in Wandmitte am Boden, +z zeigt in den Raum. `l` = nutzbare Länge */
export function waende(r, f, welche = ['hinten', 'links', 'rechts']) {
  if (welche.includes('hinten')) r.bei(0, 0, HINTEN, 0, () => f(2 * SEITE, 'hinten'));
  // Die Seitenwände beginnen hinter dem Türrahmen
  const z = -(T + 0.68) / 2, l = T - 0.7;
  if (welche.includes('links')) r.bei(-SEITE, 0, z, Math.PI / 2, () => f(l, 'links'));
  if (welche.includes('rechts')) r.bei(SEITE, 0, z, -Math.PI / 2, () => f(l, 'rechts'));
}

/** Sockelleiste, Deckengesims und die Einfassung des Oberlichts */
export function abschluesse(r, { sockel = ['matt', SCHWARZ], gesims = ['matt', WEISS], hoehe = 0.14, oberlicht = true } = {}) {
  const s = [[0, 0], [0.026, 0], [0.026, hoehe - 0.02], [0.012, hoehe], [0, hoehe]];
  const g = [[0, 0], [0.03, 0], [0.045, 0.05], [0.1, 0.13], [0.16, 0.16], [0.16, 0.2], [0, 0.2]];
  waende(r, (l) => {
    r.teil(sockel[0], sockel[1], leiste(s, l));
    if (gesims) r.teil(gesims[0], gesims[1], leiste(g, l), 0, H - 0.22, 0);
  });
  if (!oberlicht) return;
  const { x, z0, z1 } = OBERLICHT, y = H - 0.05, m = (z0 + z1) / 2;
  for (const z of [z0 - 0.04, z1 + 0.04]) r.teil('matt', SCHWARZ, quader(2 * x + 0.24, 0.12, 0.08), 0, y, z);
  for (const s2 of [-1, 1]) r.teil('matt', SCHWARZ, quader(0.08, 0.12, z1 - z0), s2 * (x + 0.08), y, m);
  for (let i = -2; i <= 2; i++) r.teil('matt', SCHWARZ, quader(0.035, 0.09, z1 - z0), i * x / 3, y + 0.02, m);
}

/** Stromschiene unter der Decke mit Strahlern. Jeder Kopf zeigt auf sein Ziel und zählt als Licht. */
export function schiene(r, z, x0, x1, koepfe, y = 6.9) {
  r.teil('matt', SCHWARZ, quader(x1 - x0, 0.035, 0.045, 0.004), (x0 + x1) / 2, y, z);
  for (const x of [x0 + 0.3, (x0 + x1) / 2, x1 - 0.3]) r.teil('matt', SCHWARZ, zylinder(0.006, H - y, 6), x, (H + y) / 2, z);
  for (const k of koepfe) strahlerkopf(r, [k.x, y, z], k.ziel, k.ton ?? '#ffe9cf', k.staerke ?? 60, k.winkel ?? 0.42, k.farbe ?? SCHWARZ);
}
export function strahlerkopf(r, pos, ziel, ton, staerke, winkel = 0.42, farbe = SCHWARZ) {
  const d = [0, 1, 2].map((i) => ziel[i] - pos[i]), l = Math.hypot(...d);
  const ry = Math.atan2(d[0], d[2]), neig = Math.acos(d[1] / l);
  r.teil('matt', farbe, quader(0.03, 0.09, 0.03, 0.003), pos[0], pos[1] - 0.05, pos[2]);
  r.bei(pos[0], pos[1] - 0.14, pos[2], ry, () => {
    const dir = (t) => [0, Math.cos(neig) * t, Math.sin(neig) * t];
    r.teil('matt', farbe, drehteil([[0, -0.1], [0.04, -0.1], [0.052, -0.08], [0.052, 0.1], [0.044, 0.1], [0.04, 0.07]], 16), ...dir(0.02), [neig, 0, 0]);
    r.teil('glimm', ton, zylinder(0.038, 0.004, 14), ...dir(0.09), [neig, 0, 0]);
  });
  // Breit und bis zur Mitte auslaufend: Enge Kegel zeichneten harte Bögen an die Wand
  r.strahler([pos[0] + d[0] / l * 0.16, pos[1] - 0.14 + d[1] / l * 0.16, pos[2] + d[2] / l * 0.16], ziel, ton, staerke * 0.9, Math.min(1, winkel * 1.6), 1);
}

/** Lichtleiste oben an den Wänden, hinter einer Blende: Man sieht nur den Schein */
export function voute(r, y, ton, staerke, welche) {
  waende(r, (l) => {
    r.teil('matt', SCHWARZ, leiste([[0, 0], [0.13, 0], [0.13, 0.07], [0.12, 0.07], [0.12, 0.012], [0, 0.012]], l), 0, y, 0);
    r.flaeche([0, y + 0.05, 0.07], [l / 2, 0, 0], [0, 0, 0.03], [0, 1, 0], ton, staerke);
  }, welche);
}

/** Pendelleuchte. Schirm als Drehteil; `art`: glocke, kugel, teller, roehre, laterne */
export function pendel(r, x, y, z, art, farbe, ton, staerke, n = 24) {
  r.teil('matt', SCHWARZ, zylinder(0.005, H - y - 0.2, 6), x, (H + y + 0.2) / 2, z);
  r.teil('matt', SCHWARZ, drehteil([[0, 0.03], [0.05, 0.03], [0.055, 0], [0, 0]], 14), x, H - 0.05, z);
  if (art === 'glocke') {
    r.teil('glanz', farbe, drehteil([[0.25, -0.12], [0.245, -0.09], [0.2, 0], [0.12, 0.08], [0.05, 0.12], [0.04, 0.2], [0, 0.2]], n), x, y, z);
    r.teil('matt', WEISS, drehteil([[0.036, 0.1], [0.115, 0.07], [0.194, -0.01], [0.244, -0.118]], n), x, y, z);
    r.teil('glimm', ton, kugel(0.055, 14), x, y - 0.03, z);
    r.strahler([x, y - 0.06, z], [x, 0, z], ton, staerke, 1.15, 0.7);
  } else if (art === 'teller') {
    r.teil('glanz', farbe, drehteil([[0.41, -0.13], [0.425, -0.125], [0.42, -0.105], [0.36, -0.04], [0.24, 0.035], [0.12, 0.08], [0.07, 0.1], [0.06, 0.21], [0.03, 0.235], [0, 0.235]], n), x, y, z);
    // Weisse Innenseite und Leuchtmittel: Von unten sah man sonst durch den Schirm hindurch
    r.teil('matt', WEISS, drehteil([[0.05, 0.085], [0.12, 0.066], [0.235, 0.022], [0.35, -0.05], [0.41, -0.13]], n), x, y, z);
    r.teil('metall', MESSING, zylinder(0.032, 0.07, 14), x, y + 0.045, z);
    r.teil('glimm', ton, kugel(0.062, 16), x, y - 0.035, z);
    r.strahler([x, y - 0.14, z], [x, 0, z], ton, staerke, 1.25, 0.8);
  } else if (art === 'kugel') {
    r.teil('metall', farbe, drehteil([[0.045, 0.14], [0.05, 0.2], [0, 0.22]], 14), x, y, z);
    r.teil('glimm', ton, kugel(0.16, 20), x, y, z);
    r.lampe([x, y, z], ton, staerke, 0.17);
  } else if (art === 'papier') {
    const p = []; for (let i = 0; i <= 16; i++) { const a = -Math.PI / 2 + i / 16 * Math.PI; p.push([Math.cos(a) * 0.36 * (i % 2 ? 0.965 : 1), Math.sin(a) * 0.3]); }
    r.teil('glimm', ton, drehteil(p, 26), x, y, z);
    r.lampe([x, y, z], ton, staerke, 0.36);
  }
}
/** Längliche Büroleuchte an zwei Seilen */
export function balkenleuchte(r, x, y, z, l, ry, ton, staerke, farbe = SCHWARZ) {
  r.bei(x, y, z, ry, () => {
    r.teil('matt', farbe, quader(l, 0.06, 0.09), 0, 0, 0);
    r.teil('glimm', ton, quader(l - 0.06, 0.01, 0.06, 0), 0, -0.034, 0);
    for (const s of [-1, 1]) r.teil('matt', SCHWARZ, zylinder(0.003, H - y, 5), s * (l / 2 - 0.25), (H - y) / 2, 0);
  });
  const c = Math.cos(ry), s = Math.sin(ry);
  r.flaeche([x, y - 0.045, z], [c * l / 2, 0, -s * l / 2], [s * 0.03, 0, c * 0.03], [0, -1, 0], ton, staerke);
}

/** Bücher auf einem Brett, Länge l, Rücken zeigt nach +z */
export function buecher(r, l, seed, farben, hMax = 0.27, y = 0) {
  const z = zufall(seed); let x = -l / 2 + 0.01;
  while (x < l / 2 - 0.05) {
    if (z() < 0.09) { x += 0.05 + z() * 0.14; continue; }
    const d = 0.022 + z() * 0.034, h = hMax * (0.7 + z() * 0.3), t = 0.15 + z() * 0.05, f = farben[Math.floor(z() * farben.length)];
    if (x + d > l / 2) break;
    const kipp = z() < 0.07 ? 0.16 : 0;
    r.teil('matt', f, quader(d, h, t, 0), x + d / 2 + kipp * h / 2, y + h / 2, 0.09 - (0.2 - t) / 2 + z() * 0.012, [0, 0, -kipp]);
    if (z() < 0.55) r.teil('metall', MESSING, new PlaneGeometry(d * 0.96, 0.012), x + d / 2 + kipp * h * 0.76, y + h * 0.76, 0.093 + t / 2 - (0.2 - t) / 2 + 0.013, [0, 0, -kipp]);
    x += d + 0.002 + kipp * h;
  }
}
/** Offenes Regal: Breite, Höhe, Tiefe; `f(i, breite)` füllt Fach i (Ursprung auf dem Brett, Mitte) */
export function regal(r, w, h, t, boeden, [stoff, ton], f, { rueck = true, felder = 1, staerke = 0.028 } = {}) {
  for (let k = 0; k <= felder; k++) r.teil(stoff, ton, quader(staerke, h, t), -w / 2 + k * (w - staerke) / felder + staerke / 2, h / 2, t / 2);
  if (rueck) r.teil(stoff, ton, quader(w - 0.02, h - 0.02, 0.012, 0), 0, h / 2, 0.008);
  const lh = (h - 0.08) / boeden, lw = w / felder;
  for (let i = 0; i <= boeden; i++) r.teil(stoff, ton, quader(w - 2 * staerke, staerke, t - 0.01), 0, 0.06 + i * lh, t / 2);
  for (let i = 0; i < boeden; i++) for (let k = 0; k < felder; k++)
    r.bei(-w / 2 + (k + 0.5) * lw, 0.06 + i * lh + staerke / 2, t / 2, 0, () => f(i, lw - staerke * 2 - 0.02, lh - staerke, k));
}
/** Archivschachtel mit Griffloch und Etikett */
export function schachtel(r, x, y, z, w, h, t, ton) {
  r.teil('matt', ton, quader(w, h, t, 0.005), x, y + h / 2, z);
  r.teil('matt', '#ece7db', quader(w * 0.5, h * 0.22, 0.002, 0), x, y + h * 0.62, z + t / 2 + 0.001);
  r.teil('metall', MESSING, ring(0.016, 0.004, 14, 6), x, y + h * 0.26, z + t / 2 + 0.003);
}
/** Glasgefäss mit Inhalt und Deckel */
export function gefaess(r, x, y, z, radius, h, inhalt, deckel = SCHWARZ) {
  r.teil('glas', '#ffffff', drehteil([[radius * 0.9, 0], [radius, 0.01], [radius, h * 0.86], [radius * 0.8, h]], 18), x, y, z);
  if (inhalt) r.teil('glanz', inhalt, drehteil([[0, 0.006], [radius * 0.88, 0.008], [radius * 0.93, 0.02], [radius * 0.93, h * 0.6], [0, h * 0.6]], 18), x, y, z);
  r.teil('matt', deckel, drehteil([[radius * 0.84, 0], [radius * 0.88, 0.004], [radius * 0.88, 0.026], [radius * 0.5, 0.034], [0, 0.034]], 18), x, y + h - 0.004, z);
}
/** Gerahmte Wandkassetten zwischen y0 und y1 */
export function kassetten(r, l, y0, y1, n, [stoff, ton], feld = null) {
  const w = l / n, s = 0.09;
  r.teil(stoff, ton, quader(l, 0.05, 0.05, 0.01), 0, y1 + 0.02, 0.025);
  // Rückplatte: In den Fugen um die Felder schien sonst die Wandfarbe durch
  if (feld) r.teil(stoff, ton, quader(l, y1 - y0, 0.006, 0), 0, (y0 + y1) / 2, 0.003);
  for (const y of [y0 + s / 2, y1 - s / 2]) r.teil(stoff, ton, quader(l, s, 0.03, 0.005), 0, y, 0.015);
  for (let i = 0; i <= n; i++) r.teil(stoff, ton, quader(s, y1 - y0 - 2 * s, 0.03, 0.005), Math.max(-l / 2 + s / 2, Math.min(l / 2 - s / 2, -l / 2 + i * w)), (y0 + y1) / 2, 0.015);
  if (feld) for (let i = 0; i < n; i++) r.teil(feld[0], feld[1], quader(w - s - 0.1, y1 - y0 - 2 * s - 0.1, 0.022, 0.014), -l / 2 + (i + 0.5) * w, (y0 + y1) / 2, 0.011);
}
/** Bild aus dem gemeinsamen Bilderbogen, mit Rahmen. `nr` 0 bis 15 */
export function bild(r, nr, x, y, w, h, rahmen = SCHWARZ, z = 0.03, an = false) {
  if (rahmen) r.teil('matt', rahmen, quader(w + 0.05, h + 0.05, 0.03, 0.006), x, y, z - 0.006);
  r.bilder ??= [];
  const e = [[-w / 2, h / 2], [w / 2, h / 2], [-w / 2, -h / 2], [w / 2, -h / 2]].map(([a, b]) => r.welt(x + a, y + b, z + 0.011));
  r.bilder.push({ nr, ecken: e, an });
}
export function monitor(r, x, y, z, ry, w, h, nr, fuss = true) {
  r.bei(x, y, z, ry, () => {
    r.teil('glanz', SCHWARZ, quader(w, h, 0.03, 0.008), 0, h / 2 + 0.12, 0);
    bild(r, nr, 0, h / 2 + 0.12, w - 0.03, h - 0.03, null, 0.006, true);
    if (fuss) { r.teil('metall', STAHL, quader(0.05, 0.16, 0.02), 0, 0.08, -0.03); r.teil('metall', STAHL, quader(0.26, 0.012, 0.18), 0, 0.006, -0.02); }
  });
}
/** Bürostuhl */
export function drehstuhl(r, x, z, ry, ton) {
  r.bei(x, 0, z, ry, () => {
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; r.teil('metall', STAHL, quader(0.3, 0.03, 0.045), Math.cos(a) * 0.15, 0.085, Math.sin(a) * 0.15, [0, -a, 0]); r.teil('matt', SCHWARZ, kugel(0.032, 10), Math.cos(a) * 0.29, 0.034, Math.sin(a) * 0.29); }
    r.teil('metall', STAHL, zylinder(0.025, 0.36, 12), 0, 0.27, 0);
    r.teil('stoff', ton, quader(0.48, 0.08, 0.46, 0.03), 0, 0.48, 0);
    r.teil('matt', SCHWARZ, quader(0.05, 0.36, 0.03), 0, 0.62, -0.25, [-0.12, 0, 0]);
    r.teil('stoff', ton, quader(0.44, 0.46, 0.06, 0.028), 0, 0.86, -0.25, [-0.12, 0, 0]);
    for (const s of [-1, 1]) { r.teil('matt', SCHWARZ, quader(0.03, 0.2, 0.04), s * 0.26, 0.58, 0); r.teil('matt', SCHWARZ, quader(0.06, 0.025, 0.26, 0.01), s * 0.26, 0.69, 0.01); }
  });
}
/** Tisch mit vier Beinen */
export function tisch(r, w, h, t, [stoff, ton], bein = ['matt', SCHWARZ], dicke = 0.04) {
  r.teil(stoff, ton, quader(w, dicke, t), 0, h - dicke / 2, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) r.teil(...bein, quader(0.05, h - dicke, 0.05), x * (w / 2 - 0.06), (h - dicke) / 2, z * (t / 2 - 0.06));
  for (const z of [-1, 1]) r.teil(...bein, quader(w - 0.16, 0.05, 0.025), 0, h - dicke - 0.05, z * (t / 2 - 0.06));
}
/** Kabel- oder Rohrbündel entlang von Punkten, nebeneinander versetzt */
export function buendel(r, punkte, radius, farben, versatz, stoff = 'matt') {
  farben.forEach((f, i) => r.teil(stoff, f, rohr(punkte.map((p) => p.map((v, k) => v + versatz[k] * (i - (farben.length - 1) / 2))), radius, 6, punkte.length * 5)));
}
/** Zahnrad in der xy-Ebene */
export function zahnrad(r, stoff, ton, x, y, z, R, n, d, dreh = 0, speichen = 0) {
  const p = [], th = R * 0.16;
  for (let i = 0; i < n; i++) for (const [a, q] of [[-0.3, R - th], [-0.2, R], [0.2, R], [0.3, R - th]]) { const w = (i + a) / n * Math.PI * 2 + dreh; p.push([Math.cos(w) * q, Math.sin(w) * q]); }
  const loch = [];
  if (speichen) for (let s = 0; s < speichen; s++) { const l = []; const a0 = (s + 0.14) / speichen * 6.283 + dreh, a1 = (s + 0.86) / speichen * 6.283 + dreh; for (let i = 0; i <= 5; i++) { const w = a0 + (a1 - a0) * i / 5; l.push([Math.cos(w) * R * 0.68, Math.sin(w) * R * 0.68]); } const m0 = (s + 0.3) / speichen * 6.283 + dreh, m1 = (s + 0.7) / speichen * 6.283 + dreh; l.push([Math.cos(m1) * R * 0.3, Math.sin(m1) * R * 0.3], [Math.cos(m0) * R * 0.3, Math.sin(m0) * R * 0.3]); loch.push(l); }
  r.teil(stoff, ton, platte(p, d, 0.006, loch), x, y, z);
  r.teil('metall', MESSING, zylinder(R * 0.14, d + 0.05, 18), x, y, z, [Math.PI / 2, 0, 0]);
}
export function laeufer(r, x, z, w, l, ton, rand) {
  r.teil('stoff', rand, quader(w, 0.012, l, 0.004), x, 0.009, z);
  r.teil('stoff', ton, quader(w - 0.24, 0.012, l - 0.24, 0.003), x, 0.0125, z);
}
export function feuerloescher(r, x, z, ry) {
  r.bei(x, 0, z, ry, () => {
    r.teil('glanz', '#9c1f1c', drehteil([[0, 0], [0.075, 0], [0.08, 0.02], [0.08, 0.42], [0.06, 0.49], [0.025, 0.52], [0, 0.52]], 18), 0, 0.55, 0.11);
    r.teil('matt', SCHWARZ, quader(0.05, 0.05, 0.13), 0, 1.09, 0.13);
    r.teil('matt', SCHWARZ, rohr([[0.03, 1.08, 0.12], [0.12, 1.0, 0.13], [0.11, 0.75, 0.14], [0.09, 0.66, 0.15]], 0.011));
    r.teil('matt', WEISS, quader(0.11, 0.14, 0.004, 0), 0, 0.84, 0.19);
    r.teil('matt', SCHWARZ, quader(0.12, 0.3, 0.02), 0, 0.86, 0.02);
  });
}
