// Gestalten der Tiere und der Spielfigur: Teile aus Kästen (Modellmeter, +z = vorne, y = oben, Ruhepose).
// Alle Gestalten sind eigene Entwürfe. voxel.ts baut daraus feine Würfel (1/16 m) und bewegt die Teile.
// Hilfen: bx = Kasten (Grösse, Mitte), tb = verjüngter Kasten, vb = Kasten in Würfeln (Ecken), eyes/teeth/claws = Details.
import type { SpeciesId } from '../logic/creatures.ts';
import type { Bx, Pat, PartSpec, Role, Spec, Taper, V3 } from './voxel.ts';

const S = 1 / 16;

export const bx = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, f?: 'glow' | 'eye'): Bx => ({ s: [w, h, d], p: [x, y, z], c, glow: f === 'glow', eye: f === 'eye' });
/** Linkes und rechtes Exemplar eines Kastens (x und -x) */
const pair = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, f?: 'glow' | 'eye'): Bx[] => [bx(w, h, d, x, y, z, c, f), bx(w, h, d, -x, y, z, c, f)];
/** Kasten mit Mustern */
const pb = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, ...pt: Pat[]): Bx => ({ ...bx(w, h, d, x, y, z, c), pt });
/** Verjüngter Kasten: entlang Achse a von Anteil u0 auf u1 (Breite) und v0 auf v1 (Höhe bzw. Tiefe), sy = Absenkung am Ende */
const tb = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, tp: Taper, ...pt: Pat[]): Bx => ({ ...bx(w, h, d, x, y, z, c), tp, pt: pt.length ? pt : undefined });
/** Nach vorne (+z) verjüngt */
const tz = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, u1: number, v1 = u1, sy = 0, ...pt: Pat[]): Bx => tb(w, h, d, x, y, z, c, { a: 2, u0: 1, u1, v0: 1, v1, sy }, ...pt);
/** Nach hinten (-z) verjüngt */
const tzb = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, u0: number, v0 = u0, sy = 0, ...pt: Pat[]): Bx => tb(w, h, d, x, y, z, c, { a: 2, u0, u1: 1, v0, v1: 1, sy: -sy }, ...pt);
/** Nach unten verjüngt (Beine) */
const ty = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, u0: number, v0 = u0, ...pt: Pat[]): Bx => tb(w, h, d, x, y, z, c, { a: 1, u0, u1: 1, v0, v1: 1 }, ...pt);
/** Kasten in Würfeln: Ecken (x0..x1, y0..y1, z0..z1) in ganzen Würfeln */
const vb = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number, f?: 'glow' | 'eye'): Bx => ({ ...bx((x1 - x0) * S, (y1 - y0) * S, (z1 - z0) * S, ((x0 + x1) / 2) * S, ((y0 + y1) / 2) * S, ((z0 + z1) / 2) * S, c, f), hard: true });
/** Spiegelt Kästen an x = 0 (das Original bleibt) */
const mir = (bs: Bx[]): Bx[] => bs.flatMap((b) => [b, { ...b, p: [-b.p[0], b.p[1], b.p[2]] as V3 }]);
/** Auf die Mitte eines Würfels runden */
const vc = (x: number) => (Math.floor(x / S) + 0.5) * S;
const hard = (b: Bx): Bx => ({ ...b, hard: true });

/**
 * Augen an beiden Kopfseiten: x = Aussenfläche des Kopfes, n = Grösse in Würfeln. Iris mit Pupille und Glanzpunkt,
 * auf Wunsch mit weissem Rand; bei leuchtenden Augen kommt nachts eine dünne Leuchtschicht davor.
 */
function eyes(x: number, y: number, z: number, iris: number, n = 2, o: { white?: boolean; glow?: number; slit?: boolean; front?: boolean; lid?: number } = {}): Bx[] {
  const out: Bx[] = [];
  const xi = Math.floor(x / S);
  const yc = Math.round(y / S);
  const zc = Math.round(z / S);
  const h = Math.floor(n / 2);
  const y0 = yc - h, z0 = zc - h;
  if (o.front) {
    // Nach vorne blickende Augen (Spielfigur, Kondor …): x = Abstand von der Mitte, z = Vorderfläche
    const zi = zc;
    const x0 = Math.round(x / S);
    if (o.white) out.push(vb(x0 - 1, x0 + n, y0, y0 + n, zi - 1, zi, WHITE));
    out.push(vb(x0, x0 + n - 1 || x0 + 1, y0, y0 + n, zi - 1, zi, iris));
    out.push(vb(x0, x0 + 1, y0, y0 + Math.max(1, n - 1), zi - 1, zi, DARK));
    return mir(out);
  }
  if (o.white) out.push(vb(xi, xi + 1, y0, y0 + n, z0 - 1, z0 + n + 1, WHITE));
  out.push(vb(xi, xi + 1, y0, y0 + n, z0, z0 + n, iris));
  if (o.slit) out.push(vb(xi, xi + 1, y0, y0 + n, z0 + h, z0 + h + 1, DARK));
  else out.push(vb(xi, xi + 1, y0, y0 + Math.max(1, n - 1), z0 + Math.max(0, h - 1), z0 + Math.max(1, h), DARK));
  if (n >= 2) out.push(vb(xi, xi + 1, y0 + n - 1, y0 + n, z0 + n - 1, z0 + n, 0xffffff));
  // Lid / Braue darüber
  if (o.lid !== undefined) out.push(vb(xi, xi + 2, y0 + n, y0 + n + 1, z0 - 1, z0 + n + 1, o.lid));
  if (o.glow) out.push({ ...bx(0.02, n * S, n * S, (xi + 1) * S + 0.012, (y0 + n / 2) * S, (z0 + n / 2) * S, o.glow, 'eye') });
  return mir(out);
}

/** Zahnreihe: Zähne als einzelne Würfel im Wechsel entlang z (beide Seiten) und vorne; down = Oberkiefer */
function teeth(x: number, y: number, z0: number, z1: number, down = true, c = WHITE, len = 1): Bx[] {
  const out: Bx[] = [];
  const xi = Math.round(x / S);
  const yi = Math.round(y / S);
  const a = Math.round(z0 / S), b = Math.round(z1 / S);
  for (let k = a; k < b; k += 2) out.push(vb(xi - 1, xi, down ? yi - len : yi, down ? yi : yi + len, k, k + 1, c));
  const front = mir(out);
  for (let i = -xi + 1; i < xi - 1; i += 2) front.push(vb(i, i + 1, down ? yi - len : yi, down ? yi : yi + len, b - 1, b, c));
  return front;
}

/** Krallen oder Zehen nach vorne: n Stück auf Breite w, Spitze bei z, je len Würfel lang */
function claws(x: number, y: number, z: number, w: number, n: number, c = CLAW, len = 2, h = 1): Bx[] {
  const out: Bx[] = [];
  const xi = Math.round(x / S), yi = Math.round(y / S), zi = Math.round(z / S);
  const wi = Math.round(w / S);
  for (let t = 0; t < n; t++) {
    const cx = n === 1 ? xi : Math.round(xi - wi / 2 + (t * (wi - 1)) / (n - 1));
    out.push(vb(cx, cx + 1, yi, yi + h, zi - len, zi, c));
  }
  return out;
}

const P = (n: string, at: V3, role: Role, b: (Bx | Bx[])[], o: Partial<PartSpec> = {}): PartSpec => ({ n, at, role, b: b.flat(), ...o });

/**
 * Beinpaar aus Oberschenkel (leg, Drehpunkt an der Hüfte) und Unterschenkel mit Fuss (shin, Drehpunkt am Knie).
 * up/low bekommen den Abstand x von der Mitte (mit Vorzeichen) und bauen die Kästen.
 */
function legs2(name: string, x: number, top: number, z: number, knee: V3, up: (sx: number) => Bx[], low: (sx: number) => Bx[], o: Partial<PartSpec> = {}, parent?: string): PartSpec[] {
  const out: PartSpec[] = [];
  for (const s of [1, -1]) {
    const side = s > 0 ? 'L' : 'R';
    out.push(P(`${name}${side}`, [s * x, top, z], 'leg', up(s * x), { ...o, parent }));
    out.push(P(`${name}${side}_shin`, [s * Math.abs(knee[0] || x), knee[1], knee[2]], 'shin', low(s * x), { front: o.front, parent: `${name}${side}` }));
  }
  return out;
}

function wings(x: number, y: number, z: number, inner: (s: number) => Bx[], tipAt: number, tip: (s: number) => Bx[]): PartSpec[] {
  const out: PartSpec[] = [];
  for (const s of [1, -1]) {
    const side = s > 0 ? 'L' : 'R';
    out.push(P(`wing${side}`, [s * x, y, z], 'wing', inner(s), { parent: 'body' }));
    out.push(P(`tip${side}`, [s * tipAt, y, z], 'wingtip', tip(s), { parent: `wing${side}` }));
  }
  return out;
}

/** Ohrenpaar als eigene Teile (zucken beim Stehen) */
function ears(x: number, y: number, z: number, b: (sx: number) => Bx[], parent = 'head'): PartSpec[] {
  return [1, -1].map((s) => P(`ear${s > 0 ? 'L' : 'R'}`, [s * x, y, z], 'ear', b(s * x), { parent }));
}

const BONE = 0xe8e0c8;
const WHITE = 0xf0ece0;
const DARK = 0x141414;
const CLAW = 0x2a2420;
const HORN = 0xd8ccae;

/** Kasten in Würfeln für eine Körperseite: s = +1 links, -1 rechts; a..b = Abstand von der Mitte in Würfeln */
const vs = (s: number, a: number, b: number, y0: number, y1: number, z0: number, z1: number, c: number): Bx => (s > 0 ? vb(a, b, y0, y1, z0, z1, c) : vb(-b, -a, y0, y1, z0, z1, c));

/** Gebogenes Horn aus Würfeln: startet bei (x, y, z), dreht sich um (yc, zc) nach oben und hinten */
function curlHorn(x: number, y: number, z: number, yc: number, zc: number, turns: number, w0: number, w1: number, out: number, c: number, c2: number): Bx[] {
  const r0 = Math.hypot(y - yc, z - zc);
  const a0 = Math.atan2(y - yc, z - zc);
  const n = Math.ceil(turns * 9);
  const res: Bx[] = [];
  for (let t = 0; t <= n; t++) {
    const f = t / n;
    const a = a0 + f * turns * Math.PI * 2;
    const r = r0 * (1 - f * 0.45);
    const w = w0 + (w1 - w0) * f;
    res.push(bx(w, w, w, x + out * f, yc + Math.sin(a) * r, zc + Math.cos(a) * r, t % 2 ? c : c2));
  }
  return res;
}

