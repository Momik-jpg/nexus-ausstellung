// Inselgelände: Höhe, Biom und Verteilung der Rohstoffe. Reine Logik ohne Three.js, damit sie testbar bleibt.
import { fbm, rng } from './rng.ts';

export const WORLD_SIZE = 3072; // Kantenlänge der Welt in Metern (Hauptinsel rund 2,5 km breit)
/** Flächenfaktor gegenüber der ersten, kleineren Insel (1280 m): mehr Rohstoffe, Plätze und Pflanzen */
export const AREA_SCALE = (WORLD_SIZE / 1280) ** 2;
export const WATER_LEVEL = 0;
export const MAX_HEIGHT = 105;
/** Bis zu dieser Höhe des Gebirgsanteils sind Hänge weich; darüber liegen Felsstufen mit senkrechten Wänden */
export const STRATA_FROM = 8;
/** Höhe einer Felsstufe: davon sind drei Viertel eine senkrechte Wand, ein Viertel das leicht ansteigende Band */
export const STRATA_STEP = 8;

export type Biome = 'wasser' | 'strand' | 'wiese' | 'wald' | 'fels' | 'gipfel';

/** Rohes Gelände ohne Terrassen und Tempelplätze: Höhe `h` und der Anteil des Gebirges daran `m` */
function rawParts(x: number, z: number, seed: number): { h: number; m: number } {
  const half = WORLD_SIZE / 2;
  // Radialer Abfall zum Meer, leicht verbeult, damit die Küste nicht kreisrund ist
  const d = Math.hypot(x, z) / half;
  const wobble = (fbm(x * 0.006 + 40, z * 0.006 - 13, seed + 7, 3) - 0.5) * 0.3;
  let mask = 1 - smoothstep(0.4, 0.86, d + wobble);
  // Nebeninseln vor der Küste: kleine Hügel mit eigenem Strand
  for (const isl of islets(seed)) {
    const di = Math.hypot(x - isl.x, z - isl.z) / isl.r;
    if (di < 1.3) mask = Math.max(mask, (1 - smoothstep(0.35, 1.05, di + wobble * 0.6)) * isl.h);
  }
  // Hügeliges Tiefland mit Wiesen und Wald
  const lowland = 2 + fbm(x * 0.012, z * 0.012, seed, 5) * 11;
  // Grat: ein schroffer Höhenzug quer über das Innere der Insel, wie eine kleine Andenkette
  const r = 1 - Math.abs(fbm(x * 0.0045 + 9, z * 0.0045 + 3, seed + 31, 4) * 2 - 1);
  const jag = 1 + (fbm(x * 0.03, z * 0.03, seed + 77, 3) - 0.5) * 0.5 * r;
  // Gebirge nur in einzelnen Ketten (grossräumiges Rauschen), dazwischen weites Tiefland mit Wald und Wiesen
  const ranges = smoothstep(0.42, 0.62, fbm(x * 0.0014 - 21, z * 0.0014 + 57, seed + 13, 3));
  const mountain = Math.pow(r, 4) * MAX_HEIGHT * jag * ranges * (1 - smoothstep(0.2, 0.72, d + wobble));
  return { h: -16 + (lowland + mountain + 16) * mask, m: mountain * mask };
}

function rawHeight(x: number, z: number, seed: number): number {
  return rawParts(x, z, seed).h;
}

/**
 * Felsstufen im Gebirge: oberhalb von STRATA_FROM wird der Gebirgsanteil in Stufen geteilt. Jede Stufe ist ein
 * schwach ansteigendes Band und endet an einer senkrechten Wand von rund 6 m, die man weder hinaufgehen noch
 * hinaufspringen kann. Hinauf führen nur die Pfade.
 */
export function strata(m: number, x: number, z: number, seed: number): number {
  if (m <= STRATA_FROM - 3) return m;
  // Die Stufenkanten liegen nicht überall auf gleicher Höhe, damit die Wände dem Hang folgen statt Höhenlinien
  const off = (fbm(x * 0.02 + 300, z * 0.02 - 120, seed + 201, 2) - 0.5) * 6;
  const u = m - STRATA_FROM + off;
  if (u <= 0) return m;
  const k = Math.floor(u / STRATA_STEP);
  return STRATA_FROM - off + k * STRATA_STEP + (u - k * STRATA_STEP) * 0.25;
}

