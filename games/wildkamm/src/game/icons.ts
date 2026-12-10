// Eigene Symbole als kleines Inline-SVG (24×24), damit sie auf jedem System gleich aussehen.
// Flache Formen mit dunkler Kontur, passend zum Low-Poly-Stil der Welt.
import type { ItemId } from '../logic/items.ts';

const O = 'stroke="#1a140e" stroke-width="1.2" stroke-linejoin="round"';
const WOOD = '#8a6440';
const DARK = '#5b4129';
const STONE = '#9a978f';
const COPPER = '#c87533';

/** Grundformen, die mehrere Symbole teilen */
const handle = (c = DARK) => `<path d="M6 21 L16 7" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`;
const leaf = (x: number, y: number, r: number, c: string) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.6}" fill="${c}" ${O}/>`;


/** Pixelsymbole (12×12) im Blockstil der Welt: jede Zeile ein String, jeder Buchstabe eine Farbe */
function pix(rows: string[], pal: Record<string, string>): string {
  let out = '';
  rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) {
      const c = pal[r[x]];
      if (c) out += `<rect x="${x * 2}" y="${y * 2}" width="2.05" height="2.05" fill="${c}"/>`;
    }
  });
  return `<g shape-rendering="crispEdges">${out}</g>`;
}
const K = '#1a140e';
const PIX: Record<string, string> = {
  leben: pix([
    '............',
    '.kkk...kkk..',
    'kRRRk.kRRRk.',
    'kRwwRkRRRRk.',
    'kRwRRRRRRRk.',
    'kRRRRRRRRdk.',
    '.kRRRRRRdk..',
    '..kRRRRdk...',
    '...kRRdk....',
    '....kdk.....',
    '.....k......',
    '............'
  ].map((r) => ' ' + r.slice(0, 11)), { k: K, R: '#e0463c', w: '#ffb3a6', d: '#9e2a24' }),
  hunger: pix([
    '............',
    '....kkkk....',
    '...kMMMMk...',
    '..kMwMMMMk..',
    '..kMMMMMdk..',
    '..kMMMMddk..',
    '...kMddk....',
    '....kkbk....',
    '......kbk...',
    '.....kbbbk..',
    '......kbbk..',
    '.......kk...'
  ], { k: K, M: '#c8742e', w: '#f0b070', d: '#8a4a1c', b: '#f3ecdc' }),
  durst: pix([
    '.....kk.....',
    '....kBBk....',
    '....kBBk....',
    '...kBBBBk...',
    '..kBwBBBBk..',
    '..kBwBBBBk..',
    '.kBBwBBBBdk.',
    '.kBBBBBBBdk.',
    '.kBBBBBBddk.',
    '..kBBBBddk..',
    '...kkddkk...',
    '.....kk.....'
  ], { k: K, B: '#3d9be0', w: '#bfe6ff', d: '#1f5f9a' }),
  ausdauer: pix([
    '......kkkk..',
    '.....kYYYk..',
    '....kYwYk...',
    '...kYwYk....',
    '..kYYYkkkk..',
    '.kYYYYYYYk..',
    '.kkkkYYYk...',
    '....kYYk....',
    '...kYYk.....',
    '...kYk......',
    '..kYk.......',
    '..kk........'
  ], { k: K, Y: '#9bd64a', w: '#e2ffb0' }),
  waerme: pix([
    '.....k......',
    '....kOk.....',
    '....kOk..k..',
    '...kOOOk.kk.',
    '..kOOYOOkOk.',
    '..kOYYYOOOk.',
    '.kOOYwYYOOk.',
    '.kOYYwwYYOk.',
    '.kOYwwwwYOk.',
    '..kOYwwYOk..',
    '...kkkkkk...',
    '............'
  ], { k: K, O: '#e8562a', Y: '#ffb02a', w: '#fff0a0' }),
  gewicht: pix([
    '....kkkk....',
    '...kgk.kgk..',
    '...kgk.kgk..',
    '..kkkkkkkk..',
    '..kGGGGGGk..',
    '.kGwGGGGGGk.',
    '.kGwGGGGGGk.',
    '.kGGGGGGGdk.',
    'kGGGGGGGGGdk',
    'kGGGGGGGGddk',
    'kkkkkkkkkkkk',
    '............'
  ], { k: K, G: '#7a766e', w: '#bdb7aa', d: '#4e4a44', g: '#cfc6b0' }),
  betaeubung: pix([
    '..kkkkkkkk..',
    '.kVVVVVVVVk.',
    'kVwwwwwVVVVk',
    'kVVVVwVVVVVk',
    'kVVVwVVwwwVk',
    'kVVwVVVVwVVk',
    'kVwwwwVwVVVk',
    'kVVVVVVwwwVk',
    '.kVVVVVVVVk.',
    '..kkVVkkkk..',
    '....kVk.....',
    '.....k......'
  ], { k: K, V: '#6a55b0', w: '#ece4ff' }),
  zaehmen: pix([
    '............',
    '.kkk...kkk..',
    'kGGGk.kGGGk.',
    'kGGGGkGGGGk.',
    'kGGGGGGGwGk.',
    'kGwGGGGwGGk.',
    '.kGwGGwGGk..',
    '..kGwwGGk...',
    '...kGGGk....',
    '....kGk.....',
    '.....k......',
    '............'
  ].map((r) => ' ' + r.slice(0, 11)), { k: K, G: '#6fb04a', w: '#ffffff' }),
  stufe: pix([
    '.....kk.....',
    '....kYYk....',
    '....kYYk....',
    'kkkkYwYYkkkk',
    'kYYYwYYYYYdk',
    '.kYYYYYYYdk.',
    '..kYYYYYdk..',
    '..kYYYYYYk..',
    '.kYYYkkYYdk.',
    '.kYdk..kddk.',
    'kkkk....kkkk',
    '............'
  ], { k: K, Y: '#f2c93a', w: '#fff3b0', d: '#b8861c' }),
  feuer: '',
  kaelte: pix([
    '.....kk.....',
    '..k..kCk.k..',
    '.kCk.kCkkCk.',
    '..kCkkCkCk..',
    '.kkkCCCCkkk.',
    'kCCCCwwCCCCk',
    'kCCCCwwCCCCk',
    '.kkkCCCCkkk.',
    '..kCkkCkCk..',
    '.kCk.kCkkCk.',
    '..k..kCk.k..',
    '.....kk.....'
  ], { k: K, C: '#9fd8ff', w: '#ffffff' })
};
PIX.feuer = PIX.waerme;