export const SPECS: Record<SpeciesId | 'spieler', () => Spec> = {
  spieler: () => {
    const tunic = 0x9a6a3a, tunic2 = 0x7a522c, skin = 0xc8946a, skin2 = 0xb07a58, hair = 0x2a1a10;
    const pants = 0x5b4a36, boot = 0x3a2a1c, sole = 0x1e1610, leather = 0x3a2616, gold = 0xd8b040, teal = 0x2c7a7a, red = 0xb83a2a;
    const strap: Bx[] = [];
    // Schultergurt quer über Brust und Rücken
    for (let t = 0; t < 9; t++) strap.push(vb(3 - t, 4 - t, 23 - t, 25 - t, 3, 4, leather), vb(3 - t, 4 - t, 23 - t, 25 - t, -3, -2, leather));
    return {
      anims: ['stehen', 'gehen', 'rennen', 'sprung', 'schwimmen', 'reiten', 'schlag'],
      mouth: [0, 1.8, 0.3],
      biped: true,
      fur: 0,
      parts: [
        ...[1, -1].flatMap((s) => {
          const side = s > 0 ? 'L' : 'R';
          return [
            P(`leg${side}`, [s * 0.125, 0.875, 0], 'leg', [vs(s, 0, 4, 8, 14, -2, 2, pants), vs(s, 0, 4, 12, 14, -2, 2, tunic2), vs(s, 3, 4, 9, 13, -1, 1, 0x4a3c2c)]),
            P(`leg${side}_shin`, [s * 0.125, 0.5, 0], 'shin', [
              vs(s, 0, 4, 5, 8, -2, 2, pants), vs(s, 1, 3, 6, 8, 2, 3, 0x6e5a40),
              vs(s, 0, 4, 1, 5, -2, 3, boot), vs(s, 0, 4, 4, 5, -2, 3, 0x4a3624), vs(s, 0, 4, 0, 1, -2, 4, sole), vs(s, 0, 4, 1, 2, 3, 4, boot),
              vs(s, 1, 3, 3, 4, 2, 3, 0xc8b48a)
            ], { parent: `leg${side}` })
          ];
        }),
        P('body', [0, 0.875, 0], 'body', [
          vb(-4, 4, 14, 25, -2, 3, tunic), pb(0.5, 0.125, 0.3125, 0, 0.9375, 0.03125, teal, { k: 'ringe', c: gold, f: 0.125, a: 0 }),
          vb(-4, 4, 16, 17, -2, 3, leather), vb(-1, 1, 16, 17, 3, 4, gold), vb(3, 5, 13, 16, 0, 2, 0x5a3a20), vb(4, 5, 15, 16, 0, 2, gold),
          vb(-4, 4, 24, 25, -2, 3, teal), vb(-1, 1, 22, 25, 2, 3, skin), vb(-2, 2, 25, 26, -1, 2, skin),
          ...strap,
          // Schlafrolle auf dem Rücken mit Riemen
          vb(-4, 4, 20, 23, -5, -2, 0x8a6a4a), vb(-3, -2, 19, 24, -6, -2, leather), vb(2, 3, 19, 24, -6, -2, leather), vb(-4, 4, 20, 23, -5, -4, 0x7a5a3a)
        ]),
        P('head', [0, 1.625, 0], 'head', [
          vb(-4, 4, 26, 33, -3, 4, skin),
          // Gesicht: Augen mit Weiss und Iris, Brauen, Nase, Mund, Kriegsbemalung
          vb(1, 3, 29, 31, 3, 4, WHITE), vb(-3, -1, 29, 31, 3, 4, WHITE), vb(1, 2, 29, 31, 3, 4, 0x2a1a10), vb(-2, -1, 29, 31, 3, 4, 0x2a1a10),
          vb(1, 3, 31, 32, 3, 4, hair), vb(-3, -1, 31, 32, 3, 4, hair), vb(-1, 1, 28, 30, 4, 5, skin2), vb(-1, 1, 27, 28, 3, 4, 0x8a4a3a),
          vb(3, 4, 28, 29, 3, 4, red), vb(-4, -3, 28, 29, 3, 4, red), vb(3, 4, 27, 28, 3, 4, teal), vb(-4, -3, 27, 28, 3, 4, teal),
          // Ohren
          vb(4, 5, 28, 31, -1, 1, skin2), vb(-5, -4, 28, 31, -1, 1, skin2),
          // Haare: Scheitel, Hinterkopf, Seiten, Stirnfransen
          vb(-4, 4, 33, 34, -4, 4, hair), vb(-4, 4, 27, 33, -4, -3, hair), vb(4, 5, 30, 34, -4, -1, hair), vb(-5, -4, 30, 34, -4, -1, hair),
          vb(-4, 4, 32, 34, 3, 5, hair), vb(-3, -2, 31, 32, 4, 5, hair), vb(0, 1, 31, 32, 4, 5, hair), vb(2, 3, 31, 32, 4, 5, hair),
          vb(-4, 4, 28, 30, -5, -4, hair), vb(-1, 1, 25, 28, -5, -4, hair),
          // Stirnband mit Muster und Feder
          { ...pb(0.5625, 0.0625, 0.5, 0, 1.96875, 0.0625, red, { k: 'ringe', c: gold, f: 0.125, a: 0 }), hard: true },
          vb(-5, -4, 32, 38, -3, -2, 0xe8e0c0), vb(-5, -4, 36, 38, -3, -2, red), vb(-5, -4, 38, 39, -3, -2, 0x1a1a1a)
        ], { parent: 'body' }),
        ...[1, -1].flatMap((s) => {
          const side = s > 0 ? 'L' : 'R';
          return [
            P(`arm${side}`, [s * 0.34, 1.5, 0], 'arm', [vs(s, 4, 7, 19, 25, -1, 2, tunic), vs(s, 4, 7, 23, 25, -1, 2, teal), vs(s, 4, 7, 19, 20, -1, 2, tunic2)], { parent: 'body' }),
            P(`hand${side}`, [s * 0.34, 1.1875, 0], 'hand', [
              vs(s, 4, 7, 14, 19, -1, 2, skin), vs(s, 4, 7, 15, 18, -1, 2, leather), vs(s, 4, 7, 16, 17, -1, 2, gold),
              vs(s, 4, 7, 12, 14, -1, 2, skin), vs(s, 4, 7, 11, 12, 0, 2, skin2), vs(s, 4, 5, 12, 14, 2, 3, skin2)
            ], { parent: `arm${side}` })
          ];
        })
      ]
    };
  },
  moosbock: () => {
    const fur = 0x7a6a48, fur2 = 0x5e5036, belly = 0xa89a76, moss = 0x4f7a37, moss2 = 0x6a9a44, hoof = 0x2a2018;
    const flowers: Bx[] = [[0.2, 0.3, 0xe0c040], [-0.25, -0.35, 0xd05a8a], [0.1, -0.6, 0xf0f0e0], [-0.15, 0.15, 0xe0c040], [0.3, -0.15, 0xf0f0e0]].map(([x, z, c]) => hard(bx(S, S * 2, S, vc(x), 1.78, vc(z), c)));
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 1.66, 1.6],
      seat: { part: 'body', at: [0, 1.79, -0.05], w: 0.9 },
      fur: 0.18,
      parts: [
        ...legs2('legF', 0.3, 0.95, 0.55, [0.3, 0.55, 0.58], (x) => [ty(0.26, 0.5, 0.28, x, 0.78, 0.55, fur, 0.75, 0.8)], (x) => [
          bx(0.18, 0.42, 0.2, x, 0.34, 0.58, fur2), pb(0.24, 0.12, 0.24, x, 0.17, 0.58, 0x9a8a68, { k: 'sprenkel', c: fur2, d: 0.4 }), bx(0.22, 0.1, 0.26, x, 0.05, 0.6, hoof)
        ], { front: true }),
        ...legs2('legB', 0.3, 0.98, -0.55, [0.3, 0.55, -0.6], (x) => [ty(0.3, 0.55, 0.36, x, 0.75, -0.55, fur, 0.7, 0.7)], (x) => [
          bx(0.18, 0.42, 0.2, x, 0.34, -0.62, fur2), pb(0.24, 0.12, 0.24, x, 0.17, -0.62, 0x9a8a68, { k: 'sprenkel', c: fur2, d: 0.4 }), bx(0.22, 0.1, 0.26, x, 0.05, -0.6, hoof)
        ]),
        P('body', [0, 1.2, 0], 'body', [
          tb(0.9, 0.78, 1.6, 0, 1.25, 0, fur, { a: 2, u0: 0.85, u1: 1, v0: 0.85, v1: 1 }, { k: 'bauch', c: belly, f: 0.28 }, { k: 'sprenkel', c: fur2, d: 0.12 }),
          pb(0.84, 0.25, 0.7, 0, 1.25, 0.55, fur2, { k: 'sprenkel', c: fur, d: 0.3 }),
          // Moosdecke auf dem Rücken mit Blüten
          pb(0.8, 0.12, 1.3, 0, 1.68, -0.05, moss, { k: 'flecken', c: moss2, f: 0.125, d: 0.35 }), bx(0.6, 0.08, 0.9, 0, 1.76, -0.05, moss2),
          ...flowers,
          // Brustmähne und kurzer Schwanz
          pb(0.6, 0.35, 0.16, 0, 1.0, 0.82, 0xb8aa86, { k: 'sprenkel', c: belly, d: 0.4 }),
          tzb(0.18, 0.24, 0.2, 0, 1.52, -0.88, fur2, 0.6), bx(0.12, 0.12, 0.1, 0, 1.58, -0.98, 0xe8e0c8)
        ]),
        P('head', [0, 1.5, 0.8], 'head', [
          tz(0.38, 0.5, 0.38, 0, 1.55, 0.88, fur, 0.85, 0.9, 0.1, { k: 'bauch', c: belly, f: 0.3 }),
          tz(0.42, 0.4, 0.6, 0, 1.76, 1.17, fur, 0.7, 0.75, -0.1, { k: 'sprenkel', c: fur2, d: 0.2 }),
          bx(0.26, 0.2, 0.12, 0, 1.64, 1.48, 0x4a3c2a), pair(S, S, S, vc(0.07), vc(1.7), vc(1.53), 0x141008),
          // Bart
          bx(0.14, 0.22, 0.12, 0, 1.44, 1.32, 0xb8aa86), bx(0.08, 0.1, 0.08, 0, 1.3, 1.32, 0xb8aa86),
          ...eyes(0.205, 1.83, 1.17, 0xd8a030, 2, { slit: true }),
          // Gewundene Hörner mit Ringen
          ...mir(curlHorn(0.14, 2.0, 1.02, 2.12, 0.82, 0.85, 0.15, 0.07, 0.16, BONE, HORN))
        ], { parent: 'body' }),
        ...ears(0.22, 1.86, 0.98, (x) => [bx(0.16, 0.08, 0.1, x + Math.sign(x) * 0.07, 1.86, 0.98, fur2), bx(0.08, 0.05, 0.05, x + Math.sign(x) * 0.08, 1.86, 1.01, 0xc08a70)])
      ]
    };
  },
  trex: () => {
    const c = 0x6e7446, d = 0x41472a, belly = 0xb0a676, cl = 0x30281c;
    const scutes: Bx[] = [];
    for (let z = -1.3; z <= 1.2; z += 0.25) scutes.push(hard(bx(S * 2, S * 2, S * (Math.round(z * 4) % 2 ? 2 : 3), 0, vc(4.12), vc(z), d)));
    const tailScutes = (z0: number, z1: number, y: number): Bx[] => {
      const r: Bx[] = [];
      for (let z = z0; z <= z1; z += 0.3) r.push(hard(bx(S * 2, S * 2, S * 2, 0, vc(y), vc(z), d)));
      return r;
    };
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 3.9, 3.6],
      biped: true,
      seat: { part: 'body', at: [0, 4.07, 0.5], w: 1.5 },
      fur: 0.06,
      parts: [
        ...legs2('leg', 0.55, 2.9, -0.3, [0.58, 1.6, -0.4], (x) => [
          ty(0.75, 1.55, 1.15, x, 2.25, -0.3, c, 0.7, 0.65, { k: 'streifen', c: d, f: 0.5, d: 0.3, a: 1 }),
          bx(0.3, 0.3, 0.6, x + Math.sign(x) * 0.25, 2.65, -0.3, c)
        ], (x) => [
          ty(0.48, 1.05, 0.55, x, 1.1, -0.5, c, 0.8, 0.8, { k: 'schuppen', c: d, f: 0.125 }),
          bx(0.38, 0.6, 0.42, x, 0.42, -0.36, c),
          bx(0.62, 0.22, 0.62, x, 0.11, -0.12, 0x56583a),
          ...[-0.2, 0, 0.2].flatMap((o) => [bx(0.15, 0.16, 0.42, x + o, 0.08, 0.36, c), ...claws(x + o, 0, 0.66, 0.0625, 1, cl, 2, 2)]),
          vb(Math.round(x / S) - 1, Math.round(x / S) + 1, 3, 5, -9, -7, cl)
        ]),
        P('body', [0, 3.0, 0], 'body', [
          tb(1.5, 1.8, 3.1, 0, 3.2, 0, c, { a: 2, u0: 0.75, u1: 1, v0: 0.85, v1: 1 }, { k: 'bauch', c: belly, f: 0.26 }, { k: 'streifen', c: d, f: 0.55, d: 0.3, lo: 0.62 }, { k: 'sprenkel', c: d, d: 0.06 }),
          pb(1.2, 0.5, 1.4, 0, 2.4, 0.55, belly, { k: 'streifen', c: 0xa09868, f: 0.1875, d: 0.3, a: 2 }),
          ...scutes
        ]),
        P('head', [0, 3.7, 1.4], 'head', [
          tz(1.05, 1.2, 1.0, 0, 3.85, 1.75, c, 0.9, 0.9, 0.15, { k: 'bauch', c: belly, f: 0.3 }, { k: 'streifen', c: d, f: 0.4, d: 0.3, lo: 0.65 }),
          tz(1.15, 1.05, 1.95, 0, 4.4, 2.6, c, 0.72, 0.62, -0.1, { k: 'schuppen', c: 0x62683e, f: 0.125 }, { k: 'ruecken', c: d, f: 0.18 }),
          // Brauenwülste mit Hörnchen, Nasenlöcher, Schnauzenkante
          ...pair(0.2, 0.14, 0.55, 0.4, 4.95, 2.25, d).map(hard), ...pair(0.14, 0.14, 0.18, 0.38, 5.07, 2.12, 0x5a4a30).map(hard),
          ...pair(S * 2, S, S * 2, vc(0.18), vc(4.6), vc(3.52), 0x140e08),
          bx(0.5, S, 1.0, 0, vc(4.72), 2.9, d),
          ...eyes(0.5, 4.62, 2.2, 0xe8a020, 3, { slit: true, lid: d }),
          ...teeth(0.36, 3.97, 2.0, 3.5, true, WHITE, 2),
          bx(0.7, 0.06, 1.2, 0, 3.98, 2.8, 0x6a3030)
        ], { parent: 'body' }),
        P('jaw', [0, 3.9, 1.9], 'jaw', [
          tz(0.95, 0.42, 1.65, 0, 3.68, 2.7, 0x56583a, 0.72, 0.8, 0, { k: 'bauch', c: belly, f: 0.5 }),
          bx(0.5, 0.06, 1.0, 0, 3.9, 2.6, 0xa04848),
          ...teeth(0.3, 3.88, 2.2, 3.45, false, WHITE, 2)
        ], { parent: 'head' }),
        ...[1, -1].flatMap((s) => [
          P(s > 0 ? 'armL' : 'armR', [s * 0.62, 2.95, 1.25], 'arm', [ty(0.2, 0.42, 0.22, s * 0.64, 2.75, 1.3, c, 0.8)], { parent: 'body' }),
          P(s > 0 ? 'handL' : 'handR', [s * 0.64, 2.56, 1.3], 'hand', [bx(0.14, 0.3, 0.16, s * 0.64, 2.44, 1.38, c), ...claws(s * 0.64, 2.25, 1.5, 0.125, 2, cl, 2, 2)], { parent: s > 0 ? 'armL' : 'armR' })
        ]),
        P('tail1', [0, 3.4, -1.5], 'tail', [
          tzb(1.1, 1.1, 2.3, 0, 3.4, -2.6, c, 0.6, 0.6, 0, { k: 'bauch', c: belly, f: 0.25 }, { k: 'streifen', c: d, f: 0.55, d: 0.32, lo: 0.6 }),
          ...tailScutes(-3.5, -1.6, 3.98)
        ], { parent: 'body', i: 0 }),
        P('tail2', [0, 3.35, -3.7], 'tail', [
          tzb(0.66, 0.66, 2.7, 0, 3.32, -5.0, c, 0.22, 0.28, 0.15, { k: 'bauch', c: belly, f: 0.25 }, { k: 'streifen', c: d, f: 0.45, d: 0.35, lo: 0.5 }),
          ...tailScutes(-4.6, -3.8, 3.68)
        ], { parent: 'tail1', i: 1 })
      ]
    };
  },
  raptor: () => {
    const c = 0xa8673a, d = 0x5a3018, fea = 0xd0602a, belly = 0xe0c090, cl = 0x201810;
    const crest: Bx[] = [];
    for (let z = -0.4; z <= 0.4; z += 0.125) crest.push(hard(bx(S, S * (2 + (Math.round(z * 8) % 2)), S * 2, 0, vc(1.33), vc(z), fea)));
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 1.42, 1.2],
      biped: true,
      seat: { part: 'body', at: [0, 1.32, 0], w: 0.5 },
      fur: 0.1,
      parts: [
        ...legs2('leg', 0.18, 1.0, -0.1, [0.19, 0.62, -0.12], (x) => [
          ty(0.24, 0.48, 0.36, x, 0.8, -0.08, c, 0.7, 0.75, { k: 'streifen', c: d, f: 0.1875, d: 0.35, a: 1 }),
          pb(0.26, 0.12, 0.3, x, 0.98, -0.08, fea, { k: 'sprenkel', c: c, d: 0.3 })
        ], (x) => [
          bx(0.12, 0.38, 0.13, x, 0.42, -0.14, 0x8a5530), bx(0.1, 0.24, 0.11, x, 0.15, -0.05, 0x7a4a28),
          bx(0.16, 0.06, 0.3, x, 0.03, 0.04, 0x5a3a20), ...claws(x, 0, 0.2, 0.125, 2, cl, 2, 1),
          // Sichelkralle, hochgeklappt
          vb(Math.floor(x / S), Math.floor(x / S) + 1, 1, 3, 1, 2, cl), vb(Math.floor(x / S), Math.floor(x / S) + 1, 3, 4, 2, 4, cl)
        ]),
        P('body', [0, 1.0, 0], 'body', [
          tb(0.46, 0.52, 1.05, 0, 1.05, 0, c, { a: 2, u0: 0.75, u1: 0.95, v0: 0.8, v1: 1 }, { k: 'bauch', c: belly, f: 0.3 }, { k: 'streifen', c: d, f: 0.1875, d: 0.4, lo: 0.55 }),
          ...crest
        ]),
        P('head', [0, 1.2, 0.45], 'head', [
          tz(0.24, 0.4, 0.3, 0, 1.36, 0.58, c, 0.85, 0.9, 0.05, { k: 'bauch', c: belly, f: 0.35 }, { k: 'streifen', c: d, f: 0.125, d: 0.4, lo: 0.6, a: 1 }),
          tz(0.3, 0.28, 0.55, 0, 1.56, 0.92, c, 0.6, 0.55, -0.05, { k: 'ruecken', c: d, f: 0.25 }),
          ...pair(S, S, S, vc(0.05), vc(1.6), vc(1.16), 0x140c06),
          ...eyes(0.13, 1.63, 0.83, 0xf0d020, 2, { slit: true }),
          ...teeth(0.12, 1.43, 0.8, 1.2, true, WHITE, 1),
          // Federkamm am Hinterkopf
          ...[0, 1, 2, 3].map((k) => hard(bx(S, S * (4 - k), S, 0, vc(1.72 + (4 - k) * S * 0.5), vc(0.72 - k * S), k % 2 ? fea : 0xe8803a)))
        ], { parent: 'body' }),
        P('jaw', [0, 1.45, 0.7], 'jaw', [tz(0.24, 0.09, 0.42, 0, 1.39, 0.94, 0x8a5530, 0.6, 1), ...teeth(0.1, 1.43, 0.8, 1.14, false, WHITE, 1)], { parent: 'head' }),
        ...[1, -1].flatMap((s) => [
          P(s > 0 ? 'armL' : 'armR', [s * 0.2, 1.05, 0.4], 'arm', [ty(0.08, 0.2, 0.1, s * 0.21, 0.96, 0.46, c, 0.8), bx(S, 0.22, 0.24, s * (0.25 + S / 2), 0.95, 0.4, fea)], { parent: 'body' }),
          P(s > 0 ? 'handL' : 'handR', [s * 0.21, 0.86, 0.47], 'hand', [bx(0.07, 0.14, 0.08, s * 0.21, 0.8, 0.5, c), bx(S, 0.16, 0.2, s * (0.25 + S / 2), 0.8, 0.42, 0xb84a20), ...claws(s * 0.21, 0.72, 0.56, 0.0625, 2, cl, 1, 1)], { parent: s > 0 ? 'armL' : 'armR' })
        ]),
        P('tail1', [0, 1.1, -0.5], 'tail', [tzb(0.32, 0.32, 0.85, 0, 1.12, -0.92, c, 0.6, 0.6, 0, { k: 'streifen', c: d, f: 0.1875, d: 0.4, lo: 0.4 }, { k: 'bauch', c: belly, f: 0.25 })], { parent: 'body', i: 0 }),
        P('tail2', [0, 1.12, -1.3], 'tail', [
          tzb(0.18, 0.18, 0.95, 0, 1.14, -1.78, c, 0.45, 0.5, 0, { k: 'ringe', c: d, f: 0.125 }),
          // Federfächer am Schwanzende
          ...mir([bx(0.12, S, 0.45, 0.1, vc(1.14), -2.0, fea), bx(0.08, S, 0.2, 0.18, vc(1.14), -2.1, 0xe8803a)]), bx(0.1, 0.1, 0.25, 0, 1.14, -2.32, fea)
        ], { parent: 'tail1', i: 1 })
      ]
    };
  },
  stelzhuhn: () => {
    const c = 0xd9b27a, c2 = 0xc09a62, br = 0x8c5a3c, leg = 0xe0a030;
    return {
      anims: ['stehen', 'gehen', 'rennen'],
      mouth: [0, 2.08, 0.7],
      biped: true,
      fur: 0.1,
      parts: [
        ...legs2('leg', 0.14, 1.15, 0, [0.14, 0.62, 0.02], (x) => [pb(0.16, 0.6, 0.18, x, 0.88, 0, c2, { k: 'sprenkel', c: c, d: 0.4 })], (x) => [
          bx(0.07, 0.6, 0.07, x, 0.32, 0.02, leg), pb(0.08, 0.08, 0.08, x, 0.55, 0.02, leg, { k: 'ringe', c: 0xc08020, f: 0.0625, a: 1 }),
          ...claws(x, 0, 0.28, 0.1875, 3, leg, 4, 1), vb(Math.floor(x / S), Math.floor(x / S) + 1, 0, 1, -3, 0, leg), ...claws(x, 0, 0.3, 0.1875, 3, 0x3a2a1a, 1, 1)
        ]),
        P('body', [0, 1.4, 0], 'body', [
          tb(0.55, 0.52, 0.82, 0, 1.4, 0, c, { a: 2, u0: 0.8, u1: 0.9, v0: 0.85, v1: 1 }, { k: 'bauch', c: 0xe8d0a0, f: 0.3 }, { k: 'schuppen', c: c2, f: 0.0625, lo: 0.5 }),
          // Schwanzfedern in Stufen, aufgefächert
          bx(0.32, 0.42, 0.12, 0, 1.68, -0.46, br), bx(0.24, 0.3, 0.12, 0, 1.9, -0.52, 0x6a4028), bx(0.14, 0.2, 0.1, 0, 2.08, -0.56, 0x2c6a5a),
          ...mir([bx(0.08, 0.3, 0.1, 0.16, 1.82, -0.52, 0x2c6a5a)])
        ]),
        ...[1, -1].map((s) => P(s > 0 ? 'wingL' : 'wingR', [s * 0.28, 1.55, 0.1], 'wing', [pb(0.06, 0.34, 0.62, s * 0.3, 1.42, 0, c2, { k: 'streifen', c: br, f: 0.125, d: 0.35, a: 2, lo: 0, hi: 0.4 }), bx(0.06, 0.12, 0.24, s * 0.3, 1.3, -0.3, br)], { parent: 'body' })),
        P('head', [0, 1.55, 0.3], 'head', [
          pb(0.16, 0.5, 0.16, 0, 1.8, 0.32, c, { k: 'ringe', c: 0xe8d0a0, f: 0.0625, a: 1 }),
          tz(0.26, 0.26, 0.3, 0, 2.12, 0.38, c, 0.85),
          tz(0.12, 0.08, 0.2, 0, 2.08, 0.62, leg, 0.5, 0.6, -0.03),
          // Kamm und Kehllappen
          ...[0, 1, 2].map((k) => vb(-1, 1, 36 + (k % 2), 38 + (k % 2) + (k === 1 ? 1 : 0), 4 + k * 2, 6 + k * 2, 0xc83a2a)),
          vb(-1, 1, 30, 32, 8, 10, 0xc83a2a),
          ...eyes(0.13, 2.15, 0.43, 0x2a1a10, 1, { white: true })
        ], { parent: 'body' })
      ]
    };
  },
  grathund: () => {
    const c = 0x4a4f5c, d = 0x2e3139, l = 0x6a7080, sp = 0x9aa4b4;
    const spines: Bx[] = [];
    for (let z = -0.5; z <= 0.5; z += 0.125) spines.push(hard(bx(S * 2, S * (2 + ((Math.round(z * 8) + 8) % 3)), S, 0, vc(1.2 + S * ((Math.round(z * 8) + 8) % 3) * 0.5), vc(z), sp)));
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 1.02, 1.35],
      glowEyes: true,
      fur: 0.2,
      parts: [
        ...legs2('legF', 0.2, 0.72, 0.45, [0.2, 0.4, 0.47], (x) => [ty(0.18, 0.36, 0.2, x, 0.56, 0.45, c, 0.8)], (x) => [bx(0.13, 0.36, 0.14, x, 0.2, 0.48, d), bx(0.17, 0.08, 0.2, x, 0.04, 0.52, d), ...claws(x, 0, 0.64, 0.125, 3, 0xd0d0c0, 1, 1)], { front: true }),
        ...legs2('legB', 0.2, 0.75, -0.45, [0.2, 0.42, -0.48], (x) => [ty(0.2, 0.4, 0.3, x, 0.57, -0.45, c, 0.75, 0.6)], (x) => [bx(0.12, 0.38, 0.14, x, 0.22, -0.52, d), bx(0.17, 0.08, 0.2, x, 0.04, -0.46, d), ...claws(x, 0, -0.34, 0.125, 3, 0xd0d0c0, 1, 1)]),
        P('body', [0, 0.9, 0], 'body', [
          tb(0.56, 0.54, 1.3, 0, 0.92, 0, c, { a: 2, u0: 0.75, u1: 1, v0: 0.8, v1: 1 }, { k: 'bauch', c: l, f: 0.3 }, { k: 'streifen', c: d, f: 0.25, d: 0.3, lo: 0.45 }),
          pb(0.62, 0.5, 0.45, 0, 1.0, 0.42, d, { k: 'sprenkel', c: c, d: 0.3 }),
          ...spines
        ]),
        P('head', [0, 1.05, 0.65], 'head', [
          tz(0.46, 0.42, 0.42, 0, 1.1, 0.86, 0x3a3e48, 0.9, 0.9, 0, { k: 'bauch', c: l, f: 0.3 }),
          tz(0.28, 0.22, 0.34, 0, 1.02, 1.22, d, 0.75, 0.7, -0.02),
          bx(0.12, 0.08, S, 0, 1.1, vc(1.38), 0x0a0a0a),
          ...teeth(0.12, 0.93, 1.1, 1.38, true, WHITE, 1), bx(0.2, S, 0.1, 0, 0.9, 1.3, 0x8a3030),
          ...eyes(0.18, 1.18, 1.0, 0xd08020, 2, { glow: 0xffb347, slit: true, lid: d })
        ], { parent: 'body' }),
        ...ears(0.14, 1.3, 0.8, (x) => [tb(0.12, 0.22, 0.08, x, 1.4, 0.8, d, { a: 1, u0: 1, u1: 0.3 }), bx(0.06, 0.12, S, x, 1.38, vc(0.84), 0x6a4a4a)]),
        P('tail', [0, 1.05, -0.65], 'tail', [tzb(0.18, 0.18, 0.6, 0, 1.12, -0.92, c, 0.6, 0.6, 0.06, { k: 'ringe', c: d, f: 0.125 }), bx(0.1, 0.1, 0.14, 0, 1.15, -1.26, sp)], { parent: 'body', i: 0 })
      ]
    };
  },
  panzerschnecke: () => {
    const sk = 0xb09a78, sk2 = 0x8a7a5a, sh = 0x9a6b4f, sh2 = 0x6a4028;
    const shell: Bx[] = [];
    // Spiralhaus aus Ringen, die nach oben kleiner werden
    for (let t = 0; t < 5; t++) {
      const w = 1.05 - t * 0.17;
      shell.push(pb(w, 0.32, w, 0, 0.5 + t * 0.3, -0.2 - t * 0.05, t % 2 ? sh : sh2, { k: 'schuppen', c: t % 2 ? sh2 : sh, f: 0.125 }));
    }
    return {
      anims: ['stehen', 'gehen', 'rennen'],
      mouth: [0, 0.3, 1.2],
      fur: 0,
      parts: [
        P('body', [0, 0.2, 0], 'body', [
          tb(0.72, 0.3, 1.9, 0, 0.15, 0.05, sk, { a: 2, u0: 0.4, u1: 1, v0: 0.6, v1: 1 }, { k: 'sprenkel', c: sk2, d: 0.2 }, { k: 'bauch', c: 0x8a7a5a, f: 0.3 }),
          tz(0.52, 0.42, 0.42, 0, 0.36, 0.95, sk, 0.85, 0.85, 0, { k: 'sprenkel', c: sk2, d: 0.2 }),
          bx(0.2, 0.06, 0.06, 0, 0.26, vc(1.15), 0x4a3a2a),
          ...shell,
          // Kupferbeschläge und Moosflecken
          ...mir([bx(S, 0.3, 0.3, 0.53, 0.75, -0.15, 0xc87533), bx(S, 0.12, 0.12, 0.54, 0.75, -0.15, 0x2ae0d0)]),
          bx(0.3, S * 2, 0.3, 0.2, 1.18, 0.0, 0x5c8a3e), bx(0.2, S * 2, 0.2, -0.22, 0.88, 0.25, 0x5c8a3e)
        ]),
        ...[1, -1].map((s) => P(s > 0 ? 'stalkL' : 'stalkR', [s * 0.12, 0.55, 1.0], 'stalk', [pb(0.06, 0.45, 0.06, s * 0.12, 0.78, 1.02, sk, { k: 'ringe', c: sk2, f: 0.125, a: 1 }), bx(0.12, 0.12, 0.12, s * 0.12, 1.04, 1.04, 0x222222), bx(S, S, S, s * vc(0.15), vc(1.07), vc(1.1), WHITE)], { parent: 'body' }))
      ]
    };
  },
  glutmaehne: () => {
    const c = 0x6b3020, d = 0x4a2016, d2 = 0x3a1a10, g1 = 0xff6a1a, g2 = 0xffa040, g3 = 0xffd060;
    const mane: Bx[] = [];
    // Flammenmähne: Zacken in drei Glutfarben rund um den Hals
    for (let a = 0; a < 14; a++) {
      const ang = (a / 13) * Math.PI;
      const r = 0.42;
      const h = 0.18 + ((a * 7) % 4) * 0.06;
      mane.push(bx(0.16, h, 0.2, Math.cos(ang) * r, 1.55 + Math.sin(ang) * r + h / 2 - 0.05, 0.92 - (a % 3) * 0.06, a % 3 === 0 ? g3 : a % 3 === 1 ? g2 : g1, 'glow'));
    }
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen', 'feuer'],
      mouth: [0, 1.42, 1.85],
      glowEyes: true,
      seat: { part: 'body', at: [0, 1.58, -0.2], w: 0.85 },
      fur: 0.14,
      parts: [
        ...legs2('legF', 0.28, 0.88, 0.65, [0.28, 0.48, 0.67], (x) => [ty(0.28, 0.44, 0.3, x, 0.68, 0.65, c, 0.8)], (x) => [bx(0.22, 0.42, 0.24, x, 0.26, 0.68, d), bx(0.28, 0.1, 0.32, x, 0.05, 0.72, d2), ...claws(x, 0, 0.9, 0.1875, 3, 0x1a0a06, 1, 1), bx(0.24, S, 0.26, x, 0.45, 0.68, g1, 'glow')], { front: true }),
        ...legs2('legB', 0.28, 0.9, -0.7, [0.28, 0.5, -0.74], (x) => [ty(0.3, 0.46, 0.4, x, 0.7, -0.7, c, 0.75, 0.7)], (x) => [bx(0.22, 0.44, 0.24, x, 0.27, -0.76, d), bx(0.28, 0.1, 0.32, x, 0.05, -0.7, d2), ...claws(x, 0, -0.52, 0.1875, 3, 0x1a0a06, 1, 1)]),
        P('body', [0, 1.15, 0], 'body', [
          tb(0.82, 0.72, 1.95, 0, 1.15, -0.05, c, { a: 2, u0: 0.75, u1: 1, v0: 0.85, v1: 1 }, { k: 'bauch', c: 0x8a4a30, f: 0.28 }, { k: 'streifen', c: d, f: 0.3, d: 0.3, lo: 0.4 }),
          ...mir([bx(S, 0.08, 1.1, 0.42, 1.15, -0.1, g1, 'glow'), bx(S, 0.06, 0.5, 0.42, 0.98, 0.2, g2, 'glow'), bx(S, 0.06, 0.3, 0.4, 1.32, -0.5, g2, 'glow')]),
          bx(0.3, 0.2, 0.5, 0, 1.6, 0.45, g1, 'glow'), bx(0.16, 0.14, 0.4, 0, 1.56, -0.2, g2, 'glow')
        ]),
        P('head', [0, 1.45, 0.9], 'head', [
          tz(0.62, 0.56, 0.62, 0, 1.55, 1.2, 0x7a3b22, 0.88, 0.85, 0, { k: 'bauch', c: 0x9a5a3a, f: 0.3 }),
          tz(0.4, 0.3, 0.34, 0, 1.42, 1.62, d, 0.75, 0.75),
          bx(0.16, 0.08, S, 0, 1.52, vc(1.78), 0x1a0a06), ...teeth(0.16, 1.28, 1.48, 1.78, true, WHITE, 2),
          ...eyes(0.3, 1.64, 1.32, 0xffd15a, 2, { glow: 0xffd15a, slit: true, lid: d2 }),
          ...mane,
          ...[0.15, -0.15].map((x) => tb(0.12, 0.3, 0.12, x, 2.05, 1.08, 0x2a1008, { a: 1, u0: 1, u1: 0.4 }))
        ], { parent: 'body' }),
        ...ears(0.22, 1.85, 1.08, (x) => [tb(0.14, 0.2, 0.1, x, 1.92, 1.06, d2, { a: 1, u0: 1, u1: 0.3 }), bx(0.06, 0.1, S, x, 1.9, vc(1.1), g2, 'glow')]),
        P('jaw', [0, 1.32, 1.4], 'jaw', [tz(0.36, 0.12, 0.34, 0, 1.25, 1.6, d2, 0.8), ...teeth(0.14, 1.31, 1.5, 1.76, false, WHITE, 1)], { parent: 'head' }),
        P('tail', [0, 1.4, -1.0], 'tail', [tzb(0.16, 0.16, 0.95, 0, 1.5, -1.47, c, 0.6, 0.6, 0.05, { k: 'ringe', c: d, f: 0.125 }), bx(0.24, 0.24, 0.3, 0, 1.55, -1.98, g3, 'glow'), bx(0.14, 0.34, 0.14, 0, 1.68, -2.0, g2, 'glow')], { parent: 'body', i: 0 })
      ]
    };
  },
  parasaurolophus: () => {
    const c = 0x5f7a3a, d = 0x3f5a2a, o = 0xb06a30, belly = 0xc0c090;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'bruellen', 'fressen'],
      mouth: [0, 3.1, 2.9],
      seat: { part: 'body', at: [0, 2.72, 0], w: 1.0 },
      fur: 0.05,
      parts: [
        ...legs2('legB', 0.45, 2.05, -0.5, [0.46, 1.15, -0.6], (x) => [ty(0.5, 1.0, 0.8, x, 1.6, -0.5, c, 0.7, 0.65, { k: 'streifen', c: d, f: 0.4, d: 0.3, a: 1 })], (x) => [
          bx(0.32, 0.8, 0.36, x, 0.72, -0.62, c), bx(0.28, 0.3, 0.3, x, 0.2, -0.5, c), bx(0.44, 0.12, 0.5, x, 0.06, -0.36, 0x4a5a2a), ...claws(x, 0, -0.06, 0.3125, 3, CLAW, 2, 1)
        ]),
        ...legs2('legF', 0.32, 1.7, 0.85, [0.32, 0.9, 0.9], (x) => [ty(0.24, 0.8, 0.26, x, 1.3, 0.88, c, 0.8)], (x) => [bx(0.18, 0.84, 0.2, x, 0.46, 0.92, c), bx(0.26, 0.1, 0.28, x, 0.05, 0.96, 0x4a5a2a)], { front: true }),
        P('body', [0, 2.0, 0], 'body', [
          tb(1.05, 1.15, 2.6, 0, 2.15, 0, c, { a: 2, u0: 0.7, u1: 0.85, v0: 0.85, v1: 0.95 }, { k: 'bauch', c: belly, f: 0.28 }, { k: 'streifen', c: o, f: 0.6, d: 0.22, lo: 0.55 }, { k: 'sprenkel', c: d, d: 0.06 }),
          ...[-1, -0.5, 0, 0.5, 1].map((z) => hard(bx(S * 2, S * 2, S * 3, 0, vc(2.74), vc(z), d)))
        ]),
        P('neck', [0, 2.4, 1.2], 'neck', [
          tz(0.5, 0.6, 1.0, 0, 2.62, 1.6, c, 0.8, 0.8, 0.4, { k: 'bauch', c: belly, f: 0.3 }, { k: 'streifen', c: o, f: 0.4, d: 0.25, lo: 0.6 }),
          tz(0.42, 0.42, 0.75, 0, 3.2, 2.28, c, 0.75, 0.65, -0.08),
          // Entenschnabel
          tz(0.34, 0.16, 0.32, 0, 3.06, 2.74, 0x8a7a50, 0.9, 0.8),
          ...pair(S, S, S * 2, vc(0.09), vc(3.18), vc(2.8), 0x1a1a10),
          // Röhrenkamm nach hinten
          tb(0.16, 0.2, 1.3, 0, 3.55, 1.7, o, { a: 2, u0: 0.6, u1: 1, v0: 0.7, v1: 1, sy: -0.55 }, { k: 'streifen', c: 0xc87a38, f: 0.1875, d: 0.4 }),
          ...eyes(0.18, 3.3, 2.25, 0x8a6a10, 2, { lid: d })
        ], { parent: 'body' }),
        P('tail1', [0, 2.3, -1.25], 'tail', [tzb(0.64, 0.64, 2.0, 0, 2.3, -2.2, c, 0.6, 0.6, 0.05, { k: 'bauch', c: belly, f: 0.25 }, { k: 'streifen', c: o, f: 0.5, d: 0.25, lo: 0.55 })], { parent: 'body', i: 0 }),
        P('tail2', [0, 2.25, -3.2], 'tail', [tzb(0.38, 0.38, 1.7, 0, 2.22, -4.05, c, 0.25, 0.3, 0.1, { k: 'streifen', c: o, f: 0.4, d: 0.3 })], { parent: 'tail1', i: 1 })
      ]
    };
  },
  triceratops: () => {
    const c = 0x8a6a42, d = 0x6a5032, belly = 0xb8a278;
    const frillSpikes: Bx[] = [];
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * Math.PI;
      frillSpikes.push(bx(0.16, 0.16, 0.16, Math.cos(a) * 1.05, 2.4 + Math.sin(a) * 0.85, 1.48, BONE));
    }
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 1.5, 3.0],
      seat: { part: 'body', at: [0, 2.62, -0.3], w: 1.45 },
      fur: 0.06,
      parts: [
        ...legs2('legF', 0.62, 1.3, 1.0, [0.62, 0.6, 1.02], (x) => [ty(0.5, 0.7, 0.5, x, 0.95, 1.0, c, 0.8, 0.85, { k: 'schuppen', c: d, f: 0.125 })], (x) => [bx(0.42, 0.55, 0.44, x, 0.34, 1.02, c), bx(0.5, 0.12, 0.55, x, 0.06, 1.06, 0x5a4630), ...claws(x, 0, 1.38, 0.375, 4, HORN, 1, 1)], { front: true }),
        ...legs2('legB', 0.64, 1.45, -0.9, [0.64, 0.7, -0.92], (x) => [ty(0.6, 0.8, 0.7, x, 1.05, -0.9, c, 0.75, 0.75, { k: 'schuppen', c: d, f: 0.125 })], (x) => [bx(0.46, 0.65, 0.5, x, 0.38, -0.92, c), bx(0.55, 0.12, 0.6, x, 0.06, -0.86, 0x5a4630), ...claws(x, 0, -0.54, 0.375, 3, HORN, 1, 1)]),
        P('body', [0, 1.8, 0], 'body', [
          tb(1.65, 1.45, 3.1, 0, 1.85, -0.1, c, { a: 2, u0: 0.8, u1: 0.95, v0: 0.85, v1: 0.95 }, { k: 'bauch', c: belly, f: 0.25 }, { k: 'schuppen', c: d, f: 0.1875, lo: 0.5 }, { k: 'ruecken', c: d, f: 0.12 }),
          ...[-1.2, -0.6, 0, 0.6].flatMap((z) => mir([hard(bx(S * 3, S * 2, S * 3, 0.4, vc(2.6), vc(z), 0x5a4228))]))
        ]),
        P('head', [0, 1.8, 1.5], 'head', [
          tz(1.0, 0.92, 1.15, 0, 1.75, 2.0, c, 0.65, 0.7, -0.15, { k: 'bauch', c: belly, f: 0.3 }),
          tz(0.46, 0.42, 0.4, 0, 1.48, 2.72, 0x5a4630, 0.5, 0.6, -0.1),
          // Kragen mit Farbringen und Knochenzacken
          { ...pb(2.0, 1.5, 0.25, 0, 2.45, 1.5, 0xa85a30, { k: 'ringe', c: 0x8a4a28, f: 0.25, a: 1 }) },
          bx(1.5, 1.05, S, 0, 2.45, vc(1.64), 0xd8902a), bx(0.6, 0.5, S, 0, 2.45, vc(1.7), 0x3a6a8a), bx(0.24, 0.2, S, 0, 2.45, vc(1.76), 0xe8e0c0),
          ...frillSpikes,
          // Hörner: zwei lange über den Augen, ein kurzes auf der Nase
          ...mir([tz(0.16, 0.16, 0.7, 0.3, 2.3, 2.3, HORN, 0.4, 0.4, 0.25), tz(0.14, 0.14, 0.4, 0.3, 2.47, 2.75, 0xf0e8d0, 0.3, 0.3, 0.15)]),
          tz(0.14, 0.2, 0.2, 0, 1.92, 2.58, HORN, 0.5, 0.5, 0.08),
          ...eyes(0.44, 1.95, 2.12, 0x3a2a10, 2, { lid: d })
        ], { parent: 'body' }),
        P('tail', [0, 1.9, -1.6], 'tail', [tzb(0.62, 0.62, 1.9, 0, 1.85, -2.5, c, 0.35, 0.4, 0.2, { k: 'schuppen', c: d, f: 0.1875 })], { parent: 'body', i: 0 })
      ]
    };
  },
  stegosaurus: () => {
    const c = 0x6a7452, d = 0x4a5238, pl = 0xc8602a, pl2 = 0x8a3a1a, belly = 0xa8a888;
    const plates: Bx[] = [];
    [-1.4, -0.95, -0.5, -0.05, 0.4, 0.85, 1.25].forEach((z, i) => {
      const h = 0.4 + Math.sin(((i + 0.5) / 7) * Math.PI) * 0.45;
      // Rautenförmige Platte: unten breit, oben spitz, mit dunklem Rand
      plates.push(tb(0.1, h, 0.5, i % 2 ? 0.2 : -0.2, 2.68 + h / 2, z, pl, { a: 1, u0: 1, u1: 0.25, v0: 1, v1: 0.3 }, { k: 'bauch', c: pl2, f: 0.25 }));
    });
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff'],
      mouth: [0, 1.4, 2.8],
      seat: { part: 'body', at: [0, 2.74, 0.1], w: 1.1 },
      fur: 0.05,
      parts: [
        ...legs2('legF', 0.45, 1.15, 1.0, [0.45, 0.55, 1.0], (x) => [ty(0.38, 0.6, 0.42, x, 0.85, 1.0, c, 0.85)], (x) => [bx(0.32, 0.5, 0.36, x, 0.3, 1.0, c), bx(0.4, 0.1, 0.44, x, 0.05, 1.04, d), ...claws(x, 0, 1.28, 0.25, 3, HORN, 1, 1)], { front: true }),
        ...legs2('legB', 0.55, 1.65, -0.8, [0.56, 0.8, -0.82], (x) => [ty(0.55, 0.9, 0.62, x, 1.2, -0.8, c, 0.75, 0.75, { k: 'schuppen', c: d, f: 0.1875 })], (x) => [bx(0.42, 0.75, 0.48, x, 0.4, -0.84, c), bx(0.5, 0.12, 0.56, x, 0.06, -0.78, d), ...claws(x, 0, -0.48, 0.3125, 3, HORN, 1, 1)]),
        P('body', [0, 2.0, 0], 'body', [
          tb(1.32, 1.45, 3.05, 0, 2.0, -0.1, c, { a: 2, u0: 0.85, u1: 0.65, v0: 1, v1: 0.75, sy: -0.3 }, { k: 'bauch', c: belly, f: 0.25 }, { k: 'flecken', c: d, f: 0.1875, d: 0.3, lo: 0.4 }),
          ...plates
        ]),
        P('head', [0, 1.7, 1.5], 'head', [
          tz(0.44, 0.42, 0.62, 0, 1.6, 1.8, c, 0.85, 0.85, -0.1, { k: 'bauch', c: belly, f: 0.3 }),
          tz(0.4, 0.34, 0.62, 0, 1.45, 2.32, c, 0.65, 0.65, -0.1, { k: 'ruecken', c: d, f: 0.2 }),
          tz(0.24, 0.12, 0.14, 0, 1.33, 2.68, 0x4a4630, 0.7),
          ...eyes(0.18, 1.55, 2.25, 0x2a2010, 2, { lid: d })
        ], { parent: 'body' }),
        P('tail1', [0, 2.2, -1.6], 'tail', [tzb(0.62, 0.62, 1.65, 0, 2.1, -2.4, c, 0.6, 0.6, 0.1, { k: 'bauch', c: belly, f: 0.25 }), tb(0.08, 0.36, 0.36, 0, 2.55, -2.2, pl, { a: 1, u0: 1, u1: 0.3 })], { parent: 'body', i: 0 }),
        P('tail2', [0, 2.0, -3.2], 'tail', [
          tzb(0.38, 0.38, 1.45, 0, 1.9, -3.9, c, 0.45, 0.45, 0.05),
          // Schwanzstacheln
          ...mir([tb(0.7, 0.1, 0.1, 0.45, 2.12, -4.1, BONE, { a: 0, u0: 1, u1: 0.4 }), tb(0.6, 0.1, 0.1, 0.4, 2.06, -4.5, BONE, { a: 0, u0: 1, u1: 0.4 })])
        ], { parent: 'tail1', i: 1 })
      ]
    };
  },
  brachiosaurus: () => {
    const c = 0x6f7f88, d = 0x55626a, belly = 0xa8b2b8;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'fressen', 'bruellen'],
      mouth: [0, 9.6, 4.7],
      seat: { part: 'body', at: [0, 5.42, -0.3], w: 2.4 },
      fur: 0.03,
      parts: [
        ...legs2('legF', 0.8, 3.5, 1.5, [0.8, 1.8, 1.5], (x) => [ty(0.85, 1.75, 0.85, x, 2.65, 1.5, c, 0.85, 0.85, { k: 'schuppen', c: d, f: 0.1875 })], (x) => [bx(0.7, 1.65, 0.7, x, 0.95, 1.5, c), bx(0.85, 0.2, 0.85, x, 0.1, 1.55, 0x5a6a70), ...claws(x, 0, 2.0, 0.5, 4, 0x3a3a3a, 1, 1)], { front: true }),
        ...legs2('legB', 0.8, 3.2, -1.6, [0.8, 1.6, -1.6], (x) => [ty(0.9, 1.6, 1.0, x, 2.4, -1.6, c, 0.85, 0.8, { k: 'schuppen', c: d, f: 0.1875 })], (x) => [bx(0.75, 1.5, 0.8, x, 0.85, -1.6, c), bx(0.9, 0.2, 0.9, x, 0.1, -1.55, 0x5a6a70), ...claws(x, 0, -1.08, 0.5, 3, 0x3a3a3a, 1, 1)]),
        P('body', [0, 4.0, 0], 'body', [
          tb(2.25, 2.25, 4.5, 0, 4.3, 0, c, { a: 2, u0: 0.75, u1: 0.95, v0: 0.8, v1: 1 }, { k: 'bauch', c: belly, f: 0.25 }, { k: 'flecken', c: d, f: 0.375, d: 0.25, lo: 0.5 }),
          tb(2.0, 0.6, 1.8, 0, 5.6, 1.1, c, { a: 2, u0: 0.7, u1: 1 }, { k: 'flecken', c: d, f: 0.375, d: 0.25 })
        ]),
        P('neck', [0, 5.2, 2.0], 'neck', [
          tb(0.85, 1.7, 0.85, 0, 6.0, 2.4, c, { a: 1, u0: 1, u1: 0.9 }, { k: 'bauch', c: belly, f: 0.0 }, { k: 'ringe', c: d, f: 0.375, a: 1 }),
          tb(0.75, 1.7, 0.72, 0, 7.4, 2.9, c, { a: 1, u0: 1, u1: 0.9 }, { k: 'ringe', c: d, f: 0.375, a: 1 }),
          tb(0.65, 1.6, 0.62, 0, 8.8, 3.3, c, { a: 1, u0: 1, u1: 0.9 }, { k: 'ringe', c: d, f: 0.375, a: 1 }),
          tz(0.72, 0.62, 1.2, 0, 9.8, 3.8, c, 0.75, 0.7, -0.1),
          tz(0.52, 0.36, 0.42, 0, 9.65, 4.5, c, 0.85, 0.8),
          // Stirnbuckel mit Nasenöffnung
          tz(0.5, 0.36, 0.55, 0, 10.2, 3.6, d, 0.7, 0.6), ...pair(S * 2, S, S * 2, vc(0.12), vc(10.38), vc(3.75), 0x1a1a1a),
          bx(0.44, S, 0.3, 0, 9.5, 4.55, 0x3a2a2a), ...teeth(0.18, 9.52, 4.4, 4.72, true, WHITE, 1),
          ...eyes(0.34, 9.95, 3.82, 0x2a2010, 2, { lid: d })
        ], { parent: 'body' }),
        P('tail1', [0, 4.4, -2.2], 'tail', [tzb(1.05, 1.05, 2.5, 0, 4.2, -3.4, c, 0.6, 0.6, 0.4, { k: 'bauch', c: belly, f: 0.25 }, { k: 'flecken', c: d, f: 0.375, d: 0.25, lo: 0.5 })], { parent: 'body', i: 0 }),
        P('tail2', [0, 4.0, -4.6], 'tail', [tzb(0.6, 0.6, 2.7, 0, 3.6, -5.9, c, 0.25, 0.25, 0.4, { k: 'flecken', c: d, f: 0.25, d: 0.25 })], { parent: 'tail1', i: 1 })
      ]
    };
  },
  federschlange: () => {
    const g = 0x1fa070, g2 = 0x178a5e, t = 0x2ac0e0, r = 0xd03a2a, y = 0xf0c020, belly = 0xe8d060;
    const segs: PartSpec[] = [];
    let parent = 'body';
    let z = -0.1;
    const sizes = [0.46, 0.42, 0.36, 0.3, 0.22];
    sizes.forEach((s, i) => {
      const yy = 0.8 - i * 0.05;
      const b: Bx[] = [tzb(s, s, 0.82, 0, yy - 0.02, z - 0.4, g, 0.85, 0.85, 0, { k: 'bauch', c: belly, f: 0.25 }, { k: 'schuppen', c: g2, f: 0.0625, lo: 0.3 }, { k: 'streifen', c: y, f: 0.4, d: 0.12, lo: 0.75 })];
      // Federkamm auf jedem Glied
      b.push(hard(bx(S, S * 2, S * 3, 0, vc(yy + s / 2 + S * 0.5), vc(z - 0.3), i % 2 ? r : t)));
      if (i === sizes.length - 1) b.push(bx(0.7, S, 0.5, 0, vc(yy), z - 1.0, t), bx(0.4, S, 0.4, 0, vc(yy + 0.03), z - 1.35, r), bx(0.9, S, 0.12, 0, vc(yy), z - 0.95, y));
      segs.push(P(`seg${i + 1}`, [0, yy, z], 'seg', b, { parent, i }));
      parent = `seg${i + 1}`;
      z -= 0.8;
    });
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen', 'fliegen'],
      mouth: [0, 0.85, 1.7],
      foldBack: true,
      seat: { part: 'body', at: [0, 1.06, 0.25], w: 0.6 },
      fur: 0,
      parts: [
        P('body', [0, 0.8, 0.3], 'body', [
          pb(0.5, 0.5, 0.8, 0, 0.8, 0.3, g, { k: 'bauch', c: belly, f: 0.25 }, { k: 'schuppen', c: g2, f: 0.0625, lo: 0.3 }),
          // Federkragen in Ringen
          pb(0.76, 0.76, 0.12, 0, 0.9, 0.76, r, { k: 'ringe', c: y, f: 0.125, a: 0 }), pb(0.62, 0.62, 0.12, 0, 0.9, 0.66, t, { k: 'ringe', c: g, f: 0.125, a: 1 }),
          bx(0.96, 0.15, S * 2, 0, 1.28, vc(0.76), y), ...mir([bx(0.12, 0.3, S * 2, 0.42, 1.2, vc(0.76), t)])
        ]),
        P('head', [0, 0.9, 0.8], 'head', [
          tz(0.46, 0.4, 0.6, 0, 0.95, 1.1, g, 0.85, 0.85, 0, { k: 'schuppen', c: g2, f: 0.0625 }),
          tz(0.36, 0.25, 0.32, 0, 0.88, 1.52, g2, 0.7, 0.7, -0.03),
          ...pair(S, S, S, vc(0.06), vc(0.95), vc(1.66), 0x0a2a1a),
          // Federkrone in drei Farben
          tb(0.1, 0.4, 0.5, 0, 1.33, 0.95, t, { a: 1, u0: 1, u1: 0.5 }, { k: 'spitze', c: y, lo: 0.8, hi: 1, a: 1 }),
          ...mir([tb(0.08, 0.32, 0.4, 0.15, 1.25, 0.85, r, { a: 1, u0: 1, u1: 0.5 }, { k: 'spitze', c: y, lo: 0.75, hi: 1, a: 1 })]),
          ...eyes(0.22, 1.0, 1.2, y, 2, { slit: true, lid: g2 }),
          ...mir([vb(1, 2, 10, 13, 24, 25, WHITE)])
        ], { parent: 'body' }),
        P('jaw', [0, 0.82, 1.25], 'jaw', [tz(0.3, 0.1, 0.42, 0, 0.76, 1.45, g2, 0.7), bx(S, S, 0.3, 0, vc(0.8), 1.5, 0xc03050)], { parent: 'head' }),
        ...segs,
        ...wings(0.25, 0.95, 0.3, (s) => [
          pb(1.5, S, 0.62, s * 1.0, vc(0.95), 0.3, g, { k: 'streifen', c: g2, f: 0.1875, d: 0.3, a: 0 }), pb(1.5, S, 0.3, s * 1.0, vc(0.95) - S, -0.12, t, { k: 'streifen', c: 0x1a90b0, f: 0.125, d: 0.3, a: 0 }), bx(1.2, S, 0.25, s * 0.9, vc(0.95) - S, -0.38, r)
        ], 1.75, (s) => [
          bx(1.2, S, 0.5, s * 2.35, vc(0.95), 0.2, t), bx(1.0, S, 0.3, s * 2.3, vc(0.95) - S, -0.15, y),
          ...[0.3, 0.1, -0.1, -0.3].map((zz, k) => bx(0.4 + k * 0.08, S, 0.12, s * (3.05 + k * 0.04), vc(0.95), zz, k % 2 ? r : t))
        ])
      ]
    };
  },
  kondor: () => {
    const k = 0x16161a, k2 = 0x26262c, wh = 0xf0f0ea, sk = 0xc06a5a;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen', 'fliegen'],
      mouth: [0, 1.88, 1.25],
      biped: true,
      foldBack: true,
      seat: { part: 'body', at: [0, 1.63, -0.1], w: 0.75 },
      fur: 0.1,
      parts: [
        ...legs2('leg', 0.18, 0.85, 0, [0.18, 0.5, 0], (x) => [pb(0.2, 0.36, 0.24, x, 0.68, 0, k, { k: 'sprenkel', c: k2, d: 0.4 })], (x) => [
          pb(0.1, 0.48, 0.1, x, 0.26, 0, 0x8a8a80, { k: 'ringe', c: 0x6a6a60, f: 0.0625, a: 1 }), bx(0.2, 0.06, 0.3, x, 0.03, 0.08, 0x6a6a60), ...claws(x, 0, 0.3, 0.1875, 3, 0x1a1a1a, 1, 1)
        ]),
        P('body', [0, 1.2, 0], 'body', [
          tb(0.75, 0.78, 1.25, 0, 1.25, 0, k, { a: 2, u0: 0.8, u1: 0.9, v0: 0.8, v1: 1 }, { k: 'schuppen', c: k2, f: 0.0625 }),
          // weisser Halskragen aus Daunen
          pb(0.6, 0.3, 0.25, 0, 1.55, 0.6, wh, { k: 'sprenkel', c: 0xd8d8d0, d: 0.4 }),
          // Schwanzfedern
          ...[-0.2, -0.07, 0.07, 0.2].map((x, i) => bx(0.12, S, 0.5 + (i % 2) * 0.1, x, vc(1.15), -0.85, i % 2 ? k : k2))
        ]),
        P('head', [0, 1.6, 0.7], 'head', [
          bx(0.2, 0.3, 0.2, 0, 1.75, 0.78, sk), pb(0.26, 0.24, 0.34, 0, 1.95, 0.9, sk, { k: 'sprenkel', c: 0xa05040, d: 0.3 }),
          tz(0.12, 0.14, 0.2, 0, 1.9, 1.14, 0xe0d8c0, 0.7, 0.7, -0.04), vb(-1, 1, 28, 30, 19, 20, 0x3a3a3a),
          bx(0.12, 0.08, 0.14, 0, 2.1, 0.92, 0x8a3a2a), bx(0.06, 0.06, 0.18, 0, 2.15, 0.95, 0x6a2a1a),
          ...eyes(0.13, 1.98, 0.95, 0x8a1a10, 1)
        ], { parent: 'body' }),
        ...wings(0.38, 1.45, 0.1, (s) => [
          pb(1.4, 0.1, 0.92, s * 1.08, 1.45, 0.05, k, { k: 'schuppen', c: k2, f: 0.0625 }), pb(1.3, 0.11, 0.3, s * 1.05, 1.46, -0.27, wh, { k: 'streifen', c: 0xd0d0c8, f: 0.125, d: 0.3, a: 0 })
        ], 1.78, (s) => [
          bx(1.3, 0.08, 0.72, s * 2.43, 1.45, 0, k),
          // gespreizte Handschwingen
          ...[0.24, 0.08, -0.08, -0.24, -0.4].map((zz, i) => bx(0.55 - i * 0.04, S, 0.1, s * (3.35 - i * 0.03), vc(1.45), zz, i % 2 ? 0x101014 : k2))
        ])
      ]
    };
  },
  jaguargeist: () => {
    const c = 0x1c1c26, c2 = 0x24242e, sp = 0x2ae0d0, ro = 0x0e0e14;
    const rosettes: Bx[] = [];
    // Leuchtende Rosetten: Ring aus Würfeln um einen dunklen Kern, an beiden Flanken
    for (const [yy, zz] of [[1.05, -0.5], [0.9, -0.1], [1.1, 0.3], [0.85, 0.55], [1.15, -0.25]]) {
      for (const [dy, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) rosettes.push(...mir([bx(S * 0.5, S, S, 0.3 + S * 0.25, vc(yy + dy * S), vc(zz + dz * S), sp, 'glow')]));
    }
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 1.08, 1.45],
      glowEyes: true,
      seat: { part: 'body', at: [0, 1.29, -0.15], w: 0.6 },
      fur: 0.12,
      parts: [
        ...legs2('legF', 0.2, 0.72, 0.55, [0.2, 0.38, 0.56], (x) => [ty(0.2, 0.36, 0.22, x, 0.55, 0.55, c, 0.8, 0.85, { k: 'flecken', c: ro, f: 0.0625, d: 0.25 })], (x) => [bx(0.17, 0.36, 0.19, x, 0.2, 0.57, c), bx(0.21, 0.08, 0.25, x, 0.04, 0.6, ro), ...claws(x, 0, 0.75, 0.1875, 3, 0xd0d0c0, 1, 1)], { front: true }),
        ...legs2('legB', 0.2, 0.75, -0.55, [0.2, 0.38, -0.6], (x) => [ty(0.22, 0.4, 0.32, x, 0.56, -0.55, c, 0.75, 0.6, { k: 'flecken', c: ro, f: 0.0625, d: 0.25 })], (x) => [bx(0.17, 0.36, 0.19, x, 0.2, -0.6, c), bx(0.21, 0.08, 0.25, x, 0.04, -0.54, ro)]),
        P('body', [0, 0.95, 0], 'body', [
          tb(0.62, 0.62, 1.62, 0, 0.98, 0, c, { a: 2, u0: 0.85, u1: 0.95, v0: 0.85, v1: 1 }, { k: 'flecken', c: ro, f: 0.0625, d: 0.18 }, { k: 'bauch', c: 0x2e2e3a, f: 0.25 }),
          ...rosettes,
          ...[[0.12, -0.4], [-0.1, 0], [0.1, 0.45]].map(([x, z]) => bx(0.14, 0.02, 0.14, x, 1.29, z, sp, 'glow')),
          bx(S, S, 1.2, 0, vc(1.29), 0, 0x1a6a6a)
        ]),
        P('head', [0, 1.15, 0.8], 'head', [
          tz(0.52, 0.46, 0.5, 0, 1.2, 1.0, c2, 0.9, 0.9, 0, { k: 'flecken', c: ro, f: 0.0625, d: 0.2 }),
          tz(0.32, 0.24, 0.26, 0, 1.08, 1.33, 0x2e2e3a, 0.8, 0.8, -0.02), vb(-1, 1, 18, 19, 21, 22, 0x0a0a0a),
          ...pair(S, S * 2, S, vc(0.1), vc(1.05), vc(1.45), 0xe8e8e0),
          ...eyes(0.26, 1.28, 1.15, 0xffd040, 2, { glow: 0xffd040, slit: true, lid: ro }),
          bx(0.04, 0.18, 0.02, 0, 1.32, 1.255, sp, 'glow'),
          // Stirnmaske im Tempelstil
          ...mir([bx(S, S, 0.2, vc(0.12), vc(1.4), 1.12, sp, 'glow')])
        ], { parent: 'body' }),
        ...ears(0.17, 1.42, 0.9, (x) => [tb(0.14, 0.16, 0.08, x, 1.5, 0.9, c, { a: 1, u0: 1, u1: 0.5 }), bx(0.06, 0.08, S, x, 1.48, vc(0.94), sp, 'glow')]),
        P('jaw', [0, 1.0, 1.15], 'jaw', [tz(0.26, 0.08, 0.22, 0, 0.97, 1.32, 0x2e2e3a, 0.8), ...teeth(0.1, 1.0, 1.3, 1.42, false, WHITE, 1)], { parent: 'head' }),
        P('tail1', [0, 1.15, -0.8], 'tail', [pb(0.12, 0.12, 0.8, 0, 1.2, -1.2, c, { k: 'ringe', c: ro, f: 0.125 })], { parent: 'body', i: 0 }),
        P('tail2', [0, 1.2, -1.6], 'tail', [pb(0.1, 0.1, 0.6, 0, 1.25, -1.9, c, { k: 'ringe', c: sp, f: 0.125 }), bx(0.14, 0.14, 0.14, 0, 1.25, -2.25, sp, 'glow')], { parent: 'tail1', i: 1 })
      ]
    };
  },
  ahuizotl: () => {
    const c = 0x233848, d = 0x1a2a36, l = 0x34586e, hand = 0x6a5a5a;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff'],
      mouth: [0, 0.6, 0.95],
      glowEyes: true,
      fur: 0.25,
      parts: [
        ...legs2('legF', 0.15, 0.44, 0.3, [0.15, 0.22, 0.31], (x) => [bx(0.11, 0.22, 0.13, x, 0.34, 0.3, d)], (x) => [bx(0.1, 0.2, 0.12, x, 0.12, 0.31, d), bx(0.14, 0.05, 0.16, x, 0.025, 0.34, hand), ...claws(x, 0, 0.44, 0.125, 3, hand, 1, 1)], { front: true }),
        ...legs2('legB', 0.15, 0.44, -0.3, [0.15, 0.22, -0.31], (x) => [bx(0.12, 0.22, 0.16, x, 0.34, -0.3, d)], (x) => [bx(0.1, 0.2, 0.12, x, 0.12, -0.32, d), bx(0.14, 0.05, 0.16, x, 0.025, -0.27, hand)]),
        P('body', [0, 0.6, 0], 'body', [
          tb(0.46, 0.42, 0.92, 0, 0.6, 0, c, { a: 2, u0: 0.85, u1: 0.9 }, { k: 'bauch', c: l, f: 0.3 }, { k: 'sprenkel', c: d, d: 0.2 }),
          // nasse Stachelhaare
          ...[-0.3, -0.05, 0.2].flatMap((z) => [hard(bx(S, S * 3, S, vc(0.08), vc(0.88), vc(z), l)), hard(bx(S, S * 2, S, vc(-0.1), vc(0.86), vc(z + 0.12), l))])
        ]),
        P('head', [0, 0.65, 0.45], 'head', [
          tz(0.38, 0.34, 0.36, 0, 0.68, 0.6, c, 0.9), tz(0.22, 0.15, 0.22, 0, 0.6, 0.86, d, 0.7, 0.7, -0.02),
          vb(-1, 1, 10, 11, 15, 16, 0x0a0a0a), ...teeth(0.08, 0.54, 0.8, 0.96, true, WHITE, 1),
          ...eyes(0.18, 0.74, 0.7, 0xe0f040, 1, { glow: 0xe0f040, white: false }),
          ...mir([hard(bx(S, S * 3, S, vc(0.06), vc(0.9), vc(0.56), l))])
        ], { parent: 'body' }),
        ...ears(0.13, 0.86, 0.55, (x) => [tb(0.08, 0.12, 0.06, x, 0.9, 0.55, c, { a: 1, u0: 1, u1: 0.4 })]),
        P('tail1', [0, 0.65, -0.45], 'tail', [pb(0.12, 0.12, 0.62, 0, 0.7, -0.76, c, { k: 'ringe', c: d, f: 0.125 })], { parent: 'body', i: 0 }),
        P('tail2', [0, 0.72, -1.05], 'tail', [
          pb(0.1, 0.1, 0.5, 0, 0.78, -1.3, c, { k: 'ringe', c: d, f: 0.125 }), bx(0.18, 0.06, 0.18, 0, 0.8, -1.62, hand),
          // Greifhand am Schwanzende mit Fingern und Daumen
          ...[-0.07, -0.025, 0.025, 0.07].map((x) => bx(0.03, 0.03, 0.16, x, 0.8, -1.79, hand)), bx(0.12, 0.03, 0.03, 0.12, 0.8, -1.58, hand),
          ...[-0.07, -0.025, 0.025, 0.07].map((x) => bx(0.03, 0.03, 0.03, x, 0.8, -1.88, 0x2a2020))
        ], { parent: 'tail1', i: 1 })
      ]
    };
  },
  amaru: () => {
    const c = 0x6e6a62, c2 = 0x5e5a52, cu = 0xc87533, cr = 0x2ae0d0, belly = 0x9a9488;
    const scale = (b: Bx): Bx => ({ ...b, pt: [{ k: 'schuppen', c: c2, f: 0.125 }, { k: 'bauch', c: belly, f: 0.22 }] });
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 1.1, 2.6],
      glowEyes: true,
      fur: 0,
      parts: [
        ...legs2('legF', 0.5, 0.78, 0.7, [0.5, 0.4, 0.74], (x) => [ty(0.32, 0.38, 0.36, x, 0.6, 0.72, c, 0.85)], (x) => [bx(0.28, 0.38, 0.32, x, 0.21, 0.75, c2), bx(0.36, 0.1, 0.42, x, 0.05, 0.8, 0x3a3632), ...claws(x, 0, 1.06, 0.25, 3, 0xd8c080, 2, 1)], { front: true }),
        P('body', [0, 1.0, 0.6], 'body', [
          scale(tb(1.0, 1.0, 1.4, 0, 1.05, 0.6, c, { a: 2, u0: 0.95, u1: 1 })),
          // Kupferplatten mit Türkis
          pb(0.8, 0.12, 1.2, 0, 1.6, 0.6, cu, { k: 'ringe', c: 0xa85a20, f: 0.1875 }),
          bx(0.18, 0.4, 0.18, 0, 1.85, 0.9, cr, 'glow'), bx(0.16, 0.3, 0.16, 0, 1.8, 0.3, cr, 'glow')
        ]),
        P('head', [0, 1.2, 1.3], 'head', [
          scale(tz(0.82, 0.72, 0.9, 0, 1.3, 1.7, c, 0.85, 0.85)), tz(0.62, 0.46, 0.52, 0, 1.15, 2.3, c2, 0.75, 0.75, -0.04),
          ...pair(S * 2, S, S, vc(0.15), vc(1.32), vc(2.55), 0x1a1a1a),
          // Geweih aus Kupfer und Knochen
          ...mir([bx(0.12, 0.5, 0.12, 0.3, 1.9, 1.5, 0xd8c080), bx(0.12, 0.12, 0.35, 0.3, 2.12, 1.3, 0xd8c080), bx(0.1, 0.24, 0.1, 0.3, 2.3, 1.2, cu), bx(0.1, 0.2, 0.1, 0.38, 2.05, 1.68, cu)]),
          ...eyes(0.41, 1.45, 1.9, cr, 2, { glow: cr, slit: true, lid: c2 }),
          // Schnurrhaare
          ...mir([bx(0.5, 0.04, 0.04, 0.5, 1.1, 2.4, 0xd8c080), bx(0.3, 0.04, 0.04, 0.6, 1.02, 2.45, 0xd8c080)])
        ], { parent: 'body' }),
        P('jaw', [0, 1.0, 1.9], 'jaw', [tz(0.55, 0.2, 0.55, 0, 0.92, 2.25, c2, 0.8), ...teeth(0.22, 1.02, 2.0, 2.5, false, WHITE, 1)], { parent: 'head' }),
        P('seg1', [0, 1.0, -0.1], 'seg', [scale(tzb(0.92, 0.92, 1.22, 0, 1.0, -0.7, c, 0.95)), pb(0.7, 0.1, 1.0, 0, 1.5, -0.7, cu, { k: 'ringe', c: 0xa85a20, f: 0.1875 }), bx(0.16, 0.35, 0.16, 0, 1.7, -0.7, cr, 'glow')], { parent: 'body', i: 0 }),
        ...legs2('legB', 0.45, 0.72, -0.9, [0.45, 0.38, -0.92], (x) => [ty(0.3, 0.36, 0.34, x, 0.55, -0.9, c, 0.85)], (x) => [bx(0.26, 0.36, 0.3, x, 0.2, -0.92, c2), bx(0.34, 0.1, 0.4, x, 0.05, -0.85, 0x3a3632), ...claws(x, 0, -0.64, 0.25, 3, 0xd8c080, 2, 1)], {}, 'seg1'),
        P('seg2', [0, 0.95, -1.3], 'seg', [scale(tzb(0.77, 0.77, 1.22, 0, 0.9, -1.9, c, 0.85)), pb(0.6, 0.1, 1.0, 0, 1.32, -1.9, cu, { k: 'ringe', c: 0xa85a20, f: 0.1875 }), bx(0.14, 0.3, 0.14, 0, 1.5, -1.9, cr, 'glow')], { parent: 'seg1', i: 1 }),
        P('seg3', [0, 0.85, -2.5], 'seg', [scale(tzb(0.57, 0.57, 1.22, 0, 0.8, -3.1, c, 0.7)), pb(0.45, 0.08, 1.0, 0, 1.1, -3.1, cu, { k: 'ringe', c: 0xa85a20, f: 0.1875 })], { parent: 'seg2', i: 2 }),
        P('seg4', [0, 0.75, -3.7], 'seg', [scale(tzb(0.37, 0.37, 1.02, 0, 0.7, -4.2, c, 0.6)), tb(S, 0.9, 0.7, 0, 0.8, -4.9, 0x1f9e96, { a: 2, u0: 0.5, u1: 1 }), bx(S, 0.5, 0.4, 0, 0.8, -5.35, cr)], { parent: 'seg3', i: 3 })
      ]
    };
  }
};