/** Gelände mit Felsstufen, aber noch ohne Pfade, Terrassen und Tempelplätze */
function rockHeight(x: number, z: number, seed: number): number {
  const p = rawParts(x, z, seed);
  return p.h - p.m + strata(p.m, x, z, seed);
}

// ---------------------------------------------------------------------------------------------------------------
// Bergpfade: Serpentinen vom Fuss bis auf die Gipfel

/** Halbe Breite des ebenen Pfads und Breite der Böschung daneben */
export const PATH_CORE = 1.8;
const PATH_EDGE = 4.6;
/** Mindestabstand zwischen zwei Abschnitten desselben Pfads (Mittellinien) */
const PATH_SPACING = 8;
/** Stärkste Drehung des Pfads je 2-m-Schritt */
const MAX_TURN = Math.PI / 6;
/** Steigung der Pfade (Meter Höhe je Meter Weg) */
const PATH_GRADE = 0.3;

export interface MountainPath {
  /** Punkte des Pfads vom Fuss zum Gipfel: x, z und Höhe des Pfads */
  pts: { x: number; z: number; y: number }[];
  peak: { x: number; z: number; h: number };
}

interface PathIndex { paths: MountainPath[]; cells: Map<number, number[]>; segs: Float32Array }
const pathCache = new Map<number, PathIndex>();
const PCELL = 32;
const pcell = (cx: number, cz: number) => (cz + 512) * 1024 + (cx + 512);

/** Die Gipfel der Insel und je ein bis zwei Serpentinenpfade hinauf (zwischengespeichert je Insel) */
export function mountainPaths(seed: number): MountainPath[] {
  return pathIndex(seed).paths;
}

function pathIndex(seed: number): PathIndex {
  const hit = pathCache.get(seed);
  if (hit) return hit;
  const paths: MountainPath[] = [];
  // Gipfel: örtliche Höchstpunkte des Gebirges auf einem groben Raster, weit genug auseinander
  const G = 16;
  const lim = WORLD_SIZE * 0.42;
  const n = Math.floor((lim * 2) / G);
  const H = new Float32Array(n * n);
  const M = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const p = rawParts(i * G - lim, j * G - lim, seed);
      H[j * n + i] = p.h;
      M[j * n + i] = p.m;
    }
  const peaks: { x: number; z: number; h: number }[] = [];
  for (let j = 2; j < n - 2; j++)
    for (let i = 2; i < n - 2; i++) {
      const k = j * n + i;
      if (M[k] < 34) continue;
      let top = true;
      for (let b = -2; b <= 2 && top; b++) for (let a = -2; a <= 2; a++) if ((a || b) && H[k + b * n + a] > H[k]) { top = false; break; }
      if (top) peaks.push({ x: i * G - lim, z: j * G - lim, h: H[k] });
    }
  peaks.sort((a, b) => b.h - a.h);
  const chosen: typeof peaks = [];
  for (const p of peaks) {
    if (chosen.length >= 14) break;
    if (chosen.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 260)) continue;
    chosen.push(p);
  }
  // Erst mit vollem Abstand zwischen den Kehren; reicht der Pfad so nicht bis unter den Gipfel, enger
  const build = (pk: { x: number; z: number; h: number }, away: { x: number; z: number } | null) => {
    let best: MountainPath | null = null, bestEnd = Infinity;
    for (const sp of [PATH_SPACING, 6, 0]) {
      const p = buildPath(pk, seed, away, sp);
      if (!p) continue;
      const e = p.pts[p.pts.length - 1];
      const miss = Math.hypot(e.x - pk.x, e.z - pk.z) + Math.max(0, pk.h - e.y) * 2;
      if (miss < bestEnd - 8) {
        best = p;
        bestEnd = miss;
      }
      if (miss < 30) break;
    }
    return best;
  };
  for (const pk of chosen) {
    const first = build(pk, null);
    if (first) paths.push(first);
    // Hohe Berge bekommen einen zweiten Pfad von der anderen Seite
    if (first && pk.h > 70) {
      const s = first.pts[0];
      const away = { x: pk.x - s.x, z: pk.z - s.z };
      const second = build(pk, away);
      if (second) paths.push(second);
    }
  }
  // Abschnitte in ein Raster einsortieren, damit die Abfrage je Säule schnell bleibt
  const segList: number[] = [];
  const cells = new Map<number, number[]>();
  for (const p of paths)
    for (let k = 0; k + 1 < p.pts.length; k++) {
      const a = p.pts[k], b = p.pts[k + 1];
      const id = segList.length / 6;
      segList.push(a.x, a.z, a.y, b.x, b.z, b.y);
      const x0 = Math.floor((Math.min(a.x, b.x) - PATH_EDGE) / PCELL), x1 = Math.floor((Math.max(a.x, b.x) + PATH_EDGE) / PCELL);
      const z0 = Math.floor((Math.min(a.z, b.z) - PATH_EDGE) / PCELL), z1 = Math.floor((Math.max(a.z, b.z) + PATH_EDGE) / PCELL);
      for (let cz = z0; cz <= z1; cz++)
        for (let cx = x0; cx <= x1; cx++) {
          const key = pcell(cx, cz);
          const list = cells.get(key);
          if (list) list.push(id);
          else cells.set(key, [id]);
        }
    }
  const out = { paths, cells, segs: new Float32Array(segList) };
  pathCache.set(seed, out);
  return out;
}

