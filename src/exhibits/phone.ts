// Oberfläche der Android-App TestColdown: die vier Ansichten Prüfungen, Stundenplan, Agenda und Notenrechner,
// Farben, Texte und Aufbau nach dem Quelltext der App. Stundenplan und Noten sind Beispieldaten.

export type Tab = 'exams' | 'plan' | 'agenda' | 'grades';
export type Scheme = 'dark' | 'light';
export interface Exam { id: string; name: string; at: number }
export interface PhoneState { tab: Tab; scheme: Scheme; exams: Exam[]; grade: number; now: number }

export const W = 720, H = 1600, NAV_Y = 1452;
export const TABS: { value: Tab; label: string; title: string }[] = [
  { value: 'exams', label: 'Prüfungen', title: 'Prüfungen' },
  { value: 'plan', label: 'Plan', title: 'Stundenplan' },
  { value: 'agenda', label: 'Agenda', title: 'Agenda' },
  { value: 'grades', label: 'Noten', title: 'Notenrechner' }
];

const SCHEMES = {
  dark: { bg: '#171b20', card: '#22272e', field: '#1b2026', text: '#e9edf2', soft: '#a9b3bf', accent: '#b6cbe2', chip: '#33404e', button: '#465566', onButton: '#ffffff', line: '#3b444e', bad: '#93000a', onBad: '#ffdad6' },
  light: { bg: '#f3f5f7', card: '#ffffff', field: '#f8f9fb', text: '#20252b', soft: '#5b6570', accent: '#405a78', chip: '#e8edf3', button: '#405a78', onButton: '#ffffff', line: '#c5ced8', bad: '#ffdad6', onBad: '#410002' }
};

const DAY = 86400000;
/** Beispielwoche: Beginn und Ende in Minuten seit Mitternacht */
const LESSONS = [
  { name: 'Mathematik', from: 480, to: 525, room: '101' },
  { name: 'Englisch', from: 535, to: 580, room: '204', moved: '102' },
  { name: 'Informatik', from: 600, to: 695, room: '301', count: 2 },
  { name: 'Sport', from: 810, to: 855, room: 'Turnhalle' }
];
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Drei erfundene Prüfungen, solange keine eigenen eingetragen sind */
export function sampleExams(now: number): Exam[] {
  return ([['Lineare Funktionen', 6, 8, 0], ['Englisch Wortschatz', 13, 10, 0], ['Informatik Datenbanken', 24, 13, 30]] as const).map(([name, days, h, m], i) => {
    const d = new Date(now + days * DAY);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    d.setHours(h, m, 0, 0);
    return { id: `beispiel-${i}`, name, at: d.getTime() };
  });
}

/** «in 23 Std 59 Min» wie in der App */
export function until(at: number, now: number): string {
  const min = Math.max(0, Math.floor((at - now) / 60000)), d = Math.floor(min / 1440), h = Math.floor(min / 60) % 24, m = min % 60;
  return d ? `in ${d} ${d === 1 ? 'Tag' : 'Tagen'} ${h} Std` : h ? `in ${h} Std ${m} Min` : `in ${m} Min`;
}

/** Gewichteter Schnitt und die Note, die für den Zielschnitt nötig ist (Gewicht 1, aufgerundet auf zwei Stellen) */
export function gradeResult(rows: [grade: number, weight: number][], target: number): { average: number; needed: number } {
  const weight = rows.reduce((s, [, w]) => s + w, 0), sum = rows.reduce((s, [n, w]) => s + n * w, 0);
  return { average: sum / weight, needed: Math.ceil((target * (weight + 1) - sum) * 100 - 1e-6) / 100 };
}

