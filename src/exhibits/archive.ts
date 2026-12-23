// Bildschirm in Raum 10: das Versionsarchiv im Aussehen der Website Befund (dunkel, Apricot, Schrift Outfit).
// Zeigt die gesicherten Versionen dieses Browsers oder drei erfundene Beispiele, nie echte Sicherungen.
import { diffLines, type Version } from './befund-store';

export const AW = 1600, AH = 1000;
/** Zeile i der Versionsliste, neuste zuoberst */
const ROW_Y = 392, ROW_H = 96, ROWS = 5;

/** Beispiele: dieselbe kleine Portfoliofassung dreimal weiterbearbeitet */
export const SAMPLES: { label: string; daysAgo: number; content: string }[] = [
  { label: 'Erste Fassung', daysAgo: 21, content: ['Orbit Defender', 'UMR'].join('\n') },
  { label: 'Countdown dazu', daysAgo: 9, content: ['Prüfungs-Countdown', 'UMR', 'Orbit Defender'].join('\n') },
  { label: 'Alle fünf Projekte', daysAgo: 2, content: ['Prüfungs-Countdown', 'UMR', 'Classroom Internet Control', 'Machine Learning', 'Orbit Defender'].join('\n') }
];

/** Erste gezeigte Version, damit die gewählte immer sichtbar ist (Zählung ab der neusten) */
const firstRow = (count: number, index: number) => Math.min(Math.max(0, count - 1 - index - (ROWS - 1)), Math.max(0, count - ROWS));

/** Welche Version liegt unter dem Punkt? null: keine Zeile getroffen */
export function hitRow(x: number, y: number, count: number, index: number): number | null {
  const r = Math.floor((y - ROW_Y) / ROW_H), i = count - 1 - firstRow(count, index) - r;
  return x >= 80 && x <= 740 && r >= 0 && r < ROWS && i >= 0 ? i : null;
}

export function drawArchive(g: CanvasRenderingContext2D, list: Version[], index: number, sample: boolean): void {
  const bg = '#111316', card = '#1d2125', line = '#343a41', ink = '#f4f1ec', soft = '#b4bac1', apricot = '#ffad84', green = '#8fd6a8', red = '#ff9b8a';
  const text = (s: string, x: number, y: number, size: number, color = ink, weight = 400, align: CanvasTextAlign = 'left', family = 'Outfit, "IBM Plex Sans"') => { g.font = `${weight} ${size}px ${family}`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); return g.measureText(s).width; };
  const fill = (x: number, y: number, w: number, h: number, r: number, color: string, border?: string) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = color; g.fill(); if (border) { g.strokeStyle = border; g.lineWidth = 2; g.stroke(); } };
  const fit = (s: string, w: number) => { let t = s; while (t && g.measureText(t).width > w) t = t.slice(0, -1); return t === s ? s : `${t.slice(0, -1)}…`; };
  g.fillStyle = bg; g.fillRect(0, 0, AW, AH);
  const w = text('Befund', 80, 76, 44, ink, 600);
  text('.', 80 + w, 76, 44, apricot, 600);
  [['Projekte', 1190], ['GitHub', 1330], ['Firebase', 1470]].forEach(([s, x]) => text(String(s), Number(x), 74, 28, s === 'Firebase' ? apricot : ink, 500, 'center'));
  g.fillStyle = line; g.fillRect(80, 108, AW - 160, 2);

  text('Versionsarchiv.', 80, 226, 76, ink, 600);
  text(sample ? 'Drei erfundene Beispiele, nichts davon ist gesichert.' : 'Deine Versionen, gesichert in diesem Browser.', 80, 286, 29, soft);
  text('Fassungen', 80, 362, 28, apricot, 600);
  const start = firstRow(list.length, index);
  for (let r = 0; r < ROWS; r++) {
    const i = list.length - 1 - start - r, v = list[i];
    if (!v) break;
    const y = ROW_Y + r * ROW_H, on = i === index;
    fill(80, y, 660, ROW_H - 14, 14, on ? '#33383f' : card, on ? apricot : line);
    const n = text(String(i + 1), 112, y + 53, 38, on ? apricot : soft, 600);
    text(sample ? SAMPLES[i].label : `Version ${i + 1}`, 132 + n, y + 38, 28, ink, 600);
    text(new Date(v.at).toLocaleString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }), 132 + n, y + 68, 23, soft);
    if (v.hash) text(v.hash.slice(0, 8), 712, y + 52, 23, soft, 400, 'right', '"IBM Plex Mono"');
  }

  fill(800, 154, 720, 766, 24, card, line);
  const v = list[index];
  if (!v) { text('Noch keine Version.', 848, 240, 40, ink, 600); return; }
  const before = list[index - 1];
  text(`Fassung ${index + 1}`, 848, 232, 48, ink, 600);
  text(before ? `Änderungen gegenüber Fassung ${index}` : 'Die erste Fassung', 848, 280, 27, soft);
  const all = before ? diffLines(before.content, v.content) : v.content.split('\n').map((t) => ({ type: 'same' as const, text: t }));
  const MAX = 9, shown = all.slice(0, all.length > MAX ? MAX - 1 : MAX);
  shown.forEach((d, k) => {
    const y = 312 + k * 52;
    if (d.type !== 'same') fill(840, y, 640, 46, 8, d.type === 'add' ? '#1f3a2b' : '#43231f');
    const c = d.type === 'add' ? green : d.type === 'del' ? red : ink;
    text(d.type === 'add' ? '+' : d.type === 'del' ? '−' : '', 860, y + 33, 30, c, 600);
    g.font = '400 29px Outfit, "IBM Plex Sans"';
    text(fit(d.text, 560), 896, y + 33, 29, c);
  });
  if (shown.length < all.length) text(`und ${all.length - shown.length} weitere Zeilen`, 896, 312 + shown.length * 52 + 33, 26, soft);
  fill(848, 806, 34, 34, 17, v.tampered ? red : apricot);
  g.strokeStyle = bg; g.lineWidth = 5; g.beginPath();
  if (v.tampered) { g.moveTo(865, 813); g.lineTo(865, 826); g.moveTo(865, 832); g.lineTo(865, 834); } else { g.moveTo(856, 823); g.lineTo(863, 830); g.lineTo(875, 816); }
  g.stroke();
  text(v.tampered ? 'Prüfsumme passt nicht zum Inhalt' : 'Prüfsumme passt zum Inhalt', 900, 833, 29, v.tampered ? red : ink, 600);
  text(`SHA-256 ${v.hash.slice(0, 32)}`, 848, 884, 25, soft, 400, 'left', '"IBM Plex Mono"');
}
