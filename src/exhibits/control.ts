// Weboberfläche von «Classroom Internet Control» für den Wandbildschirm in Raum 07: Übersicht, Zimmeransicht und Audit-Log.
// Aufbau, Texte und Farben nach den Vorlagen des Projekts, neu gezeichnet. Alle Zimmer und Namen sind erfunden.

export type Page = 'dashboard' | 'room' | 'audit';
export interface Zone { name: string; subnet: string; vlan: number; use: string; online: boolean; source: string; changed: number; manualUntil: number | null; from: number; to: number; x: number }
export interface Entry { at: number; zone: number; online: boolean; source: string }
export type Hit = { type: 'page'; page: Page } | { type: 'room'; zone: number } | { type: 'set'; zone: number; on: boolean };

export const SW = 1600, SH = 900;
export const MANUAL = 'Manuelle Schaltung', SCHEDULE = 'Zeitplan';
export const clockText = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
/** Nächster Zeitplanpunkt eines Zimmers: So lange gilt im Projekt eine manuelle Schaltung */
export const nextBoundary = (z: Pick<Zone, 'from' | 'to'>, time: number) => [z.from, z.to].find((t) => t > time) ?? z.from;

const TEXT = '#0e2433', MUTED = '#5f7280', GREEN = '#0f7d6c', DEEP = '#0b5d51', RED = '#b63a2b';

