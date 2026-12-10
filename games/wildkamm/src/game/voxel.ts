// Tiere und Spielfigur aus Blöcken: jedes Wesen besteht aus Teilen (Rumpf, Kopf, Beine, Schwanz, Flügel …),
// die an Gelenken hängen. Bewegungen (Gehen, Rennen, Fliegen, Angriff …) rechnet VoxelAnim aus, ganz ohne Knochen.
// Alle Gestalten sind eigene Entwürfe; Koordinaten in Modellmetern, +z = vorne, y = oben, in der Ruhepose.
import * as THREE from 'three';
import { SPECIES, type SpeciesId } from '../logic/creatures.ts';
import { tex } from './pixels.ts';

type V3 = [number, number, number];
interface Bx { s: V3; p: V3; c: number; glow?: boolean; eye?: boolean }
type Role = 'body' | 'head' | 'neck' | 'jaw' | 'tail' | 'seg' | 'leg' | 'arm' | 'wing' | 'wingtip' | 'stalk';
interface PartSpec { n: string; at: V3; role: Role; parent?: string; front?: boolean; i?: number; b: Bx[] }
interface Spec {
  parts: PartSpec[];
  seat?: { part: string; at: V3; w: number };
  mouth: V3;
  glowEyes?: boolean;
  biped?: boolean;
  anims: string[];
  /** Flügel in Ruhe nach hinten angelegt */
  foldBack?: boolean;
}