/** Nächster Schultag: heute bis zum Ende der letzten Lektion, sonst der folgende Werktag */
export function schoolDay(now: number): Date {
  const d = new Date(now);
  if (d.getHours() * 60 + d.getMinutes() >= LESSONS[LESSONS.length - 1].to) d.setDate(d.getDate() + 1);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Text, der sich mit der Zeit ändert: Nur wenn er wechselt, wird neu gezeichnet */
export function phoneKey(s: PhoneState): string {
  return JSON.stringify([s.tab, s.scheme, s.grade, s.exams.map((e) => [e.id, until(e.at, s.now)]), s.tab === 'plan' && Math.floor(s.now / 60000)]);
}

export function drawPhone(g: CanvasRenderingContext2D, s: PhoneState): void {
  const c = SCHEMES[s.scheme];
  const text = (t: string, x: number, y: number, size: number, color: string = c.text, weight = 400, align: CanvasTextAlign = 'left') => { g.font = `${weight} ${size}px "IBM Plex Sans"`; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y); return g.measureText(t).width; };
  const fill = (x: number, y: number, w: number, h: number, r: number, color: string, border?: string) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = color; g.fill(); if (border) { g.strokeStyle = border; g.lineWidth = 2; g.stroke(); } };
  const dial = (x: number, y: number, r: number, color: string) => { g.strokeStyle = color; g.lineWidth = 4; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.moveTo(x, y - r * 0.55); g.lineTo(x, y); g.lineTo(x + r * 0.4, y + r * 0.3); g.stroke(); };
  const pin = (x: number, y: number) => { g.strokeStyle = c.accent; g.lineWidth = 4; g.beginPath(); g.arc(x, y - 4, 10, Math.PI * 0.85, Math.PI * 2.15); g.lineTo(x, y + 16); g.closePath(); g.stroke(); };
  const short = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1)}…` : t);
  const date = (d: Date | number, o: Intl.DateTimeFormatOptions) => new Date(d).toLocaleString('de-CH', o);
  const heading = (title: string, sub: string) => { text(title, 32, 200, 39, c.text, 600); text(sub, 32, 244, 25, c.soft); };
  /** Suchfeld mit Trefferzahl und Auswahlknöpfen */
  const search = (hint: string, count: string, chips: string[], chosen: number, h: number) => {
    fill(28, 270, 664, h, 16, c.card);
    fill(50, 302, 620, 92, 10, c.bg, c.soft);
    g.strokeStyle = c.soft; g.lineWidth = 5; g.beginPath(); g.arc(90, 344, 12, 0, Math.PI * 2); g.moveTo(99, 353); g.lineTo(110, 364); g.stroke();
    text(hint, 142, 359, 29, c.soft);
    text(count, 50, 452, 24, c.soft, 500);
    text('Filter', 670, 452, 26, c.accent, 600, 'right');
    let x = 50;
    chips.forEach((t, i) => {
      g.font = '500 25px "IBM Plex Sans"';
      const w = g.measureText(t).width + 56;
      fill(x, 492, w, 80, 8, i === chosen ? c.chip : c.card, i === chosen ? undefined : c.soft);
      text(t, x + w / 2, 541, 25, c.text, 500, 'center');
      x += w + 16;
    });
  };
  const entries = (n: number) => `${n} ${n === 1 ? 'Eintrag' : 'Einträge'}`;

  g.clearRect(0, 0, W, H);
  g.save();
  g.beginPath(); g.roundRect(0, 0, W, H, 76); g.clip();
  g.fillStyle = c.bg; g.fillRect(0, 0, W, H);

  const coming = s.exams.filter((e) => e.at > s.now).sort((a, b) => a.at - b.at);
  if (s.tab === 'exams') {
    const n = coming[0], later = coming.slice(1);
    const when = (at: number) => date(at, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    heading('Deine Prüfungen', 'Termine finden und Lernen planen');
    search('Suchen', `${coming.length} ${coming.length === 1 ? 'Prüfung' : 'Prüfungen'}`, ['Alle', '7 Tage', '30 Tage', '90 Tage'], 0, 330);
    fill(28, 626, 664, 486, 16, c.card, c.line);
    text('Nächste Prüfung', 56, 694, 26, c.accent, 600);
    if (n) {
      text(short(n.name, 22), 56, 800, 42, c.text, 600);
      dial(72, 852, 15, c.soft); text(when(n.at), 104, 861, 26, c.soft);
      fill(56, 918, 608, 76, 10, c.chip); dial(96, 956, 16, c.text); text(until(n.at, s.now), 134, 967, 32, c.text, 600);
      fill(56, 1012, 608, 80, 10, c.button); text('Lernen planen', 360, 1062, 28, c.onButton, 600, 'center');
    } else {
      text('Keine Prüfung', 56, 800, 42, c.text, 600);
      text('Im Panel eine Prüfung eintragen.', 56, 852, 27, c.soft);
    }
    later.slice(0, 2).forEach((e, i) => {
      const y = 1138 + i * 140;
      fill(28, y, 664, 124, 16, c.card, c.line);
      text(short(e.name, 24), 56, y + 54, 31, c.text, 600);
      text(`${when(e.at)}  ·  ${until(e.at, s.now)}`, 56, y + 96, 23, c.soft);
    });
    if (!later.length) { fill(28, 1138, 664, 72, 12, c.card); text('Keine weiteren Prüfungen im aktuellen Filter.', 50, 1183, 25, c.soft); }
  } else if (s.tab === 'plan') {
    const day = schoolDay(s.now), minute = Math.floor((s.now - day.getTime()) / 60000);
    const active = LESSONS.find((l) => minute >= l.from && minute < l.to), next = LESSONS.find((l) => l.from > minute);
    heading('Dein Schultag', 'Zeiten, Räume & Änderungen');
    search('Stundenplan durchsuchen', entries(LESSONS.length), ['Liste', 'Woche'], 0, 330);
    fill(28, 626, 664, active && next ? 296 : 190, 16, c.card, c.line);
    text('Jetzt & danach', 56, 678, 29, c.text, 600);
    [[active, 'Jetzt'], [next, 'Nächste']].filter((v): v is [typeof LESSONS[number], string] => !!v[0]).forEach(([l, word], i) => {
      const y = 700 + i * 106;
      fill(50, y, 620, 94, 12, i || !active ? c.field : c.chip, c.line);
      text(l.name, 74, y + 40, 29, c.text, 600); text(word, 646, y + 38, 23, c.accent, 600, 'right');
      text(`${clock(l.from)}–${clock(l.to)} · Raum ${l.room}`, 74, y + 76, 25, c.soft);
    });
    let y = active && next ? 980 : 874;
    text(date(day, { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }), 32, y, 29, c.accent, 600);
    y += 24;
    for (const l of LESSONS) {
      const h = l.moved ? 156 : 114;
      if (y + h > NAV_Y - 12) break;
      fill(28, y, 664, h, 16, c.card, c.line);
      const w = text(l.name, 56, y + 48, 31, c.text, 600);
      if (l.count) text(`${l.count} Lektionen`, 76 + w, y + 47, 23, c.soft);
      text(`${clock(l.from)}–${clock(l.to)}`, 664, y + 47, 27, c.accent, 600, 'right');
      let line = y + 90;
      if (l.moved) { fill(56, y + 62, 176, 36, 8, c.chip); text('Raum geändert', 144, y + 88, 23, c.text, 600, 'center'); line = y + 134; }
      pin(68, line - 10);
      text(l.moved ? `Raum ${l.moved} → Raum ${l.room}` : `Raum ${l.room}`, 94, line, 25, c.soft);
      y += h + 14;
    }
  } else if (s.tab === 'agenda') {
    const picked = new Date(coming[0]?.at ?? s.now), y0 = picked.getFullYear(), mo = picked.getMonth(), today = new Date(s.now);
    const at = (d: number) => s.exams.filter((e) => { const x = new Date(e.at); return x.getFullYear() === y0 && x.getMonth() === mo && x.getDate() === d; });
    const lessons = (d: number) => { const w = new Date(y0, mo, d).getDay(); return w === 0 || w === 6 ? 0 : LESSONS.length; };
    const chosen = picked.getDate(), items = at(chosen).length + lessons(chosen);
    heading('Deine Woche', 'Prüfungen, Unterricht & Termine');
    search('Suche', entries(items), ['Liste', 'Kalender', 'Tag'], 1, 330);
    fill(28, 626, 664, NAV_Y - 626 + 40, 16, c.card, c.line);
    text(date(picked, { month: 'long', year: 'numeric' }), 360, 686, 31, c.text, 600, 'center');
    text(`${items} Einträge am gewählten Tag`, 360, 718, 21, c.soft, 400, 'center');
    g.strokeStyle = c.text; g.lineWidth = 4; g.beginPath(); g.moveTo(84, 674); g.lineTo(72, 688); g.lineTo(84, 702); g.moveTo(636, 674); g.lineTo(648, 688); g.lineTo(636, 702); g.stroke();
    text('Heute', 60, 776, 26, c.accent, 600);
    fill(516, 748, 152, 42, 8, c.chip); text(date(picked, { weekday: 'short', day: '2-digit', month: '2-digit' }), 592, 777, 22, c.text, 500, 'center');
    const cw = 90, first = (new Date(y0, mo, 1).getDay() + 6) % 7, days = new Date(y0, mo + 1, 0).getDate(), rows = Math.ceil((first + days) / 7), ch = Math.min(108, (NAV_Y - 858) / rows);
    ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].forEach((t, i) => text(t, 45 + (i + 0.5) * cw, 836, 23, c.soft, 500, 'center'));
    for (let d = 1; d <= days; d++) {
      const i = first + d - 1, x = 45 + (i % 7) * cw, y = 852 + Math.floor(i / 7) * ch, isToday = today.toDateString() === new Date(y0, mo, d).toDateString();
      fill(x + 3, y + 3, cw - 6, ch - 8, 14, d === chosen ? c.button : c.field, isToday ? c.accent : c.line);
      const ink = d === chosen ? c.onButton : c.text;
      text(String(d), x + 16, y + 38, 27, ink, 600);
      const dots = [at(d).length ? '#ffb68a' : '', lessons(d) ? (d === chosen ? c.onButton : c.accent) : ''].filter(Boolean);
      dots.forEach((color, k) => { g.fillStyle = color; g.beginPath(); g.arc(x + 22 + k * 17, y + ch - 24, 5, 0, Math.PI * 2); g.fill(); });
      const n = at(d).length + lessons(d);
      if (n) text(String(n), x + cw - 16, y + ch - 16, 21, d === chosen ? c.onButton : c.soft, 500, 'right');
    }
  } else {
    const rows: [number, number][] = [[5.25, 1], [4.5, 2], [s.grade, 1]], { average, needed } = gradeResult(rows, 5);
    const field = (label: string, value: string, x: number, y: number, w: number) => {
      fill(x, y, w, 84, 8, c.field, c.soft);
      g.font = '400 21px "IBM Plex Sans"';
      g.fillStyle = c.card; g.fillRect(x + 18, y - 4, g.measureText(label).width + 12, 8);
      text(label, x + 24, y + 7, 21, c.soft); text(value, x + 24, y + 54, 29);
    };
    const result = (title: string, value: string, detail: string, y: number, bad: boolean) => {
      const ink = bad ? c.onBad : c.text;
      fill(56, y, 608, 146, 14, bad ? c.bad : c.chip);
      text(title, 84, y + 40, 24, ink, 500); text(value, 84, y + 90, 46, ink, 700); text(detail, 84, y + 126, 21, ink);
    };
    heading('Noten berechnen', 'Schnitt, Zielnote und Punkte');
    fill(28, 270, 664, 742, 16, c.card, c.line);
    text('Durchschnitt', 56, 320, 29, c.text, 600);
    text('Gewicht 2 zählt doppelt.', 56, 358, 25, c.soft);
    rows.forEach(([n, w], i) => { field('Note', n.toFixed(2), 56, 392 + i * 110, 330); field('Gewicht', String(w), 404, 392 + i * 110, 176); g.strokeStyle = c.soft; g.lineWidth = 4; const y = 422 + i * 110; g.beginPath(); g.moveTo(606, y); g.lineTo(646, y); g.moveTo(618, y); g.lineTo(618, y - 7); g.lineTo(634, y - 7); g.lineTo(634, y); g.moveTo(611, y); g.lineTo(613, y + 34); g.lineTo(639, y + 34); g.lineTo(641, y); g.stroke(); });
    fill(56, 728, 270, 72, 36, c.chip); text('+  Note hinzufügen', 191, 773, 25, c.text, 600, 'center'); text('Kategorien', 420, 773, 25, c.accent, 600, 'center');
    result('Dein Durchschnitt', average.toFixed(2), average >= 4 ? 'Schnitt mindestens 4.0' : 'Schnitt unter 4.0', 836, average < 4);
    fill(28, 1036, 664, NAV_Y - 1036 + 40, 16, c.card, c.line);
    text('Zielnote', 56, 1090, 29, c.text, 600);
    field('Zielschnitt', '5.0', 56, 1126, 296); field('Gewicht', '1', 368, 1126, 296);
    result('Nächste Note', needed > 6 ? 'Nicht erreichbar' : Math.max(1, needed).toFixed(2), needed > 6 ? 'Auch die Höchstnote reicht in der nächsten Prüfung nicht.' : 'Benötigte Note, bei Bedarf aufgerundet.', 1240, needed > 6);
  }

  // Kopfzeile und untere Leiste liegen über dem Inhalt
  g.fillStyle = c.card; g.fillRect(0, 0, W, 130);
  text(TABS.find((t) => t.value === s.tab)!.title, 40, 88, 40, c.text, 600);
  g.fillStyle = c.card; g.fillRect(0, NAV_Y, W, H - NAV_Y);
  const on = TABS.findIndex((t) => t.value === s.tab);
  g.fillStyle = c.accent; g.fillRect(on * 144, NAV_Y - 2, 144, 4);
  [...TABS.map((t) => t.label), 'Optionen'].forEach((label, i) => {
    const x = 72 + i * 144, col = i === on ? c.accent : c.soft;
    g.strokeStyle = col; g.lineWidth = 4; g.beginPath();
    if (i === 0) { g.moveTo(x - 20, 1494); g.lineTo(x, 1483); g.lineTo(x + 20, 1494); g.lineTo(x, 1505); g.closePath(); g.moveTo(x - 11, 1501); g.lineTo(x - 11, 1512); g.lineTo(x + 11, 1512); g.lineTo(x + 11, 1501); }
    else if (i === 1) { g.arc(x, 1497, 16, 0, Math.PI * 2); g.moveTo(x, 1487); g.lineTo(x, 1498); g.lineTo(x + 8, 1503); }
    else if (i === 2) { g.rect(x - 15, 1484, 30, 28); g.moveTo(x - 15, 1493); g.lineTo(x + 15, 1493); }
    else if (i === 3) { g.rect(x - 15, 1482, 30, 30); g.moveTo(x - 7, 1491); g.lineTo(x + 7, 1491); g.moveTo(x - 7, 1503); g.lineTo(x + 7, 1503); }
    else { g.arc(x, 1497, 6, 0, Math.PI * 2); g.moveTo(x + 15, 1497); g.arc(x, 1497, 15, 0, Math.PI * 2); }
    g.stroke();
    text(label, x, 1548, 21, col, i === on ? 600 : 400, 'center');
  });
  g.restore();
}