const ICONS: Record<string, string> = {
  holz: `<rect x="3" y="9" width="16" height="7" rx="3.5" fill="${WOOD}" ${O}/><ellipse cx="19" cy="12.5" rx="2.4" ry="3.5" fill="#d9b27a" ${O}/><circle cx="19" cy="12.5" r="1" fill="${DARK}"/>`,
  stein: `<path d="M4 17 L6 9 L12 5 L19 8 L21 15 L15 20 L7 20 Z" fill="${STONE}" ${O}/><path d="M12 5 L13 12 L21 15 M13 12 L7 20" stroke="#77746e" fill="none"/>`,
  faser: `<path d="M12 21 C11 14 8 9 5 5 M12 21 C12 13 13 8 12 3 M12 21 C13 14 16 10 19 6" stroke="#8fae4f" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  beeren: `<circle cx="9" cy="14" r="4" fill="#5a2d82" ${O}/><circle cx="15.5" cy="13" r="4" fill="#6b3a96" ${O}/><circle cx="12" cy="18.5" r="3.5" fill="#4d2570" ${O}/>${leaf(13, 6, 4, '#4f7a37')}`,
  daemmerbeere: `<circle cx="10" cy="14" r="4.5" fill="#2f3f8a" ${O}/><circle cx="15.5" cy="16" r="3.6" fill="#3d52a8" ${O}/>${leaf(12, 6.5, 4, '#3b5e4a')}<text x="16" y="9" font-size="7" fill="#cfd8ff" font-family="sans-serif">z</text>`,
  feuerstein: `<path d="M5 15 L10 4 L19 9 L17 18 L9 20 Z" fill="#3a3a44" ${O}/><path d="M10 4 L12 12 L19 9 M12 12 L9 20" stroke="#5c5c6a" fill="none"/>`,
  erz: `<path d="M4 17 L6 9 L12 5 L19 8 L21 15 L15 20 L7 20 Z" fill="#5e5a55" ${O}/><path d="M9 10 L11 8 L12 11 Z M14 13 L17 12 L16 16 Z M8 15 L10 14 L10 17 Z" fill="${COPPER}"/>`,
  metall: `<path d="M3 15 L7 9 L21 9 L17 15 Z" fill="${COPPER}" ${O}/><path d="M3 15 L3 18 L17 18 L17 15 M17 18 L21 12 L21 9" fill="#9c5a25" ${O}/>`,
  fleisch: `<path d="M5 13 C4 7 12 3 17 6 C21 9 20 16 14 18 C10 19 6 17 5 13 Z" fill="#c0504d" ${O}/><path d="M9 11 C11 9 14 9 15 11" stroke="#f0b0a8" stroke-width="1.6" fill="none"/>`,
  braten: `<path d="M4 12 C4 7 11 4 15 7 C18 9 17 14 13 16 C10 17 5 16 4 12 Z" fill="#9a5a2a" ${O}/><path d="M14 15 L19 20" stroke="#f3ecdc" stroke-width="3" stroke-linecap="round"/><circle cx="20" cy="20.5" r="1.8" fill="#f3ecdc" ${O}/>`,
  fell: `<path d="M4 7 L8 5 L12 7 L16 5 L20 7 L19 13 L21 18 L16 17 L12 20 L8 17 L3 18 L5 13 Z" fill="#a07850" ${O}/><path d="M8 10 L10 12 M13 9 L15 11 M10 14 L12 16" stroke="#7a5838" stroke-width="1.2"/>`,
  harz: `<path d="M12 3 C15 9 18 12 18 15 A6 6 0 0 1 6 15 C6 12 9 9 12 3 Z" fill="#d99a2b" ${O}/><ellipse cx="10" cy="14" rx="1.5" ry="2.5" fill="#f5d27a"/>`,
  steinaxt: `${handle()}<path d="M13 4 L19 3 L21 9 L16 11 Z" fill="${STONE}" ${O}/>`,
  steinhacke: `${handle()}<path d="M8 6 C12 3 18 3 22 7 L20 8 C17 6 13 6 10 8 Z" fill="${STONE}" ${O}/>`,
  speer: `<path d="M4 20 L17 7" stroke="${DARK}" stroke-width="2.4" stroke-linecap="round"/><path d="M15 5 L21 3 L19 9 Z" fill="#3a3a44" ${O}/>`,
  metallaxt: `${handle()}<path d="M13 4 L19 3 L21 9 L16 11 Z" fill="${COPPER}" ${O}/>`,
  metallhacke: `${handle()}<path d="M8 6 C12 3 18 3 22 7 L20 8 C17 6 13 6 10 8 Z" fill="${COPPER}" ${O}/>`,
  knueppel: `<path d="M5 20 L10 14" stroke="${DARK}" stroke-width="2.6" stroke-linecap="round"/><path d="M9 13 C9 8 13 3 17 3 C21 3 21 8 18 11 C15 14 11 16 9 13 Z" fill="${WOOD}" ${O}/><circle cx="15" cy="7" r="1" fill="${DARK}"/>`,
  blasrohr: `<path d="M3 20 L20 4" stroke="#a08a5a" stroke-width="3" stroke-linecap="round"/><path d="M3 20 L20 4" stroke="#1a140e" stroke-width="0.8" stroke-dasharray="2 3"/><circle cx="4" cy="19" r="2" fill="#6b4b2f" ${O}/>`,
  daemmerpfeil: `<path d="M4 20 L17 7" stroke="#8a6440" stroke-width="1.8" stroke-linecap="round"/><path d="M15 5 L21 3 L19 9 Z" fill="#3d52a8" ${O}/><path d="M4 20 L3 16 M4 20 L8 21" stroke="#cfc6b0" stroke-width="1.6"/>`,
  feldflasche: `<rect x="6" y="7" width="12" height="14" rx="4" fill="#a07850" ${O}/><rect x="10" y="3" width="4" height="4" fill="${DARK}" ${O}/>`,
  feldflasche_voll: `<rect x="6" y="7" width="12" height="14" rx="4" fill="#a07850" ${O}/><rect x="7.5" y="12" width="9" height="7.5" rx="3" fill="#3a86b5"/><rect x="10" y="3" width="4" height="4" fill="${DARK}" ${O}/>`,
  koeder: `<path d="M12 3 L12 21" stroke="${DARK}" stroke-width="1.6"/><circle cx="12" cy="7" r="3" fill="#6b3a96" ${O}/><circle cx="12" cy="12.5" r="3" fill="#c0504d" ${O}/><circle cx="12" cy="18" r="3" fill="#8fae4f" ${O}/>`,
  lagerfeuer: `<path d="M5 20 L19 16 M5 16 L19 20" stroke="${DARK}" stroke-width="2.6" stroke-linecap="round"/><path d="M12 3 C16 8 17 11 15 15 L9 15 C7 11 9 8 12 3 Z" fill="#e8762a" ${O}/><path d="M12 8 C14 11 14 13 13 15 L11 15 C10 13 10 11 12 8 Z" fill="#ffd15a"/>`,
  werkbank: `<rect x="3" y="8" width="18" height="4" fill="${WOOD}" ${O}/><path d="M5 12 L5 20 M19 12 L19 20" stroke="${DARK}" stroke-width="2.4"/><rect x="13" y="5" width="5" height="3" fill="${STONE}" ${O}/>`,
  schmelzofen: `<rect x="4" y="9" width="16" height="12" fill="#7d776d" ${O}/><path d="M9 9 L10 3 L14 3 L15 9" fill="#6a655d" ${O}/><rect x="8" y="14" width="8" height="5" rx="1" fill="#ff7a2a" ${O}/>`,
  truhe: `<rect x="3" y="10" width="18" height="10" fill="${WOOD}" ${O}/><path d="M3 10 C3 5 21 5 21 10 Z" fill="${DARK}" ${O}/><rect x="10.5" y="9" width="3" height="4" fill="${COPPER}" ${O}/>`,
  schlafmatte: `<rect x="2" y="12" width="20" height="6" rx="2" fill="#7a8f5a" ${O}/><rect x="3.5" y="9.5" width="6" height="4" rx="1.5" fill="#c9b48a" ${O}/>`,
  fundament: `<path d="M2 14 L12 9 L22 14 L12 19 Z" fill="${WOOD}" ${O}/><path d="M2 14 L2 17 L12 22 L22 17 L22 14" fill="#6e6a62" ${O}/>`,
  wand: `<rect x="4" y="3" width="16" height="18" fill="${WOOD}" ${O}/><path d="M8 3 L8 21 M12 3 L12 21 M16 3 L16 21" stroke="${DARK}"/>`,
  tuerrahmen: `<path d="M4 21 L4 3 L20 3 L20 21 L15 21 L15 9 L9 9 L9 21 Z" fill="${WOOD}" ${O}/>`,
  decke: `<path d="M2 10 L12 5 L22 10 L12 15 Z" fill="${WOOD}" ${O}/><path d="M7 7.5 L17 12.5 M12 5 L12 15" stroke="${DARK}"/><path d="M2 10 L2 12 L12 17 L22 12 L22 10" fill="${DARK}" ${O}/>`,
  fenster: `<rect x="3" y="3" width="18" height="18" fill="${WOOD}" ${O}/><rect x="6" y="7" width="12" height="9" fill="#8fc8e8" ${O}/><path d="M12 7 L12 16 M6 11.5 L18 11.5" stroke="${DARK}" stroke-width="1.4"/>`,
  treppe: `<path d="M3 21 L3 17 L7 17 L7 13 L11 13 L11 9 L15 9 L15 5 L21 5 L21 21 Z" fill="${WOOD}" ${O}/><path d="M7 17 L21 17 M11 13 L21 13 M15 9 L21 9" stroke="${DARK}"/>`,
  dach: `<path d="M12 3 L22 13 L19 13 L19 20 L5 20 L5 13 L2 13 Z" fill="#a8432c" ${O}/><path d="M5 13 L19 13 M7 10 L17 10 M9.5 7 L14.5 7" stroke="#6e2818" stroke-width="1.2"/><rect x="9" y="14" width="6" height="6" fill="${WOOD}" ${O}/>`,
  zaun: `<path d="M5 21 L5 7 L6.5 4 L8 7 L8 21 Z M10.5 21 L10.5 7 L12 4 L13.5 7 L13.5 21 Z M16 21 L16 7 L17.5 4 L19 7 L19 21 Z" fill="${WOOD}" ${O}/>`,
  sattel_bock: `<path d="M3 14 C5 8 19 8 21 14 L18 16 C15 13 9 13 6 16 Z" fill="#7a5838" ${O}/><path d="M8 15 L7 21 M16 15 L17 21" stroke="${DARK}" stroke-width="1.6"/><circle cx="12" cy="10" r="1.4" fill="${STONE}"/>`,
  sattel_glut: `<path d="M3 14 C5 8 19 8 21 14 L18 16 C15 13 9 13 6 16 Z" fill="#6b3020" ${O}/><path d="M8 15 L7 21 M16 15 L17 21" stroke="${DARK}" stroke-width="1.6"/><path d="M12 5 C14 8 14 10 12 11 C10 10 10 8 12 5 Z" fill="#ff8a2a"/>`,

  // Oberfläche
  leben: `<path d="M12 20 C5 15 3 11 3 8 A4.5 4.5 0 0 1 12 6 A4.5 4.5 0 0 1 21 8 C21 11 19 15 12 20 Z" fill="#d6564a" ${O}/>`,
  hunger: `<path d="M4 12 C4 7 11 4 15 7 C18 9 17 14 13 16 C10 17 5 16 4 12 Z" fill="#d08a3a" ${O}/><path d="M14 15 L19 20" stroke="#f3ecdc" stroke-width="3" stroke-linecap="round"/>`,
  durst: `<path d="M12 3 C15 9 18 12 18 15 A6 6 0 0 1 6 15 C6 12 9 9 12 3 Z" fill="#4a9ad0" ${O}/>`,
  ausdauer: `<path d="M13 2 L5 13 L11 13 L9 22 L19 9 L13 9 Z" fill="#8bc34a" ${O}/>`,
  waerme: `<path d="M12 3 C16 8 18 11 16 16 A4.5 4.5 0 0 1 8 16 C6 11 8 8 12 3 Z" fill="#e8a23a" ${O}/>`,
  gewicht: `<path d="M8 8 A4 4 0 0 1 16 8" stroke="#cfc6b0" stroke-width="2" fill="none"/><path d="M6 9 L18 9 L21 21 L3 21 Z" fill="#6b6760" ${O}/>`,
  betaeubung: `<circle cx="12" cy="12" r="9" fill="#5b4b8a" ${O}/><text x="7" y="17" font-size="11" font-weight="700" fill="#e8e0ff" font-family="sans-serif">Zz</text>`,
  zaehmen: `<path d="M12 20 C5 15 3 11 3 8 A4.5 4.5 0 0 1 12 6 A4.5 4.5 0 0 1 21 8 C21 11 19 15 12 20 Z" fill="#7fb35a" ${O}/><path d="M8 11 L11 14 L16 8" stroke="#fff" stroke-width="2" fill="none"/>`,
  stufe: `<path d="M12 2 L15 9 L22 9.5 L16.5 14 L18.5 21 L12 17 L5.5 21 L7.5 14 L2 9.5 L9 9 Z" fill="#e8c23a" ${O}/>`,
  nahkampf: `<path d="M4 20 L15 9 M13 7 L17 11" stroke="#cfc6b0" stroke-width="2.6" stroke-linecap="round"/><path d="M14 8 L20 2 L22 4 L16 10 Z" fill="#9a978f" ${O}/>`,
  kaelte: `<path d="M12 2 L12 22 M3.3 7 L20.7 17 M3.3 17 L20.7 7" stroke="#9fd0ff" stroke-width="2.2" stroke-linecap="round"/>`,
  feuer: `<path d="M12 2 C17 8 19 12 17 17 A5.5 5.5 0 0 1 7 17 C5 12 8 9 9 6 C10 9 11 10 12 10 C12 7 11 5 12 2 Z" fill="#ff6a2a" ${O}/><path d="M12 11 C14 14 14 16 12 18 C10 16 10 14 12 11 Z" fill="#ffd15a"/>`,
  reiten: `<path d="M3 14 C5 8 19 8 21 14 L18 16 C15 13 9 13 6 16 Z" fill="#a07850" ${O}/>`
};

/** SVG-Markup für ein Symbol; unbekannte Namen ergeben ein neutrales Fragezeichen */
export function icon(name: ItemId | string, size = 24): string {
  const body = PIX[name] || ICONS[name] || `<circle cx="12" cy="12" r="9" fill="#555" ${O}/><text x="8.5" y="16.5" font-size="11" fill="#fff" font-family="sans-serif">?</text>`;
  return `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
}

export const ICON_NAMES = Object.keys(ICONS);