/**
 * Ein Pfad zu einem Gipfel: erst den steilsten Weg hinab bis an den Bergfuss (optional zuerst in eine Richtung),
 * dann von dort in Serpentinen wieder hinauf, schräg zum Hang mit gleichmässiger Steigung und Kehren alle 40–60 m.
 */
function buildPath(pk: { x: number; z: number; h: number }, seed: number, away: { x: number; z: number } | null, spacing = PATH_SPACING): MountainPath | null {
  const grad = (x: number, z: number) => {
    const e = 3;
    return { x: (rawHeight(x + e, z, seed) - rawHeight(x - e, z, seed)) / (2 * e), z: (rawHeight(x, z + e, seed) - rawHeight(x, z - e, seed)) / (2 * e) };
  };
  // Hinab zum Fuss
  let x = pk.x, z = pk.z;
  if (away) {
    const l = Math.hypot(away.x, away.z) || 1;
    x += (away.x / l) * 30;
    z += (away.z / l) * 30;
  }
  for (let k = 0; k < 220; k++) {
    const p = rawParts(x, z, seed);
    if (p.m < 3 || p.h < 6) break;
    const g = grad(x, z);
    const l = Math.hypot(g.x, g.z);
    if (l < 1e-4) break;
    x -= (g.x / l) * 4;
    z -= (g.z / l) * 4;
  }
  if (rawParts(x, z, seed).m > 10) return null;
  // Hinauf in Serpentinen
  const pts: { x: number; z: number; y: number }[] = [{ x, z, y: 0 }];
  const ds = 2;
  let side = rng(seed ^ Math.round(pk.x * 7 + pk.z * 13))() < 0.5 ? 1 : -1;
  let leg = 0;
  let legLen = 50;
  let best = rawHeight(x, z, seed), stall = 0;
  let hx = 0, hz = 0;
  for (let k = 0; k < 900; k++) {
    const h = rawHeight(x, z, seed);
    const toPeak = { x: pk.x - x, z: pk.z - z };
    const dp = Math.hypot(toPeak.x, toPeak.z);
    if (dp < 5 || h > pk.h - 1.5) break;
    const g = grad(x, z);
    const gl = Math.hypot(g.x, g.z);
    let dx = toPeak.x / dp, dz = toPeak.z / dp;
    // Nicht über oder dicht neben einen früheren Abschnitt des Pfads laufen: Kehren dürfen sich nicht überlagern,
    // sonst springt der Boden zwischen zwei Wegstücken verschiedener Höhe
    const crowded = (cx: number, cz: number, r = spacing) => {
      if (r <= 0) return false;
      for (let q = 0; q < pts.length - 8; q++) {
        const px = pts[q].x, pz = pts[q].z;
        for (let s2 = 1; s2 <= 3; s2++) if (Math.hypot(px - x - cx * ds * s2 * 1.5, pz - z - cz * ds * s2 * 1.5) < r) return true;
      }
      return false;
    };
    let found = false;
    // Wer lange nicht höher kommt (Sattel, Hochebene), geht geradewegs auf den Gipfel zu
    if (gl > 0.12 && stall < 30) {
      // Unter den Richtungen schräg zum Hang (auf der Seite der aktuellen Kehre) die, deren echter Anstieg auf
      // dem nächsten Schritt der Pfadsteigung am nächsten kommt: robust gegen das zackige Felsrauschen
      const ux = g.x / gl, uz = g.z / gl;
      for (let pass = 0; pass < 2 && !found; pass++) {
        let bestErr = Infinity;
        for (let a = 0; a <= 90; a += 6) {
          const phi = (a * Math.PI / 180) * side;
          const cx = ux * Math.cos(phi) - uz * Math.sin(phi);
          const cz = ux * Math.sin(phi) + uz * Math.cos(phi);
          if (crowded(cx, cz)) continue;
          const rise = (rawHeight(x + cx * ds * 2, z + cz * ds * 2, seed) - h) / (ds * 2);
          // Zu steil ist schlimmer als zu flach; wer lange nicht höher kommt, wird stärker zum Gipfel gezogen
          const toward = (cx * toPeak.x + cz * toPeak.z) / dp;
          const err = Math.abs(rise - PATH_GRADE) + Math.max(0, rise - PATH_GRADE) * 2 + (1 - toward) * 0.04 * (1 + stall / 8);
          if (err < bestErr) {
            bestErr = err;
            dx = cx;
            dz = cz;
            found = true;
          }
        }
        if (!found) {
          // Diese Seite ist zu: Kehre jetzt
          side = -side;
          leg = 0;
        }
      }
    }
    if (!found && crowded(dx, dz)) {
      // Auch geradeaus zum Gipfel liegt ein älteres Wegstück: irgendeine freie Richtung, die nicht abwärts führt
      // (erst mit vollem Abstand, sonst knapper: lieber eng nebeneinander als gar nicht bis oben)
      let bestUp = -Infinity;
      for (let r = spacing; r >= Math.min(4, spacing) && !found; r -= 1) for (let a = 0; a < 360; a += 15) {
        const cx = Math.cos(a * Math.PI / 180), cz = Math.sin(a * Math.PI / 180);
        if (crowded(cx, cz, r)) continue;
        const rise = (rawHeight(x + cx * ds * 2, z + cz * ds * 2, seed) - h) / (ds * 2);
        const score = -Math.abs(rise - PATH_GRADE) + 0.05 * (cx * toPeak.x + cz * toPeak.z) / dp;
        if (score > bestUp) {
          bestUp = score;
          dx = cx;
          dz = cz;
          found = true;
        }
      }
      if (!found) {
        // Ganz eingekesselt: dann eben geradewegs zum Gipfel
        dx = toPeak.x / dp;
        dz = toPeak.z / dp;
      }
    }
    // Kehren als enge Bögen statt Spitzkehren: höchstens 30° Drehung je Schritt (Radius gut 4 m), damit sich die
    // beiden Wegstücke einer Kehre nicht überlagern
    if (hx !== 0 || hz !== 0) {
      const cross = hx * dz - hz * dx, dot = hx * dx + hz * dz;
      const ang = Math.atan2(cross, dot);
      if (Math.abs(ang) > MAX_TURN) {
        const r = MAX_TURN * Math.sign(ang);
        const nx = hx * Math.cos(r) - hz * Math.sin(r), nz = hx * Math.sin(r) + hz * Math.cos(r);
        dx = nx;
        dz = nz;
      }
    }
    hx = dx;
    hz = dz;
    x += dx * ds;
    z += dz * ds;
    pts.push({ x, z, y: 0 });
    leg += ds;
    if (leg > legLen) {
      side = -side;
      leg = 0;
      legLen = 40 + ((k * 37) % 21);
    }
    if (h > best + 0.5) {
      best = h;
      stall = 0;
    } else if (++stall > 120) break;
  }
  if (pts.length < 12) return null;
  // Höhe des Pfads: folgt dem Fels, steigt oder fällt aber höchstens um die Pfadsteigung je Meter (Einschnitt oder Damm)
  const step = ds * (PATH_GRADE + 0.3);
  pts[0].y = rockHeight(pts[0].x, pts[0].z, seed);
  for (let k = 1; k < pts.length; k++) {
    const t = rockHeight(pts[k].x, pts[k].z, seed);
    pts[k].y = Math.min(pts[k - 1].y + step, Math.max(pts[k - 1].y - step, t));
  }
  return { pts, peak: pk };
}

