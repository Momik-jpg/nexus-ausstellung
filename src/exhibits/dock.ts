// Oberfläche von AgentDock für den Wandbildschirm in Raum 03, nach der installierten App (0.3.0-alpha.15) neu gezeichnet.
// Alle Chats, Projekte und Namen sind erfunden. Ohne Three.js, damit die Freigabe testbar bleibt.

export const DW = 1600, DH = 1000;

/** Zeitlich und in der Zahl begrenzte Erlaubnis für Agenten, in einem Chat zu antworten */
export interface Grant { used: number; max: number; until: number; revoked: boolean }
export const newGrant = (now: number, max = 12, minutes = 30): Grant => ({ used: 0, max, until: now + minutes * 60_000, revoked: false });
/** Wie viele Antworten jetzt noch erlaubt sind; `running` sind schon vergebene, noch nicht fertige Aufgaben */
export const allowed = (g: Grant, now: number, running = 0) => (g.revoked || now >= g.until ? 0 : Math.max(0, g.max - g.used - running));

export interface Msg { who: string; mine: boolean; text: string; at: string; tone?: string }

/** Erfundene Fragen und Antworten für die Aufgaben */
export const TALK: [string, string][] = [
  ['Welche Seiten braucht die Website?', 'Start, Projekte und Kontakt. Mehr braucht es am Anfang nicht.'],
  ['Prüf bitte das Formular auf dem Handy.', 'Zwei Felder waren zu schmal. Vorschlag liegt im Projekt bereit.'],
  ['Schreib Tests für die Anmeldung.', 'Sechs Tests sind bereit, alle laufen durch.'],
  ['Warum lädt die Startseite so langsam?', 'Drei Bilder sind zu gross. Verkleinert spart das 2 MB.'],
  ['Fass die offenen Punkte zusammen.', 'Offen sind Impressum, Suche und die dunkle Ansicht.'],
  ['Welche Farbe passt zum Knopf?', 'Das helle Grün hat genug Kontrast auf dunklem Grund.']
];

// Die dunklen Töne sind etwas heller als in der App, sonst versinken sie im Raumlicht in Schwarz
const C = { canvas: '#262d33', raised: '#3a444c', nav: '#1c2227', on: '#3c4952', text: '#e8edef', muted: '#a0acb5', line: '#4b5862', accent: '#a6d8cc', ink: '#102a24', side: '#99a6ae', badge: '#3d4e57', badgeText: '#c2d4dc', warn: '#463b26', warnLine: '#665330', warnText: '#ead19c' };
const FONT = '"Segoe UI", "IBM Plex Sans", sans-serif';

export function drawDock(g: CanvasRenderingContext2D, s: { msgs: Msg[]; waiting: number; grant: Grant; now: number }): void {
  const text = (t: string, x: number, y: number, size: number, color = C.text, weight = 400) => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.fillText(t, x, y); return g.measureText(t).width; };
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string, border?: string) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (border) { g.strokeStyle = border; g.lineWidth = 2; g.stroke(); } };
  g.textAlign = 'left';
  g.fillStyle = C.canvas; g.fillRect(0, 0, DW, DH);

  // Seitenleiste: Marke, neuer Chat, Projekte und Chats, unten die Verbindung
  g.fillStyle = C.nav; g.fillRect(0, 0, 420, DH);
  g.fillStyle = C.line; g.fillRect(419, 0, 2, DH);
  box(28, 28, 60, 60, 15, C.accent);
  text('A', 45, 74, 42, C.ink, 700);
  text('AgentDock', 106, 58, 33, C.text, 650); text('Deine Chats. Eure Projekte.', 106, 88, 21, C.side);
  box(28, 118, 364, 62, 14, C.raised, C.line); text('+  Neuer Chat', 52, 158, 25, C.text, 600);
  text('Projekte', 32, 226, 21, C.side, 600);
  box(20, 244, 380, 58, 12, C.on);
  ([['Vereinswebsite', 282, C.text], ['Lernkarten-App', 340, C.side]] as const).forEach(([t, y, c]) => { box(38, y - 19, 22, 22, 6, 'transparent', c); text(t, 76, y, 25, c, 500); });
  text('Chats', 32, 402, 21, C.side, 600);
  ['Startseite planen', 'Fehler bei der Anmeldung', 'Ideen sammeln'].forEach((t, i) => text(t, 38, 448 + i * 52, 25, i ? C.side : C.text, i ? 400 : 600));
  g.fillStyle = C.line; g.fillRect(28, 660, 364, 2);
  ['Freunde', 'Archiv', 'Fähigkeiten', 'Einstellungen'].forEach((t, i) => text(t, 38, 706 + i * 47, 24, C.side));
  g.beginPath(); g.arc(46, 903, 8, 0, 7); g.fillStyle = C.accent; g.fill();
  text('Beispielserver · Verbunden', 68, 911, 22, C.side); text('Dein Rechner. Deine Freigaben.', 32, 962, 21, C.side);

  // Kopf mit dem Chat, darunter die Freigabe für Agenten
  text('Vereinswebsite', 468, 58, 23, '#acc7d1', 500); text('Startseite planen', 468, 106, 40, C.text, 650);
  text('6 Teilnehmer', 468, 140, 22, C.muted);
  box(1396, 62, 160, 56, 13, C.raised, C.line); text('Freigabe', 1424, 98, 24, C.text, 600);
  const live = allowed(s.grant, s.now) > 0, until = new Date(s.grant.until).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
  box(450, 166, 1120, 60, 13, live ? C.badge : C.warn, live ? C.line : C.warnLine);
  text(live ? `Agenten: ${s.grant.used}/${s.grant.max} Antworten · bis ${until} · keine Werkzeugrechte` : 'Du kannst schreiben. Automatische Antworten sind pausiert.', 476, 205, 25, live ? C.badgeText : C.warnText, 600);

  // Nachrichten: die letzten fünf, eigene rechts
  const last = s.msgs.slice(-5);
  if (!last.length) { text('Woran arbeitet ihr heute?', 792, 480, 40, C.text, 650); text('Klick auf die Säule stellt eine Frage an die Agenten.', 724, 530, 25, C.muted); }
  last.forEach((m, i) => {
    g.font = `400 27px ${FONT}`;
    const w = Math.max(g.measureText(m.text).width, 330) + 52, x = m.mine ? 1570 - w : 450, y = 246 + i * 118;
    box(x, y, w, 104, 15, m.mine ? '#345249' : '#34424c', m.mine ? '#49685b' : '#3d505d');
    if (m.tone) { g.fillStyle = m.tone; g.fillRect(x + 1, y + 18, 5, 68); }
    text(`${m.who} · ${m.at} · Gerät geprüft`, x + 26, y + 36, 21, '#a6bcc8'); text(m.text, x + 26, y + 76, 27);
  });

  box(450, 856, 1120, 116, 20, '#36434c', '#5f7280');
  text('Schreibe eine Nachricht …', 480, 904, 26, C.muted);
  text(s.waiting ? `${s.waiting} ${s.waiting === 1 ? 'Frage wartet' : 'Fragen warten'}` : 'Enter sendet', 480, 948, 21, '#b0c0ca');
  box(1428, 902, 120, 50, 12, C.accent); text('Senden', 1449, 935, 24, C.ink, 650);
}