const bx = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, f?: 'glow' | 'eye'): Bx => ({ s: [w, h, d], p: [x, y, z], c, glow: f === 'glow', eye: f === 'eye' });
/** Linkes und rechtes Exemplar eines Kastens (x und -x) */
const pair = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, f?: 'glow' | 'eye'): Bx[] => [bx(w, h, d, x, y, z, c, f), bx(w, h, d, -x, y, z, c, f)];
const P = (n: string, at: V3, role: Role, b: (Bx | Bx[])[], o: Partial<PartSpec> = {}): PartSpec => ({ n, at, role, b: b.flat(), ...o });
/** Beinpaar: gleicher Aufbau links und rechts; Kästen mit x = Abstand von der Mitte */
function legs(name: string, x: number, top: number, z: number, b: (sx: number) => Bx[], o: Partial<PartSpec> = {}): PartSpec[] {
  return [1, -1].map((s) => P(`${name}${s > 0 ? 'L' : 'R'}`, [s * x, top, z], 'leg', b(s * x), o));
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

const BONE = 0xe8e0c8;
const WHITE = 0xf0ece0;
const DARK = 0x141414;

const SPECS: Record<SpeciesId | 'spieler', () => Spec> = {
  spieler: () => {
    const tunic = 0xa0703c;
    const skin = 0xc8946a;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'sprung', 'schwimmen', 'reiten', 'schlag'],
      mouth: [0, 1.8, 0.3],
      biped: true,
      parts: [
        ...legs('leg', 0.125, 0.9, 0, (x) => [bx(0.24, 0.75, 0.26, x, 0.525, 0, 0x5a4632), bx(0.26, 0.17, 0.3, x, 0.085, 0.02, 0x3a2a1c)]),
        P('body', [0, 0.9, 0], 'body', [bx(0.52, 0.68, 0.3, 0, 1.24, 0, tunic), bx(0.54, 0.1, 0.32, 0, 0.95, 0, 0x4a3220), bx(0.54, 0.08, 0.32, 0, 1.4, 0, 0x2c8a8a), bx(0.54, 0.05, 0.32, 0, 1.3, 0, 0xb83a2a)]),
        P('head', [0, 1.58, 0], 'head', [bx(0.44, 0.44, 0.44, 0, 1.8, 0, skin), bx(0.46, 0.1, 0.46, 0, 2.03, 0, 0x2a1a10), bx(0.46, 0.32, 0.1, 0, 1.87, -0.19, 0x2a1a10), bx(0.465, 0.06, 0.465, 0, 1.96, 0, 0xb83a2a), pair(0.08, 0.06, 0.02, 0.1, 1.82, 0.225, DARK), bx(0.1, 0.05, 0.02, 0, 1.7, 0.225, 0x8a5a40)], { parent: 'body' }),
        ...[1, -1].map((s) => P(s > 0 ? 'armL' : 'armR', [s * 0.34, 1.52, 0], 'arm', [bx(0.18, 0.3, 0.2, s * 0.34, 1.4, 0, tunic), bx(0.16, 0.36, 0.18, s * 0.34, 1.07, 0, skin)], { parent: 'body' }))
      ]
    };
  },
  moosbock: () => {
    const fur = 0x7a6a48;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 1.66, 1.6],
      seat: { part: 'body', at: [0, 1.79, -0.05], w: 0.9 },
      parts: [
        ...legs('legF', 0.3, 0.88, 0.55, (x) => [bx(0.22, 0.8, 0.22, x, 0.48, 0.55, 0x5a4a32), bx(0.24, 0.12, 0.26, x, 0.06, 0.56, 0x2a2018)], { front: true }),
        ...legs('legB', 0.3, 0.88, -0.55, (x) => [bx(0.22, 0.8, 0.22, x, 0.48, -0.55, 0x5a4a32), bx(0.24, 0.12, 0.26, x, 0.06, -0.54, 0x2a2018)]),
        P('body', [0, 1.2, 0], 'body', [bx(0.9, 0.75, 1.6, 0, 1.25, 0, fur), bx(0.8, 0.16, 1.3, 0, 1.7, -0.05, 0x4f7a37), bx(0.2, 0.12, 0.2, 0.2, 1.82, 0.3, 0x5c8a3e), bx(0.24, 0.12, 0.2, -0.22, 1.82, -0.4, 0x6a9a44), bx(0.82, 0.2, 1.3, 0, 0.9, 0, 0x9a8a68), bx(0.18, 0.2, 0.18, 0, 1.5, -0.85, 0x5a4a32)]),
        P('head', [0, 1.5, 0.8], 'head', [
          bx(0.4, 0.5, 0.4, 0, 1.55, 0.85, fur), bx(0.42, 0.42, 0.6, 0, 1.75, 1.15, fur), bx(0.3, 0.26, 0.2, 0, 1.66, 1.5, 0x5a4a32), pair(0.02, 0.06, 0.06, 0.215, 1.82, 1.25, DARK), bx(0.14, 0.2, 0.1, 0, 1.48, 1.4, 0x3a3020),
          ...[1, -1].flatMap((s) => [bx(0.12, 0.4, 0.12, s * 0.15, 2.1, 1.05, BONE), bx(0.12, 0.12, 0.35, s * 0.17, 2.28, 0.85, BONE), bx(0.12, 0.35, 0.12, s * 0.2, 2.15, 0.66, BONE), bx(0.12, 0.12, 0.2, s * 0.22, 1.98, 0.74, BONE)])
        ], { parent: 'body' })
      ]
    };
  },
  stelzhuhn: () => ({
    anims: ['stehen', 'gehen', 'rennen'],
    mouth: [0, 2.08, 0.7],
    biped: true,
    parts: [
      ...legs('leg', 0.14, 1.15, 0, (x) => [bx(0.08, 1.1, 0.08, x, 0.6, 0, 0xe0a030), bx(0.12, 0.05, 0.3, x, 0.03, 0.08, 0xe0a030)]),
      P('body', [0, 1.4, 0], 'body', [bx(0.55, 0.5, 0.8, 0, 1.4, 0, 0xd9b27a), bx(0.3, 0.4, 0.15, 0, 1.65, -0.45, 0x8c5a3c), bx(0.2, 0.25, 0.12, 0, 1.85, -0.5, 0x6a4028), bx(0.45, 0.1, 0.6, 0, 1.15, 0, 0xc9a26a)]),
      ...[1, -1].map((s) => P(s > 0 ? 'wingL' : 'wingR', [s * 0.28, 1.55, 0.1], 'wing', [bx(0.06, 0.32, 0.6, s * 0.3, 1.42, 0, 0xc09a62)], { parent: 'body' })),
      P('head', [0, 1.55, 0.3], 'head', [bx(0.16, 0.5, 0.16, 0, 1.8, 0.32, 0xd9b27a), bx(0.26, 0.26, 0.3, 0, 2.12, 0.38, 0xd9b27a), bx(0.1, 0.08, 0.18, 0, 2.08, 0.6, 0xe0a030), bx(0.06, 0.12, 0.2, 0, 2.3, 0.36, 0xc83a2a), pair(0.02, 0.05, 0.05, 0.135, 2.15, 0.42, DARK)], { parent: 'body' })
    ]
  }),
  grathund: () => {
    const c = 0x4a4f5c;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 1.02, 1.35],
      glowEyes: true,
      parts: [
        ...legs('legF', 0.2, 0.7, 0.45, (x) => [bx(0.15, 0.68, 0.15, x, 0.34, 0.45, 0x2e3139)], { front: true }),
        ...legs('legB', 0.2, 0.7, -0.45, (x) => [bx(0.15, 0.68, 0.15, x, 0.34, -0.45, 0x2e3139)]),
        P('body', [0, 0.9, 0], 'body', [bx(0.55, 0.5, 1.3, 0, 0.92, 0, c), bx(0.45, 0.12, 1.0, 0, 0.66, 0, 0x3a3e48), ...[-0.45, -0.15, 0.15, 0.45].map((z, i) => bx(0.1, 0.18 + (i % 2) * 0.08, 0.1, 0, 1.25 + (i % 2) * 0.04, z, 0x9aa4b4))]),
        P('head', [0, 1.05, 0.65], 'head', [bx(0.44, 0.4, 0.42, 0, 1.1, 0.85, 0x3a3e48), bx(0.26, 0.2, 0.3, 0, 1.02, 1.2, 0x2e3139), bx(0.1, 0.06, 0.04, 0, 1.1, 1.36, 0x111111), pair(0.1, 0.18, 0.08, 0.14, 1.38, 0.8, 0x2e3139), pair(0.08, 0.05, 0.02, 0.12, 1.17, 1.065, 0xffb347, 'eye'), bx(0.18, 0.04, 0.04, 0, 0.92, 1.3, WHITE)], { parent: 'body' }),
        P('tail', [0, 1.05, -0.65], 'tail', [bx(0.14, 0.14, 0.55, 0, 1.12, -0.9, c), bx(0.1, 0.1, 0.12, 0, 1.12, -1.22, 0x9aa4b4)], { parent: 'body', i: 0 })
      ]
    };
  },
  panzerschnecke: () => ({
    anims: ['stehen', 'gehen', 'rennen'],
    mouth: [0, 0.3, 1.2],
    parts: [
      P('body', [0, 0.2, 0], 'body', [
        bx(0.7, 0.3, 1.8, 0, 0.15, 0.1, 0xb09a78), bx(0.5, 0.4, 0.4, 0, 0.35, 0.95, 0xb09a78),
        bx(1.0, 0.9, 1.0, 0, 0.75, -0.2, 0x9a6b4f), bx(1.04, 0.12, 1.04, 0, 0.55, -0.2, 0x6a4028), bx(0.7, 0.6, 0.7, 0, 1.25, -0.3, 0x7a5038), bx(0.74, 0.1, 0.74, 0, 1.12, -0.3, 0x5a3420), bx(0.4, 0.35, 0.4, 0, 1.6, -0.4, 0x9a6b4f),
        pair(0.06, 0.5, 0.5, 0.52, 0.8, -0.15, 0x6a4028), pair(0.06, 0.25, 0.25, 0.54, 0.85, -0.15, 0xb08a60), bx(0.3, 0.12, 0.3, 0.25, 1.24, 0.1, 0x8a8780), bx(0.2, 0.1, 0.25, -0.2, 0.95, 0.32, 0x8a8780)
      ]),
      ...[1, -1].map((s) => P(s > 0 ? 'stalkL' : 'stalkR', [s * 0.12, 0.55, 1.0], 'stalk', [bx(0.06, 0.45, 0.06, s * 0.12, 0.78, 1.02, 0xb09a78), bx(0.1, 0.1, 0.1, s * 0.12, 1.02, 1.04, 0x222222)], { parent: 'body' }))
    ]
  }),
  glutmaehne: () => {
    const c = 0x6b3020;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen', 'feuer'],
      mouth: [0, 1.42, 1.85],
      glowEyes: true,
      seat: { part: 'body', at: [0, 1.58, -0.2], w: 0.85 },
      parts: [
        ...legs('legF', 0.28, 0.85, 0.65, (x) => [bx(0.24, 0.85, 0.26, x, 0.43, 0.65, 0x4a2016), bx(0.28, 0.12, 0.32, x, 0.06, 0.69, 0x3a1a10)], { front: true }),
        ...legs('legB', 0.28, 0.85, -0.7, (x) => [bx(0.24, 0.85, 0.26, x, 0.43, -0.7, 0x4a2016), bx(0.28, 0.12, 0.32, x, 0.06, -0.66, 0x3a1a10)]),
        P('body', [0, 1.15, 0], 'body', [bx(0.8, 0.7, 1.9, 0, 1.15, -0.05, c), bx(0.7, 0.08, 1.6, 0, 1.53, -0.1, 0x4a2016), pair(0.02, 0.08, 1.1, 0.41, 1.15, -0.1, 0xff6a1a, 'glow'), pair(0.02, 0.06, 0.5, 0.41, 0.98, 0.2, 0xff8a2a, 'glow'), bx(0.3, 0.2, 0.5, 0, 1.6, 0.45, 0xff6a1a, 'glow')]),
        P('head', [0, 1.45, 0.9], 'head', [
          bx(0.6, 0.55, 0.6, 0, 1.55, 1.2, 0x7a3b22), bx(0.4, 0.28, 0.32, 0, 1.42, 1.6, 0x4a2016), bx(0.14, 0.08, 0.04, 0, 1.52, 1.77, 0x1a0a06), pair(0.14, 0.18, 0.1, 0.2, 1.9, 1.05, 0x3a1a10),
          pair(0.1, 0.06, 0.02, 0.16, 1.64, 1.505, 0xffd15a, 'eye'),
          bx(0.95, 0.25, 0.25, 0, 1.95, 0.9, 0xff7a2a, 'glow'), pair(0.25, 0.8, 0.25, 0.45, 1.55, 0.9, 0xff5a1a, 'glow'), bx(0.8, 0.2, 0.25, 0, 1.15, 0.9, 0xffa040, 'glow'),
          pair(0.15, 0.25, 0.15, 0.3, 2.15, 0.85, 0xffd060, 'glow'), bx(0.15, 0.3, 0.15, 0, 2.2, 0.8, 0xffd060, 'glow'), pair(0.15, 0.2, 0.15, 0.62, 1.75, 0.85, 0xffa040, 'glow')
        ], { parent: 'body' }),
        P('jaw', [0, 1.32, 1.4], 'jaw', [bx(0.36, 0.1, 0.3, 0, 1.25, 1.6, 0x3a1a10)], { parent: 'head' }),
        P('tail', [0, 1.4, -1.0], 'tail', [bx(0.12, 0.12, 0.9, 0, 1.5, -1.45, c), bx(0.2, 0.2, 0.25, 0, 1.55, -1.95, 0xffd060, 'glow')], { parent: 'body', i: 0 })
      ]
    };
  },
  raptor: () => {
    const c = 0xa8673a;
    const fea = 0xd0602a;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 1.42, 1.2],
      biped: true,
      seat: { part: 'body', at: [0, 1.32, 0], w: 0.5 },
      parts: [
        ...legs('leg', 0.18, 1.0, -0.1, (x) => [bx(0.2, 0.45, 0.32, x, 0.8, -0.08, c), bx(0.12, 0.55, 0.12, x, 0.32, -0.12, 0x8a5530), bx(0.16, 0.06, 0.3, x, 0.03, 0, 0x5a3a20), bx(0.04, 0.1, 0.08, x, 0.1, 0.14, WHITE)]),
        P('body', [0, 1.0, 0], 'body', [bx(0.45, 0.5, 1.0, 0, 1.05, 0, c), ...[-0.3, 0, 0.3].map((z) => bx(0.47, 0.08, 0.12, 0, 1.25, z, 0x5a3018)), bx(0.38, 0.1, 0.8, 0, 0.8, 0.05, 0xd8b080), bx(0.12, 0.12, 0.7, 0, 1.33, -0.05, fea)]),
        P('head', [0, 1.2, 0.45], 'head', [bx(0.22, 0.35, 0.3, 0, 1.35, 0.6, c), bx(0.28, 0.28, 0.5, 0, 1.55, 0.9, c), bx(0.06, 0.15, 0.3, 0, 1.75, 0.78, fea), pair(0.02, 0.05, 0.05, 0.145, 1.6, 0.98, 0xf0d020), bx(0.2, 0.04, 0.3, 0, 1.4, 1.0, WHITE)], { parent: 'body' }),
        P('jaw', [0, 1.45, 0.7], 'jaw', [bx(0.24, 0.08, 0.4, 0, 1.38, 0.95, 0x8a5530)], { parent: 'head' }),
        ...[1, -1].map((s) => P(s > 0 ? 'armL' : 'armR', [s * 0.2, 1.05, 0.4], 'arm', [bx(0.07, 0.3, 0.08, s * 0.2, 0.92, 0.48, c), bx(0.04, 0.25, 0.2, s * 0.24, 0.95, 0.42, fea)], { parent: 'body' })),
        P('tail1', [0, 1.1, -0.5], 'tail', [bx(0.3, 0.3, 0.8, 0, 1.12, -0.9, c), bx(0.32, 0.06, 0.12, 0, 1.28, -0.9, 0x5a3018)], { parent: 'body', i: 0 }),
        P('tail2', [0, 1.12, -1.3], 'tail', [bx(0.16, 0.16, 0.9, 0, 1.14, -1.75, c), bx(0.04, 0.18, 0.3, 0, 1.2, -2.1, fea)], { parent: 'tail1', i: 1 })
      ]
    };
  },
  trex: () => {
    const c = 0x74784a;
    const d = 0x45482a;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 3.9, 3.6],
      biped: true,
      seat: { part: 'body', at: [0, 4.07, 0.5], w: 1.5 },
      parts: [
        ...legs('leg', 0.55, 2.9, -0.3, (x) => [bx(0.65, 1.4, 1.0, x, 2.3, -0.3, c), bx(0.45, 1.3, 0.5, x, 0.95, -0.45, c), bx(0.6, 0.25, 0.9, x, 0.13, -0.25, 0x4a4630), bx(0.1, 0.12, 0.16, x, 0.1, 0.25, WHITE)]),
        P('body', [0, 3.0, 0], 'body', [bx(1.4, 1.7, 3.0, 0, 3.2, 0, c), bx(1.2, 0.3, 2.4, 0, 2.3, 0.2, 0xa09a70), ...[-1, -0.3, 0.4, 1.1].map((z) => bx(1.42, 0.2, 0.3, 0, 3.95, z, d)), ...[-0.8, 0, 0.8].map((z) => bx(0.2, 0.15, 0.3, 0, 4.12, z, d))]),
        P('head', [0, 3.7, 1.4], 'head', [bx(1.0, 1.1, 0.9, 0, 3.9, 1.7, c), bx(1.1, 1.0, 1.8, 0, 4.35, 2.6, c), bx(0.9, 0.15, 1.2, 0, 4.9, 2.9, d), pair(0.02, 0.12, 0.12, 0.56, 4.55, 2.3, 0xf0c020), pair(0.12, 0.1, 0.3, 0.45, 4.85, 2.2, d), bx(0.9, 0.15, 1.4, 0, 3.8, 2.85, WHITE)], { parent: 'body' }),
        P('jaw', [0, 3.9, 1.9], 'jaw', [bx(0.95, 0.35, 1.5, 0, 3.6, 2.65, 0x4a4630), bx(0.85, 0.12, 1.3, 0, 3.82, 2.7, WHITE)], { parent: 'head' }),
        ...[1, -1].map((s) => P(s > 0 ? 'armL' : 'armR', [s * 0.6, 2.9, 1.2], 'arm', [bx(0.16, 0.5, 0.16, s * 0.6, 2.65, 1.35, c)], { parent: 'body' })),
        P('tail1', [0, 3.4, -1.5], 'tail', [bx(1.0, 1.0, 2.2, 0, 3.4, -2.6, c), bx(1.02, 0.15, 0.3, 0, 3.85, -2.3, d)], { parent: 'body', i: 0 }),
        P('tail2', [0, 3.35, -3.7], 'tail', [bx(0.55, 0.55, 2.4, 0, 3.3, -4.9, c), bx(0.57, 0.1, 0.3, 0, 3.55, -4.6, d)], { parent: 'tail1', i: 1 })
      ]
    };
  },
  parasaurolophus: () => {
    const c = 0x5f7a3a;
    const o = 0xb06a30;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'bruellen', 'fressen'],
      mouth: [0, 3.1, 2.9],
      seat: { part: 'body', at: [0, 2.72, 0], w: 1.0 },
      parts: [
        ...legs('legB', 0.45, 2.0, -0.5, (x) => [bx(0.45, 1.0, 0.7, x, 1.6, -0.5, c), bx(0.32, 1.1, 0.35, x, 0.6, -0.6, c), bx(0.4, 0.15, 0.55, x, 0.08, -0.5, 0x4a5a2a)]),
        ...legs('legF', 0.32, 1.65, 0.85, (x) => [bx(0.22, 1.6, 0.22, x, 0.82, 0.9, c), bx(0.28, 0.1, 0.3, x, 0.05, 0.95, 0x4a5a2a)], { front: true }),
        P('body', [0, 2.0, 0], 'body', [bx(1.0, 1.1, 2.5, 0, 2.15, 0, c), bx(0.9, 0.2, 2.0, 0, 1.55, 0.1, 0xb0b080), ...[-0.8, -0.2, 0.4].map((z) => bx(1.02, 0.12, 0.25, 0, 2.68, z, o))]),
        P('neck', [0, 2.4, 1.2], 'neck', [bx(0.4, 0.5, 0.9, 0, 2.6, 1.55, c), bx(0.36, 0.45, 0.5, 0, 2.95, 1.9, c), bx(0.4, 0.4, 0.7, 0, 3.2, 2.25, c), bx(0.3, 0.2, 0.3, 0, 3.08, 2.7, 0x8a7a50), bx(0.16, 0.18, 0.5, 0, 3.45, 2.05, o), bx(0.16, 0.18, 0.5, 0, 3.6, 1.65, o), bx(0.16, 0.18, 0.4, 0, 3.72, 1.25, 0xc87a38), pair(0.02, 0.06, 0.06, 0.205, 3.28, 2.3, DARK)], { parent: 'body' }),
        P('tail1', [0, 2.3, -1.25], 'tail', [bx(0.6, 0.6, 2.0, 0, 2.3, -2.2, c), bx(0.62, 0.1, 0.25, 0, 2.6, -1.8, o)], { parent: 'body', i: 0 }),
        P('tail2', [0, 2.25, -3.2], 'tail', [bx(0.3, 0.3, 1.6, 0, 2.2, -4.0, c)], { parent: 'tail1', i: 1 })
      ]
    };
  },
  triceratops: () => {
    const c = 0x8a6a42;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 1.5, 3.0],
      seat: { part: 'body', at: [0, 2.62, -0.3], w: 1.45 },
      parts: [
        ...legs('legF', 0.6, 1.2, 1.0, (x) => [bx(0.45, 1.2, 0.45, x, 0.6, 1.0, c), bx(0.5, 0.12, 0.55, x, 0.06, 1.05, 0x5a4630)], { front: true }),
        ...legs('legB', 0.62, 1.4, -0.9, (x) => [bx(0.5, 1.4, 0.55, x, 0.7, -0.9, c), bx(0.55, 0.12, 0.6, x, 0.06, -0.85, 0x5a4630)]),
        P('body', [0, 1.8, 0], 'body', [bx(1.6, 1.4, 3.0, 0, 1.85, -0.1, c), bx(1.4, 0.2, 2.4, 0, 1.15, 0, 0xb09a70), bx(1.5, 0.12, 2.6, 0, 2.58, -0.1, 0x6a5032)]),
        P('head', [0, 1.8, 1.5], 'head', [
          bx(1.0, 0.9, 1.1, 0, 1.75, 2.0, c), bx(0.5, 0.4, 0.5, 0, 1.5, 2.7, 0x5a4630), bx(0.14, 0.3, 0.14, 0, 1.95, 2.6, BONE),
          bx(2.0, 1.5, 0.25, 0, 2.45, 1.5, 0xa85a30), bx(1.6, 1.1, 0.05, 0, 2.45, 1.64, 0xd8902a), bx(0.6, 0.5, 0.06, 0, 2.45, 1.67, 0x3a6a8a),
          ...[-0.8, -0.4, 0, 0.4, 0.8].map((x) => bx(0.18, 0.18, 0.18, x, 3.22, 1.5, BONE)), pair(0.18, 0.18, 0.18, 1.05, 2.6, 1.5, BONE),
          ...[1, -1].flatMap((s) => [bx(0.14, 0.14, 0.5, s * 0.3, 2.25, 2.3, BONE), bx(0.12, 0.12, 0.5, s * 0.3, 2.4, 2.75, BONE)]),
          pair(0.02, 0.08, 0.08, 0.505, 1.95, 2.15, DARK)
        ], { parent: 'body' }),
        P('tail', [0, 1.9, -1.6], 'tail', [bx(0.6, 0.6, 1.8, 0, 1.85, -2.5, c)], { parent: 'body', i: 0 })
      ]
    };
  },
  stegosaurus: () => {
    const c = 0x6a7452;
    const pl = 0xc8602a;
    const plates: Bx[] = [];
    [-1.4, -0.95, -0.5, -0.05, 0.4, 0.85, 1.25].forEach((z, i) => {
      const h = 0.4 + Math.sin(((i + 0.5) / 7) * Math.PI) * 0.45;
      plates.push(bx(0.1, h, 0.45, i % 2 ? 0.2 : -0.2, 2.68 + h / 2, z, pl));
    });
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff'],
      mouth: [0, 1.4, 2.8],
      seat: { part: 'body', at: [0, 2.74, 0.1], w: 1.1 },
      parts: [
        ...legs('legF', 0.45, 1.1, 1.0, (x) => [bx(0.35, 1.1, 0.4, x, 0.55, 1.0, c)], { front: true }),
        ...legs('legB', 0.55, 1.6, -0.8, (x) => [bx(0.5, 1.6, 0.55, x, 0.8, -0.8, c)]),
        P('body', [0, 2.0, 0], 'body', [bx(1.3, 1.4, 3.0, 0, 2.0, -0.1, c), bx(1.1, 0.2, 2.4, 0, 1.32, 0, 0xa0a080), ...plates]),
        P('head', [0, 1.7, 1.5], 'head', [bx(0.4, 0.4, 0.6, 0, 1.6, 1.8, c), bx(0.4, 0.36, 0.6, 0, 1.45, 2.3, c), bx(0.3, 0.2, 0.2, 0, 1.35, 2.65, 0x4a4630), pair(0.02, 0.06, 0.06, 0.205, 1.52, 2.35, DARK)], { parent: 'body' }),
        P('tail1', [0, 2.2, -1.6], 'tail', [bx(0.6, 0.6, 1.6, 0, 2.1, -2.4, c), bx(0.08, 0.35, 0.35, 0, 2.55, -2.2, pl)], { parent: 'body', i: 0 }),
        P('tail2', [0, 2.0, -3.2], 'tail', [bx(0.35, 0.35, 1.4, 0, 1.9, -3.9, c), pair(0.7, 0.08, 0.08, 0.5, 2.1, -4.1, BONE), pair(0.6, 0.08, 0.08, 0.45, 2.05, -4.5, BONE)], { parent: 'tail1', i: 1 })
      ]
    };
  },
  brachiosaurus: () => {
    const c = 0x6f7f88;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'fressen', 'bruellen'],
      mouth: [0, 9.6, 4.7],
      seat: { part: 'body', at: [0, 5.42, -0.3], w: 2.4 },
      parts: [
        ...legs('legF', 0.8, 3.4, 1.5, (x) => [bx(0.7, 3.4, 0.7, x, 1.7, 1.5, c), bx(0.8, 0.2, 0.8, x, 0.1, 1.55, 0x5a6a70)], { front: true }),
        ...legs('legB', 0.8, 3.1, -1.6, (x) => [bx(0.75, 3.1, 0.8, x, 1.55, -1.6, c), bx(0.85, 0.2, 0.85, x, 0.1, -1.55, 0x5a6a70)]),
        P('body', [0, 4.0, 0], 'body', [bx(2.2, 2.2, 4.4, 0, 4.3, 0, c), bx(2.0, 0.5, 1.6, 0, 5.6, 1.2, c), bx(2.0, 0.3, 3.6, 0, 3.25, 0, 0xa0aab0), ...[[0.5, -1.2], [-0.6, 0.3], [0.3, 1.4], [-0.4, -1.8]].map(([x, z]) => bx(0.5, 0.06, 0.6, x, 5.42, z, 0x55626a))]),
        P('neck', [0, 5.2, 2.0], 'neck', [bx(0.8, 1.6, 0.8, 0, 6.0, 2.4, c), bx(0.7, 1.6, 0.7, 0, 7.4, 2.9, c), bx(0.6, 1.6, 0.6, 0, 8.8, 3.3, c), bx(0.7, 0.6, 1.2, 0, 9.8, 3.8, c), bx(0.5, 0.35, 0.4, 0, 9.65, 4.5, c), bx(0.5, 0.3, 0.5, 0, 10.2, 3.6, 0x5a6a70), pair(0.02, 0.08, 0.08, 0.355, 9.95, 3.8, DARK)], { parent: 'body' }),
        P('tail1', [0, 4.4, -2.2], 'tail', [bx(1.0, 1.0, 2.4, 0, 4.2, -3.4, c)], { parent: 'body', i: 0 }),
        P('tail2', [0, 4.0, -4.6], 'tail', [bx(0.5, 0.5, 2.6, 0, 3.6, -5.9, c)], { parent: 'tail1', i: 1 })
      ]
    };
  },
  federschlange: () => {
    const g = 0x1fa070;
    const t = 0x2ac0e0;
    const r = 0xd03a2a;
    const y = 0xf0c020;
    const segs: PartSpec[] = [];
    let parent = 'body';
    let z = -0.1;
    const sizes = [0.46, 0.42, 0.36, 0.3, 0.22];
    sizes.forEach((s, i) => {
      const yy = 0.8 - i * 0.05;
      const b = [bx(s, s, 0.8, 0, yy - 0.02, z - 0.4, g)];
      if (i % 2 === 0) b.push(bx(s + 0.02, 0.06, 0.2, 0, yy + s / 2 - 0.02, z - 0.4, y));
      if (i === sizes.length - 1) b.push(bx(0.7, 0.06, 0.5, 0, yy, z - 1.0, t), bx(0.4, 0.06, 0.4, 0, yy + 0.02, z - 1.35, r));
      segs.push(P(`seg${i + 1}`, [0, yy, z], 'seg', b, { parent, i }));
      parent = `seg${i + 1}`;
      z -= 0.8;
    });
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen', 'fliegen'],
      mouth: [0, 0.85, 1.7],
      foldBack: true,
      seat: { part: 'body', at: [0, 1.06, 0.25], w: 0.6 },
      parts: [
        P('body', [0, 0.8, 0.3], 'body', [bx(0.5, 0.5, 0.8, 0, 0.8, 0.3, g), bx(0.4, 0.1, 0.7, 0, 0.52, 0.3, 0xe8d060), bx(0.7, 0.7, 0.2, 0, 0.9, 0.75, r), bx(0.9, 0.15, 0.15, 0, 1.25, 0.75, y)]),
        P('head', [0, 0.9, 0.8], 'head', [bx(0.45, 0.4, 0.6, 0, 0.95, 1.1, g), bx(0.35, 0.25, 0.3, 0, 0.88, 1.5, 0x178a5e), bx(0.1, 0.35, 0.5, 0, 1.32, 0.95, t), pair(0.08, 0.3, 0.4, 0.15, 1.25, 0.85, r), pair(0.02, 0.06, 0.06, 0.235, 1.02, 1.2, y), pair(0.04, 0.1, 0.04, 0.1, 0.72, 1.6, WHITE)], { parent: 'body' }),
        P('jaw', [0, 0.82, 1.25], 'jaw', [bx(0.3, 0.1, 0.4, 0, 0.76, 1.45, 0x178a5e)], { parent: 'head' }),
        ...segs,
        ...wings(0.25, 0.95, 0.3, (s) => [bx(1.5, 0.08, 0.6, s * 1.0, 0.95, 0.3, g), bx(1.5, 0.06, 0.3, s * 1.0, 0.94, -0.1, t), bx(1.2, 0.05, 0.25, s * 0.9, 0.93, -0.35, r)], 1.75, (s) => [bx(1.2, 0.06, 0.5, s * 2.35, 0.95, 0.2, t), bx(1.0, 0.05, 0.3, s * 2.3, 0.94, -0.15, y)])
      ]
    };
  },
  kondor: () => {
    const k = 0x16161a;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen', 'fliegen'],
      mouth: [0, 1.88, 1.25],
      biped: true,
      foldBack: true,
      seat: { part: 'body', at: [0, 1.63, -0.1], w: 0.75 },
      parts: [
        ...legs('leg', 0.18, 0.8, 0, (x) => [bx(0.1, 0.75, 0.1, x, 0.42, 0, 0x8a8a80), bx(0.2, 0.06, 0.28, x, 0.03, 0.08, 0x6a6a60)]),
        P('body', [0, 1.2, 0], 'body', [bx(0.75, 0.75, 1.2, 0, 1.25, 0, k), bx(0.6, 0.3, 0.25, 0, 1.55, 0.6, 0xf0f0ea), bx(0.6, 0.1, 0.6, 0, 1.15, -0.85, k)]),
        P('head', [0, 1.6, 0.7], 'head', [bx(0.2, 0.3, 0.2, 0, 1.75, 0.78, 0xc06a5a), bx(0.26, 0.24, 0.34, 0, 1.95, 0.9, 0xc06a5a), bx(0.12, 0.14, 0.18, 0, 1.9, 1.12, 0xe0d8c0), bx(0.1, 0.08, 0.06, 0, 1.82, 1.2, 0x3a3a3a), bx(0.12, 0.08, 0.12, 0, 2.1, 0.92, 0x8a3a2a), pair(0.02, 0.05, 0.05, 0.135, 1.98, 0.95, 0x8a1a10)], { parent: 'body' }),
        ...wings(0.38, 1.45, 0.1, (s) => [bx(1.4, 0.1, 0.9, s * 1.08, 1.45, 0.05, k), bx(1.3, 0.11, 0.25, s * 1.05, 1.46, -0.25, 0xe8e8e0)], 1.78, (s) => [bx(1.3, 0.08, 0.7, s * 2.43, 1.45, 0, k), ...[0.2, 0, -0.2, -0.4].map((z) => bx(0.5, 0.06, 0.12, s * 3.3, 1.45, z, 0x101014))])
      ]
    };
  },
  jaguargeist: () => {
    const c = 0x1c1c26;
    const sp = 0x2ae0d0;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 1.08, 1.45],
      glowEyes: true,
      seat: { part: 'body', at: [0, 1.29, -0.15], w: 0.6 },
      parts: [
        ...legs('legF', 0.2, 0.7, 0.55, (x) => [bx(0.18, 0.7, 0.2, x, 0.35, 0.55, c), bx(0.2, 0.08, 0.24, x, 0.04, 0.58, 0x101016)], { front: true }),
        ...legs('legB', 0.2, 0.7, -0.55, (x) => [bx(0.18, 0.7, 0.2, x, 0.35, -0.55, c), bx(0.2, 0.08, 0.24, x, 0.04, -0.52, 0x101016)]),
        P('body', [0, 0.95, 0], 'body', [
          bx(0.6, 0.6, 1.6, 0, 0.98, 0, c),
          ...[[1.05, -0.5], [0.9, -0.1], [1.1, 0.3], [0.85, 0.55]].flatMap(([y, z]) => pair(0.02, 0.14, 0.14, 0.305, y, z, sp, 'glow')),
          ...[[0.12, -0.4], [-0.1, 0], [0.1, 0.45]].map(([x, z]) => bx(0.14, 0.02, 0.14, x, 1.285, z, sp, 'glow'))
        ]),
        P('head', [0, 1.15, 0.8], 'head', [bx(0.5, 0.45, 0.5, 0, 1.2, 1.0, 0x24242e), bx(0.3, 0.22, 0.25, 0, 1.08, 1.33, 0x2e2e3a), pair(0.12, 0.15, 0.08, 0.17, 1.5, 0.9, c), pair(0.09, 0.05, 0.02, 0.13, 1.28, 1.255, 0xffd040, 'eye'), bx(0.04, 0.18, 0.02, 0, 1.32, 1.255, sp, 'glow')], { parent: 'body' }),
        P('jaw', [0, 1.0, 1.15], 'jaw', [bx(0.26, 0.08, 0.22, 0, 0.97, 1.32, 0x2e2e3a)], { parent: 'head' }),
        P('tail1', [0, 1.15, -0.8], 'tail', [bx(0.12, 0.12, 0.8, 0, 1.2, -1.2, c)], { parent: 'body', i: 0 }),
        P('tail2', [0, 1.2, -1.6], 'tail', [bx(0.1, 0.1, 0.6, 0, 1.25, -1.9, c), bx(0.14, 0.14, 0.14, 0, 1.25, -2.25, sp, 'glow')], { parent: 'tail1', i: 1 })
      ]
    };
  },
  ahuizotl: () => {
    const c = 0x233848;
    const hand = 0x6a5a5a;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff'],
      mouth: [0, 0.6, 0.95],
      glowEyes: true,
      parts: [
        ...legs('legF', 0.15, 0.42, 0.3, (x) => [bx(0.1, 0.42, 0.12, x, 0.21, 0.3, 0x1a2a36), bx(0.14, 0.05, 0.16, x, 0.025, 0.33, hand)], { front: true }),
        ...legs('legB', 0.15, 0.42, -0.3, (x) => [bx(0.1, 0.42, 0.12, x, 0.21, -0.3, 0x1a2a36), bx(0.14, 0.05, 0.16, x, 0.025, -0.27, hand)]),
        P('body', [0, 0.6, 0], 'body', [bx(0.45, 0.4, 0.9, 0, 0.6, 0, c), ...[-0.3, -0.05, 0.2].flatMap((z) => [bx(0.06, 0.14, 0.06, 0.1, 0.86, z, 0x34586e), bx(0.06, 0.12, 0.06, -0.1, 0.85, z + 0.1, 0x34586e)])]),
        P('head', [0, 0.65, 0.45], 'head', [bx(0.36, 0.32, 0.36, 0, 0.68, 0.6, c), bx(0.2, 0.14, 0.2, 0, 0.6, 0.85, 0x1a2a36), pair(0.08, 0.12, 0.06, 0.12, 0.9, 0.55, c), pair(0.05, 0.04, 0.02, 0.1, 0.74, 0.785, 0xe0f040, 'eye')], { parent: 'body' }),
        P('tail1', [0, 0.65, -0.45], 'tail', [bx(0.12, 0.12, 0.6, 0, 0.7, -0.75, c)], { parent: 'body', i: 0 }),
        P('tail2', [0, 0.72, -1.05], 'tail', [bx(0.1, 0.1, 0.5, 0, 0.78, -1.3, c), bx(0.18, 0.06, 0.18, 0, 0.8, -1.62, hand), ...[-0.07, -0.025, 0.025, 0.07].map((x) => bx(0.03, 0.03, 0.14, x, 0.8, -1.78, hand)), bx(0.12, 0.03, 0.03, 0.12, 0.8, -1.58, hand)], { parent: 'tail1', i: 1 })
      ]
    };
  },
  amaru: () => {
    const c = 0x6e6a62;
    const cu = 0xc87533;
    const cr = 0x2ae0d0;
    return {
      anims: ['stehen', 'gehen', 'rennen', 'angriff', 'bruellen'],
      mouth: [0, 1.1, 2.6],
      glowEyes: true,
      parts: [
        ...legs('legF', 0.5, 0.75, 0.7, (x) => [bx(0.3, 0.75, 0.35, x, 0.38, 0.75, 0x5e5a52), bx(0.36, 0.1, 0.42, x, 0.05, 0.8, 0x3a3632)], { front: true }),
        P('body', [0, 1.0, 0.6], 'body', [bx(1.0, 1.0, 1.4, 0, 1.05, 0.6, c), bx(0.8, 0.12, 1.2, 0, 1.6, 0.6, cu), bx(0.18, 0.4, 0.18, 0, 1.85, 0.9, cr, 'glow'), bx(0.16, 0.3, 0.16, 0, 1.8, 0.3, cr, 'glow')]),
        P('head', [0, 1.2, 1.3], 'head', [bx(0.8, 0.7, 0.9, 0, 1.3, 1.7, c), bx(0.6, 0.45, 0.5, 0, 1.15, 2.3, 0x5e5a52), pair(0.12, 0.5, 0.12, 0.3, 1.9, 1.5, 0xd8c080), pair(0.12, 0.12, 0.35, 0.3, 2.12, 1.3, 0xd8c080), pair(0.02, 0.1, 0.14, 0.405, 1.45, 1.9, cr, 'eye'), pair(0.5, 0.04, 0.04, 0.5, 1.1, 2.4, 0xd8c080)], { parent: 'body' }),
        P('jaw', [0, 1.0, 1.9], 'jaw', [bx(0.55, 0.2, 0.55, 0, 0.92, 2.25, 0x5e5a52), bx(0.45, 0.06, 0.4, 0, 1.04, 2.3, WHITE)], { parent: 'head' }),
        P('seg1', [0, 1.0, -0.1], 'seg', [bx(0.9, 0.9, 1.2, 0, 1.0, -0.7, c), bx(0.7, 0.1, 1.0, 0, 1.5, -0.7, cu), bx(0.16, 0.35, 0.16, 0, 1.7, -0.7, cr, 'glow')], { parent: 'body', i: 0 }),
        ...legs('legB', 0.45, 0.7, -0.9, (x) => [bx(0.28, 0.7, 0.32, x, 0.35, -0.9, 0x5e5a52), bx(0.34, 0.1, 0.4, x, 0.05, -0.85, 0x3a3632)], { parent: 'seg1' }),
        P('seg2', [0, 0.95, -1.3], 'seg', [bx(0.75, 0.75, 1.2, 0, 0.9, -1.9, c), bx(0.6, 0.1, 1.0, 0, 1.32, -1.9, cu), bx(0.14, 0.3, 0.14, 0, 1.5, -1.9, cr, 'glow')], { parent: 'seg1', i: 1 }),
        P('seg3', [0, 0.85, -2.5], 'seg', [bx(0.55, 0.55, 1.2, 0, 0.8, -3.1, c), bx(0.45, 0.08, 1.0, 0, 1.1, -3.1, cu)], { parent: 'seg2', i: 2 }),
        P('seg4', [0, 0.75, -3.7], 'seg', [bx(0.35, 0.35, 1.0, 0, 0.7, -4.2, c), bx(0.06, 0.9, 0.7, 0, 0.8, -4.9, 0x1f9e96), bx(0.06, 0.5, 0.4, 0, 0.8, -5.35, cr)], { parent: 'seg3', i: 3 })
      ]
    };
  }
};