/**
 * Nächster Pfad an einem Punkt: Abstand zur Mittellinie und Höhe des Pfads dort, oder null, wenn keiner nah ist.
 */
export function pathAt(x: number, z: number, seed: number): { d: number; y: number } | null {
  const idx = pathIndex(seed);
  const list = idx.cells.get(pcell(Math.floor(x / PCELL), Math.floor(z / PCELL)));
  if (!list) return null;
  const s = idx.segs;
  let bd = PATH_EDGE, by = 0, bid = -1;
  for (const id of list) {
    const o = id * 6;
    const ax = s[o], az = s[o + 1], bx = s[o + 3], bz = s[o + 4];
    const vx = bx - ax, vz = bz - az;
    const l2 = vx * vx + vz * vz || 1;
    const t = Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / l2));
    const d = Math.hypot(x - ax - vx * t, z - az - vz * t);
    if (d >= PATH_EDGE) continue;
    const y = s[o + 2] + (s[o + 5] - s[o + 2]) * t;
    if (d < bd) {
      bd = d;
      by = y;
      bid = id;
    }
  }
  if (bid < 0) return null;

  return { d: bd, y: by };
}

/** Gelände an einen Pfad anpassen: ebener Weg in der Mitte, Böschung daneben */
function applyPath(h: number, p: { d: number; y: number } | null): number {
  if (!p) return h;
  return p.y + (h - p.y) * smoothstep(PATH_CORE, PATH_EDGE, p.d);
}