/** Zeichnet eine Seite und gibt die anklickbaren Flächen zurück */
export function drawControl(g: CanvasRenderingContext2D, page: Page, zones: Zone[], open: number, audit: Entry[], time: number): (x: number, y: number) => Hit | null {
  const areas: [number, number, number, number, Hit][] = [];
  const text = (s: string, x: number, y: number, size: number, color = TEXT, weight = 400, align: CanvasTextAlign = 'left') => { g.font = `${weight} ${size}px "IBM Plex Sans"`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); return g.measureText(s).width; };
  const box = (x: number, y: number, w: number, h: number, r: number, color: string | CanvasGradient, border?: string) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = color; g.fill(); if (border) { g.strokeStyle = border; g.lineWidth = 1.5; g.stroke(); } };
  const wash = (x: number, y: number, w: number, h: number, ...c: string[]) => { const l = g.createLinearGradient(x, y, x + w, y + h); c.forEach((v, i) => l.addColorStop(i / (c.length - 1), v)); return l; };
  const button = (label: string, x: number, y: number, w: number, look: 'go' | 'stop', hit: Hit) => {
    box(x, y, w, 56, 28, look === 'go' ? wash(x, y, w, 56, GREEN, '#19a08b') : wash(x, y, w, 56, RED, '#d54d3a'));
    text(label, x + w / 2, y + 36, 22, '#ffffff', 600, 'center');
    areas.push([x, y, w, 56, hit]);
  };
  const pill = (z: Zone, x: number, y: number) => {
    const label = z.online ? 'INTERNET FREIGEGEBEN' : 'INTERNET GESPERRT';
    g.font = '700 18px "IBM Plex Sans"';
    const w = g.measureText(label).width + 36;
    box(x, y, w, 42, 21, z.online ? '#d9ebe6' : '#f4dfdb');
    text(label, x + 18, y + 27, 18, z.online ? DEEP : RED, 700);
  };
  const head = (over: string, title: string, sub: string) => {
    text(over.toUpperCase(), 372, 66, 19, DEEP, 700); text(title, 372, 118, 48, TEXT, 700); text(sub, 372, 158, 23, MUTED);
  };
  const panel = (x: number, y: number, w: number, h: number) => box(x, y, w, h, 24, 'rgba(255,255,255,0.85)', 'rgba(13,42,59,0.12)');

  g.fillStyle = wash(0, 0, SW, SH, '#e3f0ec', '#e7f0f4', '#f6efe5'); g.fillRect(0, 0, SW, SH);
  g.fillStyle = '#132a39'; g.fillRect(0, 0, 330, SH);
  text('Classroom Control', 30, 66, 32, '#ffffff', 700);
  ([['Dashboard', 'dashboard'], ['Mein Konto', null], ['Audit', 'audit']] as const).forEach(([label, to], i) => {
    const y = 104 + i * 66, on = to === page || (to === 'dashboard' && page === 'room');
    if (on) box(22, y, 286, 56, 16, '#2f5a5f');
    text(label, 44, y + 36, 24, on ? '#ffffff' : '#c9d3d8', on ? 700 : 400);
    if (to) areas.push([22, y, 286, 56, { type: 'page', page: to }]);
  });
  box(22, 700, 286, 88, 20, '#263b49'); text('Lea Beispiel', 42, 738, 23, '#ffffff', 600); text('Lehrperson', 42, 768, 20, '#a9b6bd');
  box(22, 808, 286, 56, 28, '#d8e6e3'); text('Abmelden', 165, 844, 22, TEXT, 600, 'center');
  text(`${clockText(time)} Uhr`, 1564, 66, 28, MUTED, 600, 'right');

  if (page === 'dashboard') {
    head('Übersicht', 'Schulzimmer', 'Internetzugang schalten und Details mit Freigaben und Zeitplänen öffnen.');
    zones.forEach((z, i) => {
      const x = 372 + i * 402, w = 386;
      panel(x, 200, w, 452);
      text(z.name, x + 26, 254, 36, TEXT, 700);
      text(`${z.subnet} · VLAN ${z.vlan}`, x + 26, 292, 22, MUTED);
      pill(z, x + 26, 316);
      text(z.use, x + 26, 402, 24, MUTED);
      text(`Quelle: ${z.source}`, x + 26, 440, 22, MUTED);
      if (z.manualUntil !== null) text(`Manuell bis ${clockText(z.manualUntil)}`, x + 26, 472, 22, MUTED);
      button('Internet ein', x + 26, 500, 160, 'go', { type: 'set', zone: i, on: true });
      button('Internet aus', x + 200, 500, 160, 'stop', { type: 'set', zone: i, on: false });
      button('Details', x + 26, 572, 120, 'go', { type: 'room', zone: i });
    });
    panel(372, 676, 1190, 188);
    text('Letzte Änderungen', 398, 722, 26, TEXT, 700);
    audit.slice(-3).reverse().forEach((a, i) => {
      const y = 762 + i * 36;
      text(clockText(a.at), 398, y, 22, MUTED, 600); text(zones[a.zone].name, 500, y, 22, TEXT, 600);
      text(a.online ? 'Internet freigegeben' : 'Internet gesperrt', 660, y, 22, a.online ? DEEP : RED, 600); text(a.source, 940, y, 22, MUTED);
    });
  } else if (page === 'room') {
    const z = zones[open];
    head('Schulzimmer', z.name, z.use);
    pill(z, 660, 82);
    panel(372, 190, 585, 330);
    text('Status', 398, 238, 30, TEXT, 700);
    ([['Subnetz', `${z.subnet} · VLAN ${z.vlan}`], ['Quelle', z.source], ['Zuletzt geändert', clockText(z.changed)], ['Manuelle Schaltung', z.manualUntil === null ? 'keine aktiv' : `bis ${clockText(z.manualUntil)}`]]).forEach(([k, v], i) => { const w = text(`${k}: `, 398, 284 + i * 38, 23, MUTED); text(v, 404 + w, 284 + i * 38, 23, TEXT, 600); });
    button('Internet ein', 398, 438, 170, 'go', { type: 'set', zone: open, on: true });
    button('Internet aus', 584, 438, 170, 'stop', { type: 'set', zone: open, on: false });
    panel(977, 190, 585, 330);
    text('Direkte Freigaberegeln', 1003, 238, 30, TEXT, 700);
    [['lernplattform.example', 'Gesamter Host'], ['woerterbuch.example/de', 'URL/Pfad-Präfix']].forEach(([a, b], i) => { box(1003, 266 + i * 98, 533, 84, 20, '#ffffff', 'rgba(13,42,59,0.12)'); text(a, 1025, 302 + i * 98, 23, TEXT, 600); text(b, 1025, 333 + i * 98, 20, MUTED); });
    text('Gelten auch, wenn das Zimmer gesperrt ist.', 1003, 494, 21, MUTED);
    panel(372, 540, 1190, 324);
    text('Zeitplan', 398, 588, 30, TEXT, 700);
    text(`Internet gesperrt ${clockText(z.from)} bis ${clockText(z.to)}, sonst freigegeben`, 536, 588, 23, MUTED);
    // Der Tag als Band von 7 bis 17 Uhr
    const X = (m: number) => 418 + (m - 420) / 600 * 1098;
    ['Mo', 'Di', 'Mi', 'Do', 'Fr'].forEach((d, i) => {
      const y = 622 + i * 38;
      text(d, 398, y + 20, 19, MUTED, 600); box(X(440), y, X(1020) - X(440), 26, 8, '#d9ebe6'); box(X(z.from), y, X(z.to) - X(z.from), 26, 8, '#dc8b7f');
    });
    for (let h = 8; h <= 17; h++) text(`${h}`, X(h * 60), 840, 19, MUTED, 400, 'center');
    if (time >= 440 && time <= 1020) { g.fillStyle = TEXT; g.fillRect(X(time) - 1.5, 614, 3, 202); }
  } else {
    head('Nachvollziehbarkeit', 'Audit-Log', 'Die letzten Aktionen mit Benutzer, Zeit und gespeicherten Details.');
    panel(372, 190, 1190, 674);
    text('Letzte Änderungen', 398, 240, 30, TEXT, 700);
    audit.slice(-6).reverse().forEach((a, i) => {
      const y = 266 + i * 96;
      box(398, y, 1138, 84, 20, '#ffffff', 'rgba(13,42,59,0.12)');
      text('Internetstatus geändert', 424, y + 36, 24, TEXT, 700);
      text(`${clockText(a.at)} · ${a.source === MANUAL ? 'l.beispiel' : 'system'}`, 424, y + 66, 21, MUTED);
      text(a.online ? 'Internet freigegeben' : 'Internet gesperrt', 860, y + 50, 23, a.online ? DEEP : RED, 600);
      box(1180, y + 22, 154, 40, 20, '#e2e6e8'); text('Schulzimmer', 1257, y + 49, 19, TEXT, 700, 'center');
      box(1348, y + 22, 164, 40, 20, '#dfe9f0'); text(zones[a.zone].name, 1430, y + 49, 19, '#10588a', 700, 'center');
    });
    if (!audit.length) text('Noch keine Audit-Einträge vorhanden', 398, 300, 24, MUTED);
  }
  return (px, py) => areas.find(([x, y, w, h]) => px >= x && px <= x + w && py >= y && py <= y + h)?.[4] ?? null;
}