// ---------------------------------------------------------------------------------------------------------------
// Geometrie

const UV_PER_M = 3;

function boxGeometry(boxes: Bx[], origin: V3): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  for (const b of boxes) {
    const [w, h, d] = b.s;
    const x0 = b.p[0] - w / 2 - origin[0];
    const y0 = b.p[1] - h / 2 - origin[1];
    const z0 = b.p[2] - d / 2 - origin[2];
    const x1 = x0 + w;
    const y1 = y0 + h;
    const z1 = z0 + d;
    c.setHex(b.c);
    const minD = Math.min(w, h, d);
    // Abgerundete Kanten: grössere Kästen bekommen eine Fase, kleine Details (Augen, Krallen) bleiben scharf
    void minD;
    const bv = 0; // harte Blockkanten (Momiks Wunsch), Detail kommt aus feinen Würfeln (voxelGeometry)
    const xi0 = x0 + bv, xi1 = x1 - bv, yi0 = y0 + bv, yi1 = y1 - bv, zi0 = z0 + bv, zi1 = z1 - bv;
    // Gegenschattierung: oben heller, unten dunkler (wie Licht von oben und Schatten am Bauch)
    const tone = (y: number, shade: number) => (b.glow ? 1 : shade * (0.78 + 0.24 * ((y - y0) / Math.max(0.01, h))));
    const tmp = new THREE.Vector3();
    const tmp2 = new THREE.Vector3();
    const poly = (vs: number[][], n: number[], shade: number, uL: number, vL: number) => {
      // Windung prüfen: Dreiecke müssen von aussen gegen den Uhrzeigersinn laufen
      tmp.set(vs[1][0] - vs[0][0], vs[1][1] - vs[0][1], vs[1][2] - vs[0][2]);
      tmp2.set(vs[2][0] - vs[0][0], vs[2][1] - vs[0][1], vs[2][2] - vs[0][2]);
      const flip = tmp.cross(tmp2).dot(new THREE.Vector3(n[0], n[1], n[2])) < 0;
      const order = flip ? [...vs].reverse() : vs;
      const base = pos.length / 3;
      const u = Math.max(1, Math.round(uL * UV_PER_M * 4)) / 4;
      const vv = Math.max(1, Math.round(vL * UV_PER_M * 4)) / 4;
      const uvs = [[0, 0], [u, 0], [u, vv], [0, vv]];
      order.forEach((v, k) => {
        pos.push(v[0], v[1], v[2]);
        nor.push(n[0], n[1], n[2]);
        uv.push(uvs[k][0], uvs[k][1]);
        const t = tone(v[1], shade);
        col.push(c.r * t, c.g * t, c.b * t);
      });
      if (order.length === 4) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else idx.push(base, base + 1, base + 2);
    };
    // Sechs Hauptflächen (um die Fase verkleinert)
    poly([[xi0, y1, zi1], [xi1, y1, zi1], [xi1, y1, zi0], [xi0, y1, zi0]], [0, 1, 0], 1, w, d);
    poly([[xi0, y0, zi0], [xi1, y0, zi0], [xi1, y0, zi1], [xi0, y0, zi1]], [0, -1, 0], 0.62, w, d);
    poly([[xi0, yi0, z1], [xi1, yi0, z1], [xi1, yi1, z1], [xi0, yi1, z1]], [0, 0, 1], 0.92, w, h);
    poly([[xi1, yi0, z0], [xi0, yi0, z0], [xi0, yi1, z0], [xi1, yi1, z0]], [0, 0, -1], 0.92, w, h);
    poly([[x1, yi0, zi1], [x1, yi0, zi0], [x1, yi1, zi0], [x1, yi1, zi1]], [1, 0, 0], 0.84, d, h);
    poly([[x0, yi0, zi0], [x0, yi0, zi1], [x0, yi1, zi1], [x0, yi1, zi0]], [-1, 0, 0], 0.84, d, h);
    if (bv > 0) {
      const r2 = Math.SQRT1_2;
      const r3 = 1 / Math.sqrt(3);
      // Zwölf Kantenstreifen
      for (const sy of [1, -1])
        for (const sz of [1, -1]) {
          const y = sy > 0 ? y1 : y0, yi = sy > 0 ? yi1 : yi0, z = sz > 0 ? z1 : z0, zi = sz > 0 ? zi1 : zi0;
          poly([[xi0, y, zi], [xi1, y, zi], [xi1, yi, z], [xi0, yi, z]], [0, sy * r2, sz * r2], sy > 0 ? 0.97 : 0.74, w, bv);
        }
      for (const sy of [1, -1])
        for (const sx of [1, -1]) {
          const y = sy > 0 ? y1 : y0, yi = sy > 0 ? yi1 : yi0, x = sx > 0 ? x1 : x0, xi = sx > 0 ? xi1 : xi0;
          poly([[xi, y, zi0], [xi, y, zi1], [x, yi, zi1], [x, yi, zi0]], [sx * r2, sy * r2, 0], sy > 0 ? 0.93 : 0.7, d, bv);
        }
      for (const sx of [1, -1])
        for (const sz of [1, -1]) {
          const x = sx > 0 ? x1 : x0, xi = sx > 0 ? xi1 : xi0, z = sz > 0 ? z1 : z0, zi = sz > 0 ? zi1 : zi0;
          poly([[x, yi0, zi], [x, yi1, zi], [xi, yi1, z], [xi, yi0, z]], [sx * r2, 0, sz * r2], 0.88, h, bv);
        }
      // Acht Eckdreiecke
      for (const sx of [1, -1])
        for (const sy of [1, -1])
          for (const sz of [1, -1]) {
            const x = sx > 0 ? x1 : x0, xi = sx > 0 ? xi1 : xi0, y = sy > 0 ? y1 : y0, yi = sy > 0 ? yi1 : yi0, z = sz > 0 ? z1 : z0, zi = sz > 0 ? zi1 : zi0;
            poly([[x, yi, zi], [xi, y, zi], [xi, yi, z]], [sx * r3, sy * r3, sz * r3], sy > 0 ? 0.92 : 0.7, bv, bv);
          }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Kantenlänge der feinen Würfel, aus denen Tiere und Spielfigur bestehen */
export const VOX = 1 / 16;

function vhash(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Baut die Kästen eines Teils aus vielen kleinen Würfeln (VOX): jeder Würfel bekommt eine eigene, leicht
 * schwankende Farbe, grosse Kästen verlieren ihre äussersten Kantenwürfel (Stufenkante statt Rundung),
 * und es entstehen nur Flächen, die nach aussen zeigen.
 */
function voxelGeometry(boxes: Bx[], origin: V3): THREE.BufferGeometry {
  const S = VOX;
  let mnx = Infinity, mny = Infinity, mnz = Infinity, mxx = -Infinity, mxy = -Infinity, mxz = -Infinity;
  for (const b of boxes) {
    const hx = Math.max(b.s[0], S) / 2, hy = Math.max(b.s[1], S) / 2, hz = Math.max(b.s[2], S) / 2;
    mnx = Math.min(mnx, b.p[0] - hx); mxx = Math.max(mxx, b.p[0] + hx);
    mny = Math.min(mny, b.p[1] - hy); mxy = Math.max(mxy, b.p[1] + hy);
    mnz = Math.min(mnz, b.p[2] - hz); mxz = Math.max(mxz, b.p[2] + hz);
  }
  const i0 = Math.floor(mnx / S), j0 = Math.floor(mny / S), k0 = Math.floor(mnz / S);
  const nx = Math.ceil(mxx / S) - i0 + 1, ny = Math.ceil(mxy / S) - j0 + 1, nz = Math.ceil(mxz / S) - k0 + 1;
  const grid = new Int32Array(nx * ny * nz).fill(-1);
  const at = (i: number, j: number, k: number) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : grid[(k * ny + j) * nx + i]);
  boxes.forEach((b, bi) => {
    // Dünne Teile (Augen, Streifen) mindestens einen Würfel dick, damit sie nicht verschwinden
    const hx = Math.max(b.s[0], S * 1.01) / 2, hy = Math.max(b.s[1], S * 1.01) / 2, hz = Math.max(b.s[2], S * 1.01) / 2;
    const big = Math.min(b.s[0], b.s[1], b.s[2]) >= 0.3 && !b.eye;
    const a0 = Math.round((b.p[0] - hx) / S), a1 = Math.round((b.p[0] + hx) / S) - 1;
    const b0 = Math.round((b.p[1] - hy) / S), b1 = Math.round((b.p[1] + hy) / S) - 1;
    const c0 = Math.round((b.p[2] - hz) / S), c1 = Math.round((b.p[2] + hz) / S) - 1;
    for (let k = c0; k <= Math.max(c0, c1); k++)
      for (let j = b0; j <= Math.max(b0, b1); j++)
        for (let i = a0; i <= Math.max(a0, a1); i++) {
          if (big) {
            // Stufenkante: Würfel, die auf zwei Achsen am Rand liegen, fallen weg (auf drei Achsen auch der zweitäusserste)
            const ex = i === a0 || i === a1 ? 1 : 0, ey = j === b0 || j === b1 ? 1 : 0, ez = k === c0 || k === c1 ? 1 : 0;
            if (ex + ey + ez >= 2) continue;
          }
          const gi = i - i0, gj = j - j0, gk = k - k0;
          if (gi < 0 || gj < 0 || gk < 0 || gi >= nx || gj >= ny || gk >= nz) continue;
          grid[(gk * ny + gj) * nx + gi] = bi;
        }
  });
  // Fell, Schuppen und Moos: einzelne Würfel stehen aus der Fläche grosser Kästen heraus
  const bumps: [number, number][] = [];
  for (let gk = 1; gk < nz - 1; gk++)
    for (let gj = 1; gj < ny - 1; gj++)
      for (let gi = 1; gi < nx - 1; gi++) {
        const bi = grid[(gk * ny + gj) * nx + gi];
        if (bi < 0 || boxes[bi].eye || boxes[bi].glow) continue;
        const bs = boxes[bi].s;
        if (Math.min(bs[0], bs[2]) < 0.3) continue;
        const h = vhash(gi + i0 + 7, gj + j0, gk + k0 + 3);
        const up = (gk * ny + gj + 1) * nx + gi;
        if (grid[up] < 0 && h < 0.12) bumps.push([up, bi]);
        else if (h > 0.985 && Math.min(...bs) >= 0.3) {
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const n = (( gk + dz) * ny + gj) * nx + gi + dx;
            if (grid[n] < 0) { bumps.push([n, bi]); break; }
          }
        }
      }
  for (const [n, bi] of bumps) grid[n] = bi;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  const FACES: [number, number, number, number[][], number][] = [
    [0, 1, 0, [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], 1],
    [0, -1, 0, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], 0.62],
    [0, 0, 1, [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], 0.9],
    [0, 0, -1, [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], 0.9],
    [1, 0, 0, [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], 0.82],
    [-1, 0, 0, [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], 0.82]
  ];
  const yLo = mny, yHi = Math.max(mny + 0.01, mxy);
  for (let gk = 0; gk < nz; gk++)
    for (let gj = 0; gj < ny; gj++)
      for (let gi = 0; gi < nx; gi++) {
        const bi = grid[(gk * ny + gj) * nx + gi];
        if (bi < 0) continue;
        const b = boxes[bi];
        const i = gi + i0, j = gj + j0, k = gk + k0;
        const x = i * S - origin[0], y = j * S - origin[1], z = k * S - origin[2];
        // Farbe pro Würfel: leichtes Rauschen, ab und zu ein dunklerer Fleck, oben heller als am Bauch
        const r = vhash(i, j, k);
        const spot = vhash(i >> 2, j >> 2, k >> 2) < 0.18 ? 0.88 : 1;
        const hgt = 0.8 + 0.26 * ((j * S - yLo) / (yHi - yLo));
        const tint = b.eye ? 1 : b.glow ? 0.85 + r * 0.3 : (0.84 + r * 0.3) * spot * hgt;
        c.setHex(b.c);
        for (const [fx, fy, fz, quad, shade] of FACES) {
          const oi = gi + fx, oj = gj + fy, ok = gk + fz;
          if (at(oi, oj, ok) >= 0) continue;
          const base = pos.length / 3;
          const aos: number[] = [];
          for (const q of quad) {
            // Würfel-Verdeckung je Ecke: Nachbarn in der Schicht vor der Fläche dunkeln Kerben und Ränder ab
            const sx = fx !== 0 ? 0 : q[0] * 2 - 1, sy = fy !== 0 ? 0 : q[1] * 2 - 1, sz = fz !== 0 ? 0 : q[2] * 2 - 1;
            const a = fx !== 0 ? [0, sy, 0] : [sx, 0, 0];
            const bb = fz !== 0 ? [0, sy, 0] : fy !== 0 ? [0, 0, sz] : [0, 0, sz];
            const s1 = at(oi + a[0], oj + a[1], ok + a[2]) >= 0 ? 1 : 0;
            const s2 = at(oi + bb[0], oj + bb[1], ok + bb[2]) >= 0 ? 1 : 0;
            const cr = at(oi + a[0] + bb[0], oj + a[1] + bb[1], ok + a[2] + bb[2]) >= 0 ? 1 : 0;
            const occ = s1 && s2 ? 3 : s1 + s2 + cr;
            const ao = 1 - occ * 0.14;
            aos.push(ao);
            const t = tint * shade * ao;
            pos.push(x + q[0] * S, y + q[1] * S, z + q[2] * S);
            nor.push(fx, fy, fz);
            uv.push(0.5, 0.5);
            col.push(c.r * t, c.g * t, c.b * t);
          }
          // Diagonale so legen, dass die Abdunklung nicht verzerrt
          if (aos[0] + aos[2] < aos[1] + aos[3]) idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
          else idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Fertige Würfelgeometrie je Tierart und Teil: alle Tiere einer Art teilen sie sich */
const voxCache = new Map<string, THREE.BufferGeometry>();

let litBase: THREE.MeshStandardMaterial | null = null;
let glowMat: THREE.MeshBasicMaterial | null = null;
function materials() {
  if (!litBase) {
    litBase = new THREE.MeshStandardMaterial({ map: tex('rauschen'), vertexColors: true, roughness: 0.68, metalness: 0 });
    litBase.color.setScalar(1.35);
    glowMat = new THREE.MeshBasicMaterial({ map: tex('rauschen'), vertexColors: true });
    glowMat.toneMapped = false;
    glowMat.color.setScalar(1.3);
  }
  return { lit: litBase, glow: glowMat! };
}

// ---------------------------------------------------------------------------------------------------------------
// Animation

/** Gemeinsame Schnittstelle der Animation (Spielfigur und Tiere) */
export interface AnimLike {
  current: string;
  loop(name: string, timeScale?: number, fade?: number): void;
  once(name: string, timeScale?: number): void;
  has(name: string): boolean;
  update(dt: number): void;
}

interface Joint { obj: THREE.Object3D; role: Role; side: number; front: boolean; i: number; rest: THREE.Vector3; name: string }

const SPEED: Record<string, number> = { stehen: 1.6, gehen: 7, rennen: 11, fliegen: 6.5, fressen: 2.2, schwimmen: 4.5, reiten: 1.5 };
const ONCE: Record<string, number> = { angriff: 0.6, bruellen: 1.3, feuer: 1.1, schlag: 0.42, sprung: 0.6 };
const N = 6; // rx, ry, rz, dx, dy, dz

export class VoxelAnim implements AnimLike {
  current = '';
  private prev = '';
  private ph = Math.random() * 10;
  private prevPh = 0;
  private ts = 1;
  private fade = 0;
  private fadeLen = 0.25;
  private shot = '';
  private shotT = 0;
  private shotTs = 1;
  private a: Float32Array;
  private b: Float32Array;
  private o: Float32Array;

  constructor(private joints: Joint[], private names: Set<string>, private spec: Spec) {
    this.a = new Float32Array(joints.length * N);
    this.b = new Float32Array(joints.length * N);
    this.o = new Float32Array(joints.length * N);
  }

  has(name: string): boolean {
    return this.names.has(name);
  }

  loop(name: string, timeScale = 1, fade = 0.25): void {
    if (!this.names.has(name)) name = 'stehen';
    this.ts = timeScale;
    if (name === this.current) return;
    this.prev = this.current;
    this.prevPh = this.ph;
    this.current = name;
    this.fade = fade;
    this.fadeLen = fade;
  }

  once(name: string, timeScale = 1): void {
    if (!this.names.has(name)) return;
    this.shot = name;
    this.shotT = 0;
    this.shotTs = timeScale;
  }

  update(dt: number): void {
    const sp = SPEED[this.current] ?? 2;
    this.ph += dt * sp * this.ts;
    this.pose(this.current || 'stehen', this.ph, this.a);
    if (this.fade > 0 && this.prev) {
      this.fade = Math.max(0, this.fade - dt);
      this.prevPh += dt * (SPEED[this.prev] ?? 2) * this.ts;
      this.pose(this.prev, this.prevPh, this.b);
      const k = this.fade / this.fadeLen;
      for (let i = 0; i < this.a.length; i++) this.a[i] = this.a[i] * (1 - k) + this.b[i] * k;
    }
    if (this.shot) {
      const dur = ONCE[this.shot] ?? 0.6;
      this.shotT += (dt * this.shotTs) / dur;
      if (this.shotT >= 1) this.shot = '';
      else {
        this.o.fill(0);
        this.oncePose(this.shot, this.shotT, this.o);
        const w = Math.min(1, this.shotT / 0.08, (1 - this.shotT) / 0.15);
        for (let i = 0; i < this.a.length; i++) this.a[i] += this.o[i] * w;
      }
    }
    this.joints.forEach((j, k) => {
      const v = this.a.subarray(k * N, k * N + N);
      j.obj.rotation.set(v[0], v[1], v[2]);
      j.obj.position.set(j.rest.x + v[3], j.rest.y + v[4], j.rest.z + v[5]);
    });
  }

  private pose(name: string, ph: number, out: Float32Array): void {
    out.fill(0);
    const biped = this.spec.biped;
    const fold = this.spec.foldBack;
    const walk = name === 'gehen' ? 1 : name === 'rennen' ? 1.7 : 0;
    this.joints.forEach((j, k) => {
      const o = k * N;
      const s = j.side;
      const legPh = (s >= 0 ? 0 : Math.PI) + (biped || j.front ? 0 : Math.PI);
      switch (j.role) {
        case 'body':
          if (walk) {
            out[o + 4] = Math.abs(Math.sin(ph)) * 0.035 * walk;
            if (walk > 1) out[o] = 0.04;
          } else out[o + 4] = Math.sin(ph * 0.8) * 0.012;
          break;
        case 'leg':
          if (name === 'reiten') {
            out[o] = -1.45;
            out[o + 2] = s * 0.35;
          } else if (name === 'fliegen') out[o] = 0.9;
          else if (name === 'schwimmen') out[o] = Math.sin(ph * 2 + legPh) * 0.35;
          else if (walk) out[o] = Math.sin(ph + legPh) * 0.5 * walk;
          break;
        case 'arm':
          if (name === 'reiten') out[o] = -0.55;
          else if (name === 'schwimmen') out[o] = -((ph + (s > 0 ? 0 : Math.PI)) % (Math.PI * 2));
          else if (walk) out[o] = -Math.sin(ph + legPh) * 0.45 * walk;
          else out[o] = Math.sin(ph * 0.8) * 0.04;
          break;
        case 'head':
        case 'neck':
          if (name === 'fressen') out[o] = 0.85 + Math.sin(ph) * 0.06;
          else if (walk) out[o] = Math.sin(ph * 2) * 0.05;
          else out[o] = Math.sin(ph * 0.6) * 0.06;
          if (name === 'stehen') out[o + 1] = Math.sin(ph * 0.31) * 0.12;
          break;
        case 'jaw':
          if (name === 'fressen') out[o] = Math.max(0, Math.sin(ph * 3)) * 0.25;
          break;
        case 'tail':
          out[o + 1] = Math.sin(ph * (walk ? 1 : 0.7) - j.i * 0.7) * (walk ? 0.2 : 0.12);
          if (name === 'fliegen') out[o] = Math.sin(ph - j.i) * 0.08;
          break;
        case 'seg':
          if (name === 'fliegen') {
            out[o] = Math.sin(ph - j.i * 0.8) * 0.12;
            out[o + 1] = Math.sin(ph * 0.5 - j.i * 0.7) * 0.08;
          } else out[o + 1] = Math.sin(ph * (walk ? 1 : 0.6) - j.i * 0.9) * (walk ? 0.32 : 0.1);
          break;
        case 'stalk':
          out[o] = Math.sin(ph * 1.3 + s) * 0.18;
          out[o + 2] = s * (0.1 + Math.sin(ph * 0.9) * 0.08);
          break;
        case 'wing':
          if (name === 'fliegen') out[o + 2] = s * (Math.sin(ph) * 0.7 + 0.1);
          else if (fold) {
            out[o + 1] = s * 1.3;
            out[o + 2] = s * -0.2;
          } else out[o + 2] = walk > 1 ? s * Math.abs(Math.sin(ph * 2)) * 0.5 : 0;
          break;
        case 'wingtip':
          if (name === 'fliegen') out[o + 2] = s * Math.sin(ph - 0.7) * 0.4;
          else if (fold) {
            out[o + 1] = s * 2.9;
            out[o + 2] = s * 0.12;
          }
          break;
      }
    });
  }

  private oncePose(name: string, t: number, out: Float32Array): void {
    const e = Math.sin(Math.PI * t);
    this.joints.forEach((j, k) => {
      const o = k * N;
      const s = j.side;
      switch (name) {
        case 'angriff':
          if (j.role === 'head' || j.role === 'neck') out[o] = Math.sin(Math.PI * 2 * t) * 0.3;
          if (j.role === 'jaw') out[o] = 0.7 * e;
          if (j.role === 'body') out[o + 5] = 0.12 * e;
          if (j.role === 'wing') out[o + 2] = s * 0.8 * e;
          if (j.role === 'seg') out[o + 1] = Math.sin(Math.PI * 2 * t - j.i) * 0.3;
          break;
        case 'bruellen':
        case 'feuer':
          if (j.role === 'head' || j.role === 'neck') out[o] = -0.4 * e;
          if (j.role === 'jaw') out[o] = 0.8 * e;
          if (j.role === 'wing') out[o + 2] = s * 0.6 * e;
          break;
        case 'schlag':
          if (j.role === 'arm' && s < 0) out[o] = t < 0.35 ? -2.6 * (t / 0.35) : -2.6 + 3.0 * ((t - 0.35) / 0.65);
          if (j.role === 'body') out[o + 1] = -0.25 * e;
          break;
        case 'sprung':
          if (j.role === 'leg') out[o] = (s > 0 ? -0.6 : 0.4) * e;
          if (j.role === 'arm') out[o] = -0.9 * e;
          break;
      }
    });
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Aufbau

export interface VoxelModel {
  root: THREE.Group;
  body: THREE.Mesh;
  eyes?: THREE.Mesh;
  mane?: THREE.Mesh;
  saddle?: THREE.Mesh;
  seat: number;
  seatObj?: THREE.Object3D;
  mouth: THREE.Vector3;
  anim: VoxelAnim;
  parts: Map<string, THREE.Object3D>;
}

function saddleMesh(w: number, leather: number, mat: THREE.Material): THREE.Mesh {
  const d = 0.75 * Math.max(1, w * 0.8);
  const t = 0.12 * Math.max(1, w);
  const g = boxGeometry([bx(w, t, d, 0, t / 2, 0, leather), bx(w * 0.55, t * 1.8, 0.12, 0, t * 1.2, -d / 2 + 0.06, 0x5b4129), bx(w + 0.06, 0.06, 0.12, 0, -0.04, 0, 0x3a2a1a), bx(w * 0.4, 0.06, d * 0.6, 0, t + 0.03, 0, 0x2c8a8a)], [0, 0, 0]);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}

/** Baut ein Tier oder die Spielfigur aus Blöcken (unskaliert) */
export function buildVoxel(id: SpeciesId | 'spieler'): VoxelModel {
  const spec = SPECS[id]();
  const { lit: base, glow } = materials();
  // Eigenes Material pro Tier, damit Zähm- und Brandschimmer nur dieses Tier färben
  const lit = base.clone();
  const root = new THREE.Group();
  const parts = new Map<string, THREE.Object3D>();
  const pivots = new Map<string, V3>();
  const joints: Joint[] = [];
  let body: THREE.Mesh | undefined;
  let eyes: THREE.Mesh | undefined;
  let mane: THREE.Mesh | undefined;
  for (const p of spec.parts) {
    const obj = new THREE.Object3D();
    obj.name = p.n;
    const parentAt = p.parent ? pivots.get(p.parent)! : ([0, 0, 0] as V3);
    obj.position.set(p.at[0] - parentAt[0], p.at[1] - parentAt[1], p.at[2] - parentAt[2]);
    (p.parent ? parts.get(p.parent)! : root).add(obj);
    parts.set(p.n, obj);
    pivots.set(p.n, p.at);
    const solid = p.b.filter((b) => !b.glow && !(b.eye && spec.glowEyes));
    const glowing = p.b.filter((b) => b.glow);
    const eyeBoxes = p.b.filter((b) => b.eye && spec.glowEyes);
    const key = `${id}:${p.n}`;
    let geo = voxCache.get(key);
    if (!geo) {
      geo = solid.length ? voxelGeometry(solid, p.at) : boxGeometry([bx(0.01, 0.01, 0.01, p.at[0], p.at[1], p.at[2], 0)], p.at);
      voxCache.set(key, geo);
    }
    const mesh = new THREE.Mesh(geo, lit);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    obj.add(mesh);
    if (p.role === 'body' && !body) body = mesh;
    if (glowing.length) {
      let gg = voxCache.get(key + ':glow');
      if (!gg) voxCache.set(key + ':glow', (gg = voxelGeometry(glowing, p.at)));
      const gm = new THREE.Mesh(gg, glow);
      obj.add(gm);
      if (!mane || p.role === 'head') mane = gm;
    }
    if (eyeBoxes.length) {
      eyes = new THREE.Mesh(boxGeometry(eyeBoxes, p.at), glow);
      obj.add(eyes);
    }
    joints.push({ obj, role: p.role, side: Math.sign(Math.round(p.at[0] * 100)), front: !!p.front, i: p.i ?? 0, rest: obj.position.clone(), name: p.n });
  }
  let seatObj: THREE.Object3D | undefined;
  let saddle: THREE.Mesh | undefined;
  if (spec.seat) {
    const holder = parts.get(spec.seat.part)!;
    const at = pivots.get(spec.seat.part)!;
    seatObj = new THREE.Object3D();
    seatObj.position.set(spec.seat.at[0] - at[0], spec.seat.at[1] - at[1], spec.seat.at[2] - at[2]);
    holder.add(seatObj);
    if (id !== 'spieler' && SPECIES[id].saddle) {
      saddle = saddleMesh(spec.seat.w, id === 'glutmaehne' ? 0x4a2a1a : 0x7a5838, lit);
      saddle.visible = false;
      seatObj.add(saddle);
    }
  }
  const anim = new VoxelAnim(joints, new Set(spec.anims), spec);
  anim.loop('stehen', 1, 0);
  anim.update(0);
  return { root, body: body!, eyes, mane, saddle, seat: spec.seat?.at[1] ?? 1.4, seatObj, mouth: new THREE.Vector3(...spec.mouth), anim, parts };
}