const isletCache = new Map<number, { x: number; z: number; r: number; h: number }[]>();

/** Vier bis sechs Nebeninseln im Meer rund um die Hauptinsel */
export function islets(seed: number): { x: number; z: number; r: number; h: number }[] {
  const hit = isletCache.get(seed);
  if (hit) return hit;
  const r = rng(seed ^ 0x15e7);
  const n = 4 + Math.floor(r() * 3);
  const out: { x: number; z: number; r: number; h: number }[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + r() * 0.8;
    const d = WORLD_SIZE / 2 * (0.84 + r() * 0.06);
    out.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: 70 + r() * 90, h: 0.95 + r() * 0.05 });
  }
  isletCache.set(seed, out);
  return out;
}

/** Stufenhöhe der Anbauterrassen: ein Block, damit man jede Stufe hinaufsteigen kann */
export const TERRACE_STEP = 1;

/** Wie stark an dieser Stelle Terrassen in den Hang gebaut sind (0..1) */
export function terraceAmount(x: number, z: number, seed: number, h = rawHeight(x, z, seed)): number {
  const zone = smoothstep(0.5, 0.62, fbm(x * 0.008 - 50, z * 0.008 + 20, seed + 91, 3));
  const band = smoothstep(5, 8, h) * (1 - smoothstep(26, 32, h));
  return zone * band;
}

export interface Site {
  kind: 'pyramide' | 'ruine';
  x: number;
  z: number;
  /** Höhe des eingeebneten Platzes */
  h: number;
  /** Radius des ebenen Platzes */
  r: number;
  /** Drehung in Vierteldrehungen (0..3) */
  rot: number;
}

const siteCache = new Map<number, Site[]>();

/** Plätze für Stufenpyramiden und Ruinen: flaches, trockenes Tiefland, weit genug auseinander */
export function sites(seed: number): Site[] {
  const hit = siteCache.get(seed);
  if (hit) return hit;
  const r = rng(seed ^ 0x7e3a1e);
  const out: Site[] = [];
  // Auf der grossen Insel mehr Plätze: Pyramiden und Ruinen im Verhältnis zur Fläche
  const want: Site['kind'][] = [];
  for (let k = 0; k < Math.round(3 * AREA_SCALE * 0.75); k++) want.push('pyramide');
  for (let k = 0; k < Math.round(5 * AREA_SCALE * 0.75); k++) want.push('ruine');
  for (const kind of want) {
    for (let t = 0; t < 400; t++) {
      const x = (r() * 2 - 1) * WORLD_SIZE * 0.36;
      const z = (r() * 2 - 1) * WORLD_SIZE * 0.36;
      const h = rawHeight(x, z, seed);
      if (h < 3.5 || h > 16) continue;
      const rad = kind === 'pyramide' ? 22 : 10;
      // Nicht zu steil: Höhenunterschied am Rand des Platzes
      let span = 0;
      for (let a = 0; a < 8; a++) span = Math.max(span, Math.abs(rawHeight(x + Math.cos(a) * rad, z + Math.sin(a) * rad, seed) - h));
      if (span > 5) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + rad + 40)) continue;
      // Auf das Blockraster: ganze Meter für Mitte und Bodenhöhe
      out.push({ kind, x: Math.round(x), z: Math.round(z), h: Math.round(h), r: rad, rot: Math.floor(r() * 4) });
      break;
    }
  }
  siteCache.set(seed, out);
  return out;
}

/** Geländehöhe an einer Weltposition (Mitte der Insel bei 0/0) */
export function heightAt(x: number, z: number, seed: number): number {
  let h = rockHeight(x, z, seed);
  // Terrassen: ebene Stufen mit steilen Böschungen
  const t = terraceAmount(x, z, seed, h);
  if (t > 0) {
    const k = h / TERRACE_STEP;
    const f = k - Math.floor(k);
    const stepped = (Math.floor(k) + smoothstep(0.72, 1, f)) * TERRACE_STEP;
    h = h + (stepped - h) * t;
  }
  h = applyPath(h, pathAt(x, z, seed));
  // Tempelplätze einebnen, mit weichem Übergang
  for (const st of sites(seed)) {
    if (Math.abs(x - st.x) > st.r + 14 || Math.abs(z - st.z) > st.r + 14) continue;
    const d = Math.hypot(x - st.x, z - st.z);
    if (d > st.r + 14) continue;
    const w = 1 - smoothstep(st.r, st.r + 14, d);
    h = h + (st.h - h) * w;
  }
  return h;
}

/**
 * Höhen aller Säulen der Welt (Kantenlänge 1 m, Säulenmitten), schnell: das teure Rauschen läuft nur auf einem
 * 2-m-Raster und wird dazwischen weich verbunden; Felsstufen, Terrassen, Pfade und Tempelplätze kommen danach je
 * Säule dazu, damit ihre Kanten scharf bleiben. Weicht von heightAt höchstens um wenige Zentimeter ab.
 * `terrace` ist die Terrassenstärke je Säule (wie terraceAmount), `path` 2 auf dem Pfad, 1 an seinem Rand.
 */
export function heightField(seed: number, size = WORLD_SIZE): { h: Float32Array; terrace: Float32Array; path: Uint8Array } {
  const half = size / 2;
  const G = 2;
  const n = size / G + 2;
  const rawG = new Float32Array(n * n);
  const mtnG = new Float32Array(n * n);
  const zoneG = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = i * G - half, z = j * G - half;
      const p = rawParts(x, z, seed);
      rawG[j * n + i] = p.h;
      mtnG[j * n + i] = p.m;
      zoneG[j * n + i] = smoothstep(0.5, 0.62, fbm(x * 0.008 - 50, z * 0.008 + 20, seed + 91, 3));
    }
  const out = new Float32Array(size * size);
  const terrace = new Float32Array(size * size);
  const path = new Uint8Array(size * size);
  const st = sites(seed);
  pathIndex(seed);
  for (let j = 0; j < size; j++) {
    const gz = (j + 0.5) / G, j0 = Math.floor(gz), fz = gz - j0;
    for (let i = 0; i < size; i++) {
      const gx = (i + 0.5) / G, i0 = Math.floor(gx), fx = gx - i0;
      const a = j0 * n + i0;
      const lerp = (A: Float32Array) => (A[a] * (1 - fx) + A[a + 1] * fx) * (1 - fz) + (A[a + n] * (1 - fx) + A[a + n + 1] * fx) * fz;
      const x = i + 0.5 - half, z = j + 0.5 - half;
      let h = lerp(rawG);
      const m = lerp(mtnG);
      if (m > STRATA_FROM - 3) h = h - m + strata(m, x, z, seed);
      const t = lerp(zoneG) * smoothstep(5, 8, h) * (1 - smoothstep(26, 32, h));
      terrace[j * size + i] = t;
      if (t > 0) {
        const k = h / TERRACE_STEP;
        const f = k - Math.floor(k);
        h = h + ((Math.floor(k) + smoothstep(0.72, 1, f)) * TERRACE_STEP - h) * t;
      }
      const pa = pathAt(x, z, seed);
      if (pa) {
        h = applyPath(h, pa);
        path[j * size + i] = pa.d < PATH_CORE ? 2 : pa.d < PATH_CORE + 1 ? 1 : 0;
      }
      for (const s of st) {
        if (Math.abs(x - s.x) > s.r + 14 || Math.abs(z - s.z) > s.r + 14) continue;
        const d = Math.hypot(x - s.x, z - s.z);
        if (d > s.r + 14) continue;
        h = h + (s.h - h) * (1 - smoothstep(s.r, s.r + 14, d));
      }
      out[j * size + i] = h;
    }
  }
  fillTraps(out, size);
  return { h: out, terrace, path };
}

/**
 * Höchster Höhenunterschied zwischen zwei Säulen, den man noch hinaufgehen kann: Das glatte Gelände mittelt die
 * Ecken, eine Stufe von 1,8 m wird zu einem Hang von 0,9 m je Meter (gehbar bis 1,0).
 */
export const CLIMB_STEP = 1.8;

/**
 * Kessel ohne Ausweg anheben: Zwischen den Felsstufen können Mulden entstehen, aus denen jede Richtung nur über
 * eine Wand führt. Wer dort hineinfällt, käme nie mehr heraus. Erst wird geprüft, welche Säulen zu Fuss das Meer
 * erreichen (abwärts geht immer, aufwärts höchstens CLIMB_STEP je Säule); die übrigen werden vom Rand her
 * (niedrigste zuerst) gerade so weit angehoben, dass ein Weg hinaus entsteht.
 */
function fillTraps(h: Float32Array, size: number): void {
  const ok = new Uint8Array(size * size);
  const stack: number[] = [];
  for (let k = 0; k < size * size; k++) if (h[k] < WATER_LEVEL + 0.5) { ok[k] = 1; stack.push(k); }
  const nb = (k: number, fn: (n: number) => void) => {
    const i = k % size;
    if (i > 0) fn(k - 1);
    if (i < size - 1) fn(k + 1);
    if (k >= size) fn(k - size);
    if (k < size * (size - 1)) fn(k + size);
  };
  while (stack.length) {
    const k = stack.pop()!;
    nb(k, (n) => {
      if (!ok[n] && h[k] - h[n] <= CLIMB_STEP) {
        ok[n] = 1;
        stack.push(n);
      }
    });
  }
  // Ränder der Kessel: erreichbare Säulen neben unerreichbaren, als Min-Heap nach Höhe
  const heapK: number[] = [], heapH: number[] = [];
  const push = (k: number, v: number) => {
    let c = heapK.length;
    heapK.push(k);
    heapH.push(v);
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (heapH[p] <= v) break;
      heapK[c] = heapK[p]; heapH[c] = heapH[p];
      c = p;
    }
    heapK[c] = k; heapH[c] = v;
  };
  const pop = (): number => {
    const top = heapK[0];
    const lk = heapK.pop()!, lh = heapH.pop()!;
    const n = heapK.length;
    if (n) {
      let c = 0;
      for (;;) {
        let m = c * 2 + 1;
        if (m >= n) break;
        if (m + 1 < n && heapH[m + 1] < heapH[m]) m++;
        if (heapH[m] >= lh) break;
        heapK[c] = heapK[m]; heapH[c] = heapH[m];
        c = m;
      }
      heapK[c] = lk; heapH[c] = lh;
    }
    return top;
  };
  for (let k = 0; k < size * size; k++) {
    if (!ok[k]) continue;
    let edge = false;
    nb(k, (n) => { if (!ok[n]) edge = true; });
    if (edge) push(k, h[k]);
  }
  while (heapK.length) {
    const k = pop();
    nb(k, (n) => {
      if (ok[n]) return;
      ok[n] = 1;
      h[n] = Math.max(h[n], h[k] - CLIMB_STEP + 0.1);
      push(n, h[n]);
    });
  }
}

/** Steigung als Länge des Gradienten (0 = flach, 1 = 45°) */
export function slopeAt(x: number, z: number, seed: number): number {
  const e = 1;
  const dx = heightAt(x + e, z, seed) - heightAt(x - e, z, seed);
  const dz = heightAt(x, z + e, seed) - heightAt(x, z - e, seed);
  return Math.hypot(dx, dz) / (2 * e);
}

export function biomeAt(x: number, z: number, seed: number): Biome {
  const h = heightAt(x, z, seed);
  if (h < WATER_LEVEL) return 'wasser';
  if (h < 1.6) return 'strand';
  if (h > 52) return 'gipfel';
  if (slopeAt(x, z, seed) > 0.85 || h > 34) return 'fels';
  const forest = fbm(x * 0.015 + 100, z * 0.015, seed + 55, 3);
  return forest > 0.52 ? 'wald' : 'wiese';
}

export type NodeKind = 'baum' | 'busch' | 'stein' | 'erz' | 'faser';

export interface ResourceNode {
  id: number;
  kind: NodeKind;
  x: number;
  z: number;
  y: number;
  scale: number;
  rot: number;
}

/** Welche Rohstoffe in welchem Biom wachsen, mit relativer Dichte */
const SPAWN: Record<Biome, Partial<Record<NodeKind, number>>> = {
  wasser: {},
  strand: { baum: 0.12, stein: 0.1, faser: 0.25 },
  wiese: { baum: 0.22, busch: 0.35, stein: 0.12, faser: 0.5 },
  wald: { baum: 1.1, busch: 0.25, faser: 0.3, stein: 0.05 },
  fels: { stein: 0.55, erz: 0.22 },
  gipfel: { stein: 0.3, erz: 0.45 }
};

/** Verteilt Rohstoffknoten per Zufallsraster mit Ausschluss zu dichter Nachbarn */
export function generateNodes(seed: number, attempts = Math.round(36000 * AREA_SCALE)): ResourceNode[] {
  const r = rng(seed ^ 0x5eed);
  const nodes: ResourceNode[] = [];
  const cell = 6;
  const occupied = new Set<string>();
  const half = WORLD_SIZE / 2 - 8;
  for (let i = 0; i < attempts; i++) {
    const x = (r() * 2 - 1) * half;
    const z = (r() * 2 - 1) * half;
    const key = `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    if (occupied.has(key)) continue;
    const biome = biomeAt(x, z, seed);
    // Auf Tempelplätzen wächst nichts
    if (sites(seed).some((st) => Math.hypot(st.x - x, st.z - z) < st.r + 3)) continue;
    // Auf den Bergpfaden auch nicht
    const pa = pathAt(x, z, seed);
    if (pa && pa.d < PATH_CORE + 1.5) continue;
    const table = SPAWN[biome];
    let roll = r() * 1.6;
    for (const [kind, density] of Object.entries(table) as [NodeKind, number][]) {
      roll -= density;
      if (roll < 0) {
        occupied.add(key);
        nodes.push({ id: nodes.length, kind, x, z, y: heightAt(x, z, seed), scale: 0.8 + r() * 0.5, rot: r() * Math.PI * 2 });
        break;
      }
    }
  }
  return nodes;
}

/** Ein sicherer Startpunkt am Strand: trocken, flach, nahe am Wasser */
export function findSpawn(seed: number): { x: number; z: number } {
  for (let a = 0; a < 64; a++) {
    const ang = (a / 64) * Math.PI * 2;
    for (let d = WORLD_SIZE / 2; d > 20; d -= 2) {
      const x = Math.cos(ang) * d;
      const z = Math.sin(ang) * d;
      const h = heightAt(x, z, seed);
      if (h > 1.2 && h < 4 && slopeAt(x, z, seed) < 0.3) return { x, z };
    }
  }
  return { x: 0, z: 0 };
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
