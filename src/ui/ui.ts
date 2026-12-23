import { PROJECTS, STATUS_LABEL, type Project } from '../data/projects';
import { fetchRepo, GitHubError, readCached, relTime, type RepoInfo } from '../services/github';
import { TIER_LABEL, TIERS, type CompareRow, type FrameStats, type QualityMode, type RouteResult, type Tier, type ResolutionReport , diagnoseDrift, diagnoseSummary, type DiagnoseResult } from '../core/quality';
import { isTouchDevice } from '../core/quality';
import { el } from './controls';
import { isSafeHttpsUrl } from '../data/validate';

/** Links aus der GitHub-API nur übernehmen, wenn sie wirklich auf github.com zeigen */
function githubHref(url: string, fallback: string): string {
  return isSafeHttpsUrl(url) && new URL(url).hostname === 'github.com' ? url : fallback;
}

export type QualityChoice = QualityMode | 'lite';

export interface UIHandlers {
  enter(): void;
  /** Führung: nacheinander durch alle Räume */
  guide(): void;
  guideNext(): void;
  guideStop(): void;
  goTo(index: number): void;
  back(): void;
  quality(mode: QualityChoice): void;
  sound(): boolean;
  /** Misst zwei Stufen nacheinander; leeres Ergebnis, wenn die 3D-Ansicht nicht läuft */
  compare(a: Tier, b: Tier, onStep: (tier: Tier) => void): Promise<CompareRow[]>;
  /** Messroute durch die ganze Halle; null, wenn sie nicht starten kann */
  measureRoute(seconds: number, onProgress: (phase: 'warmup' | 'measure', fraction: number) => void): Promise<RouteResult | null>;
  /** Durchgangsdiagnose an der aktuellen Stelle; null, wenn sie nicht starten kann */
  diagnose(onStep: (label: string, index: number, count: number) => void): Promise<DiagnoseResult | null>;
  lite(): void;
  /** Zur Beschreibung des aktuellen Projekts in der Projektansicht */
  describe(): void;
  motion(reduced: boolean): void;
}

function statusDot(p: Project): HTMLElement {
  const s = el('span', `status status-${p.status}`);
  s.append(el('span', 'status-mark'), el('span', '', STATUS_LABEL[p.status]));
  return s;
}

export interface TechInfo {
  gpu: string;
  tier: Tier;
  mode: QualityMode;
  stats: FrameStats;
  pixelRatio: number;
  loadedRooms: number;
  /** Längster synchroner Raumaufbau seit dem Start */
  longestBuild: { ms: number; room: string };
  /** Summe und Anzahl der gemessenen Bildraten: Halle, dann Raum 1 bis 11 (Lücken = noch nicht besucht) */
  fpsByRoom: [number, number][];
  /** Tatsächlicher Zeichenpuffer in Pixeln */
  buffer: [number, number];
  /** Abtastpunkte der Kantenglättung (0 = keine) */
  samples: number;
  resolution: ResolutionReport;
}

export class UI {
  readonly root: HTMLElement;
  private intro: HTMLElement;
  private guideBtn!: HTMLButtonElement;
  private guideBar!: HTMLElement;
  private guideText!: HTMLElement;
  private guideFill!: HTMLElement;
  private guideNextBtn!: HTMLButtonElement;
  private bootlog: HTMLOListElement;
  private bootStep: { li: HTMLElement; t0: number } | null = null;
  private crumb: HTMLElement;
  private railMarker: HTMLElement;
  private railBody: HTMLElement;
  private lastProgress = -1;
  private enterBtn: HTMLButtonElement;
  private chrome: HTMLElement;
  private rail: HTMLElement;
  private railItems: HTMLButtonElement[] = [];
  private panel: HTMLElement;
  private title: HTMLElement;
  private hint: HTMLElement;
  private passing: HTMLElement;
  private toastEl: HTMLElement;
  private notice: HTMLElement;
  private tierEl: HTMLElement;
  private qualitySelect: HTMLSelectElement;
  private motionBtn: HTMLButtonElement;
  /** Zweiter Satz Schalter im Info-Dialog, damit Ton und Bewegung auch auf schmalen Bildschirmen erreichbar sind */
  private motionBtn2!: HTMLButtonElement;
  private soundBtns: HTMLButtonElement[] = [];
  private limits: HTMLDialogElement;
  private tech: HTMLElement;
  private toastTimer = 0;
  private current = -1;
  private lastFocus: HTMLElement | null = null;
  private touch = isTouchDevice();

  constructor(host: HTMLElement, private h: UIHandlers) {
    this.root = host;

    // ---------- Intro ----------
    this.intro = el('section', 'intro');
    this.intro.setAttribute('aria-label', 'Willkommen');
    const id = el('p', 'intro-id label');
    id.append(el('span', 'mark'), el('span', '', 'NEXUS · Portfolio'));
    const word = el('h1', 'intro-title', 'Softwareprojekte von Andrin');
    const sub = el('p', 'intro-sub', `Eine begehbare 3D-Ausstellung mit ${PROJECTS.length} Projekten aus Game Development, Systems, Web und KI. Jeder Raum hat eine Demo, die im Browser wirklich rechnet.`);
    const facts = el('ul', 'intro-facts');
    for (const f of ['Three.js · WebGL 2', 'Eigene GLSL-Shader', 'Adaptive Grafikstufen', 'Auch als Liste ohne 3D']) facts.append(el('li', '', f));
    const actions = el('div', 'intro-actions');
    this.enterBtn = el('button', 'btn btn-primary btn-large', '3D wird vorbereitet …');
    this.enterBtn.type = 'button';
    this.enterBtn.disabled = true;
    this.enterBtn.addEventListener('click', () => h.enter());
    const liteBtn = el('button', 'btn btn-ghost btn-large', 'Projekte als Liste ansehen');
    liteBtn.type = 'button';
    liteBtn.addEventListener('click', () => h.lite());
    this.guideBtn = el('button', 'btn btn-ghost btn-large', 'Führung, rund 2½ Minuten');
    this.guideBtn.type = 'button';
    this.guideBtn.disabled = true;
    this.guideBtn.title = 'Die Kamera geht von selbst durch alle Räume. Jede Eingabe übergibt dir die Steuerung.';
    this.guideBtn.addEventListener('click', () => h.guide());
    actions.append(this.enterBtn, this.guideBtn, liteBtn);
    const introInner = el('div', 'intro-inner');
    introInner.append(id, word, sub, actions, facts);
    // Startprotokoll: echte Ladeschritte mit gemessener Dauer
    this.bootlog = el('ol', 'bootlog');
    this.bootlog.setAttribute('aria-label', 'Ladeschritte');
    this.bootlog.setAttribute('aria-live', 'polite');
    const head = el('li', 'bootlog-head');
    head.append(el('span', '', 'Start'), el('span', '', 'ms'));
    this.bootlog.append(head);
    this.intro.append(introInner, this.bootlog);

    // ---------- Chrome ----------
    this.chrome = el('div', 'chrome');
    this.chrome.inert = true;
    const top = el('header', 'topbar');
    const brand = el('div', 'brand');
    const mark = el('button', 'wordmark', 'NEXUS');
    mark.type = 'button';
    // Der zugängliche Name enthält die sichtbare Beschriftung (WCAG 2.5.3): Wer «NEXUS» sagt, trifft den Knopf
    mark.setAttribute('aria-label', 'NEXUS, zur Halle');
    mark.addEventListener('click', () => h.back());
    this.crumb = el('span', 'crumb');
    this.crumb.append(el('b', '', 'Halle'));
    brand.append(mark, this.crumb);
    const tools = el('div', 'tools');
    this.tierEl = el('span', 'meter');
    const qLabel = el('label', 'sr-only', 'Grafikqualität');
    qLabel.htmlFor = 'quality';
    this.qualitySelect = el('select', 'select');
    this.qualitySelect.id = 'quality';
    const opts: [QualityChoice, string][] = [['auto', 'Qualität: Auto'], ['lite', 'Lite (2D)'], ['low', 'Niedrig'], ['medium', 'Mittel'], ['high', 'Hoch'], ['ultra', 'Ultra']];
    for (const [v, l] of opts) { const o = el('option', '', l); o.value = v; this.qualitySelect.append(o); }
    this.qualitySelect.addEventListener('change', () => h.quality(this.qualitySelect.value as QualityChoice));
    const lite = el('button', 'tool-btn', '2D');
    lite.type = 'button';
    lite.title = 'Zur leichten 2D-Ansicht wechseln';
    lite.setAttribute('aria-label', 'Zur 2D-Ansicht wechseln');
    lite.addEventListener('click', () => h.lite());
    this.motionBtn = el('button', 'tool-btn tool-motion', 'Bewegung');
    this.motionBtn.type = 'button';
    this.motionBtn.setAttribute('aria-pressed', 'false');
    this.motionBtn.title = 'Bewegung reduzieren';
    const toggleMotion = () => {
      const reduced = this.motionBtn.getAttribute('aria-pressed') !== 'true';
      this.setMotion(reduced);
      h.motion(reduced);
    };
    this.motionBtn.addEventListener('click', toggleMotion);
    const toggleSound = () => {
      const on = h.sound();
      for (const b of this.soundBtns) { b.textContent = on ? 'Ton an' : 'Ton aus'; b.setAttribute('aria-pressed', String(on)); }
    };
    const sound = el('button', 'tool-btn tool-sound', 'Ton aus');
    sound.type = 'button';
    sound.setAttribute('aria-pressed', 'false');
    sound.addEventListener('click', toggleSound);
    this.soundBtns.push(sound);
    const info = el('button', 'tool-btn', 'Info');
    info.type = 'button';
    info.setAttribute('aria-label', 'Info: Einstellungen, Grenzen und Technik');
    info.addEventListener('click', () => this.limits.showModal());
    const group1 = el('div', 'toolgroup');
    group1.append(qLabel, this.qualitySelect);
    const group2 = this.tools;
    group2.append(this.motionBtn, sound, lite, info);
    tools.append(this.tierEl, group1, group2);
    top.append(brand, tools);

    // Index-Schiene
    this.rail = el('nav', 'rail');
    this.rail.setAttribute('aria-label', 'Projekte');
    const rh = el('div', 'rail-head');
    rh.append(el('span', 'label', 'Index'), el('span', 'label', `${PROJECTS.length} Räume`));
    this.railBody = el('div', 'rail-body');
    const track = el('div', 'rail-track');
    track.setAttribute('aria-hidden', 'true');
    this.railMarker = el('div', 'rail-marker');
    track.append(this.railMarker);
    const ol = el('ol');
    PROJECTS.forEach((p, i) => {
      const li = el('li');
      const b = el('button', 'rail-item');
      b.type = 'button';
      b.append(el('span', 'rail-index', `R${p.index}`), el('span', 'rail-name', p.name), el('span', 'rail-state', 'nah'));
      b.addEventListener('click', () => h.goTo(i));
      li.append(b);
      ol.append(li);
      this.railItems.push(b);
    });
    this.railBody.append(track, ol);
    this.rail.append(rh, this.railBody);

    this.title = el('div', 'plate');
    this.title.setAttribute('aria-hidden', 'true');
    this.panel = el('aside', 'panel');
    this.panel.setAttribute('aria-label', 'Projektdetails');
    this.panel.inert = true;
    this.hint = el('p', 'hint', this.tourHint());
    this.passing = el('div', 'passing');
    this.toastEl = el('div', 'toast');
    this.toastEl.setAttribute('role', 'status');
    this.notice = el('div', 'notice');
    this.notice.setAttribute('role', 'alert');
    this.notice.hidden = true;
    // Führung: Leiste mit Stand, «Weiter» und «Beenden»
    this.guideBar = el('div', 'guide');
    this.guideBar.setAttribute('role', 'group');
    this.guideBar.setAttribute('aria-label', 'Führung');
    this.guideBar.hidden = true;
    this.guideText = el('p', 'guide-now');
    this.guideText.setAttribute('aria-live', 'polite');
    const guideTrack = el('div', 'guide-track');
    guideTrack.setAttribute('aria-hidden', 'true');
    this.guideFill = el('div', 'guide-fill');
    guideTrack.append(this.guideFill);
    this.guideNextBtn = el('button', 'btn btn-ghost', 'Weiter');
    this.guideNextBtn.type = 'button';
    this.guideNextBtn.addEventListener('click', () => h.guideNext());
    const guideEnd = el('button', 'btn btn-ghost', 'Beenden');
    guideEnd.type = 'button';
    guideEnd.setAttribute('aria-label', 'Führung beenden');
    guideEnd.addEventListener('click', () => h.guideStop());
    this.guideBar.append(this.guideText, this.guideNextBtn, guideEnd, guideTrack);
    this.chrome.append(top, this.rail, this.title, this.panel, this.passing, this.hint, this.guideBar, this.toastEl);

    // ---------- Grenzen und Technik ----------
    this.limits = el('dialog', 'limits');
    this.limits.setAttribute('aria-label', 'Einstellungen, Grenzen und Technik');
    const lh = el('h2', '', 'Was hier echt ist und was nicht');
    const items = [
      'Gerendert wird mit Three.js auf WebGL 2. WebGPU ist nicht eingebaut: Die eigenen Shader sind in GLSL geschrieben und müssten für den WebGPU-Renderer in TSL neu entstehen.',
      'Rust und WebAssembly sind in dieser Version noch nicht enthalten. Der Ferrum-Benchmark läuft in JavaScript in einem Web Worker.',
      'GitHub-Daten kommen live aus der öffentlichen API, ohne Anmeldung: höchstens 60 Anfragen pro Stunde, 10 Minuten zwischengespeichert. Ein Repository ist nur für UMR hinterlegt.',
      'Die Lichtschächte sind eine Shader-Näherung, kein echtes volumetrisches Raymarching. Die Bodenspiegelung (nur Stufe Ultra) ist ein planarer Spiegel unter dem halbtransparenten Holzboden.',
      'Agenten, Server-Hardware und Arbeitsdauern sind simuliert. Countdown, Versionstresor, ML-Training, Benchmark und Orbit Defender rechnen echt, aber nur lokal im Browser.',
      'Putz, Holzboden, Eichenlamellen und Schiefer sind fotogescannte Texturen von Poly Haven (CC0) als WebP, nicht als KTX2. Die Pflanzen sind gescannte 3D-Modelle von Poly Haven (CC0). Teppiche, Halle und Exponate entstehen im Code. Farben und Stimmung der Räume sind Gestaltung für NEXUS.',
      'Ausnahme ist UMR: Geometrie (V07), Textur (V06) und Animationen (V08) werden als Projektdateien aus einem UMR-Arbeitsstand geladen. Sie können vom aktuellen Stand der Mod abweichen.'
    ];
    const ul = el('ul');
    items.forEach((t) => ul.append(el('li', '', t)));
    const sh = el('div', 'section-head');
    sh.append(el('h3', 'section-title', 'Einstellungen'));
    const settings = el('div', 'settings-row');
    this.motionBtn2 = el('button', 'btn', 'Bewegung reduzieren');
    this.motionBtn2.type = 'button';
    this.motionBtn2.setAttribute('aria-pressed', 'false');
    this.motionBtn2.addEventListener('click', toggleMotion);
    const sound2 = el('button', 'btn', 'Ton aus');
    sound2.type = 'button';
    sound2.setAttribute('aria-pressed', 'false');
    sound2.setAttribute('aria-label', 'Ton');
    sound2.addEventListener('click', toggleSound);
    this.soundBtns.push(sound2);
    settings.append(this.motionBtn2, sound2);
    const th = el('div', 'section-head');
    th.append(el('h3', 'section-title', 'Technik'), el('span', 'section-tag', 'live gemessen'));
    this.tech = el('dl', 'readouts tech');
    const close = el('button', 'btn btn-ghost', 'Schliessen');
    close.type = 'button';
    close.addEventListener('click', () => this.limits.close());
    // ---------- Qualitätsvergleich: NEXUS erklärt seine eigene Grafik ----------
    const ch = el('div', 'section-head');
    ch.append(el('h3', 'section-title', 'Qualitätsvergleich'), el('span', 'section-tag', 'auf diesem Gerät'));
    const cmp = el('div', 'compare');
    const pick = (label: string, value: Tier) => {
      const wrap = el('label', 'compare-pick');
      wrap.append(el('span', '', label));
      const s = el('select', 'select');
      for (const t of TIERS) { const o = el('option', '', TIER_LABEL[t]); o.value = t; s.append(o); }
      s.value = value;
      wrap.append(s);
      return { wrap, s };
    };
    const pa = pick('Stufe A', 'medium'), pb = pick('Stufe B', 'ultra');
    const run = el('button', 'btn', 'Vergleich messen (rund 10 Sekunden)');
    run.type = 'button';
    const status = el('p', 'tiny');
    status.setAttribute('role', 'status');
    const table = el('div', 'compare-out');
    const fmt = (n: number) => n.toLocaleString('de-CH');
    run.addEventListener('click', () => {
      const a = pa.s.value as Tier, b = pb.s.value as Tier;
      if (a === b) { status.textContent = 'Wähle zwei verschiedene Stufen.'; return; }
      run.disabled = true;
      table.replaceChildren();
      void h.compare(a, b, (t) => { status.textContent = `Messung läuft: Stufe ${TIER_LABEL[t]} … Die Kamera bitte nicht bewegen.`; }).then((rows) => {
        run.disabled = false;
        if (!rows.length) { status.textContent = 'Kein Ergebnis: Die 3D-Ansicht läuft nicht oder eine Messung ist schon unterwegs.'; return; }
        status.textContent = 'Fertig. Die vorige Einstellung ist wiederhergestellt.';
        const t = el('table', 'compare-table');
        t.append(el('caption', '', 'Gleiche Kameraposition, nacheinander gemessen: 1,8 s Aufwärmen, dann 3,2 s Messung je Stufe.'));
        const head = el('tr');
        head.append(el('th', '', 'Messwert'), ...rows.map((r) => { const th2 = el('th', '', TIER_LABEL[r.tier]); th2.scope = 'col'; return th2; }));
        const line = (label: string, f: (r: CompareRow) => string) => { const tr = el('tr'); const th2 = el('th', '', label); th2.scope = 'row'; tr.append(th2, ...rows.map((r) => el('td', '', f(r)))); return tr; };
        const na = 'nicht verfügbar';
        t.append(head,
          line('Bildabstand Median', (r) => r.available ? `${r.medianMs.toFixed(1)} ms (${Math.round(1000 / r.medianMs)} fps)` : na),
          line('Bildabstand p95', (r) => r.available ? `${r.p95Ms.toFixed(1)} ms` : na),
          line('Gemessene Bilder', (r) => fmt(r.frames)),
          line('Zeichenpuffer', (r) => `${r.buffer[0]} × ${r.buffer[1]} px`),
          line('Kantenglättung', (r) => r.samples ? `MSAA ${r.samples}×` : 'keine'),
          line('Zeichenaufrufe je Bild', (r) => fmt(r.calls)),
          line('Dreiecke je Bild', (r) => fmt(r.triangles)));
        table.append(t);
        if (rows.some((r) => !r.available)) table.append(el('p', 'tiny', 'Zu wenige Bilder für eine Zeitmessung: Das Fenster war im Hintergrund oder wird vom Browser gedrosselt. Zeichenpuffer und Zeichenaufrufe gelten trotzdem.'));
      });
    });
    cmp.append(pa.wrap, pb.wrap, run);
    const cmpNote = el('p', 'tiny', 'Bildabstände sind Zeiten zwischen zwei Bildern im Browser, keine reine Grafikkartenzeit. Der Bildschirm begrenzt sie nach unten (60 Hz = 16,7 ms).');

    // ---------- Messroute: reproduzierbarer Gang durch die ganze Halle ----------
    const routeHead = el('div', 'section-head');
    routeHead.append(el('h3', 'section-title', 'Messroute'), el('span', 'section-tag', '60 Sekunden'));
    const routeBtn = el('button', 'btn', 'Messroute starten (rund 80 Sekunden)');
    routeBtn.type = 'button';
    const routeStatus = el('p', 'tiny');
    routeStatus.setAttribute('role', 'status');
    const routeOut = el('textarea', 'field area route-out');
    routeOut.readOnly = true;
    routeOut.rows = 9;
    routeOut.hidden = true;
    routeOut.setAttribute('aria-label', 'Ergebnis der Messroute zum Kopieren');
    const routeNote = el('p', 'tiny', 'Geht bei der aktuellen Stufe vom Eingang bis ans Ende der Halle. Vorher werden alle Räume gebaut; Stufe und Auflösung bleiben während der Messung fest. Starte in der Halle und lass das Fenster im Vordergrund.');
    let lastPhase = '';
    routeBtn.addEventListener('click', () => {
      routeBtn.disabled = true;
      routeOut.hidden = true;
      lastPhase = '';
      void h.measureRoute(60, (phase, k) => {
        // Nur bei Phasenwechsel und in groben Schritten melden, damit Screenreader nicht überflutet werden
        const step = `${phase}:${Math.floor(k * 4)}`;
        if (step === lastPhase) return;
        lastPhase = step;
        routeStatus.textContent = phase === 'warmup' ? 'Aufwärmen: Alle Räume werden gebaut …' : `Messung läuft: ${Math.floor(k * 4) * 25} % der Halle.`;
      }).then((r) => {
        routeBtn.disabled = false;
        if (!r) { routeStatus.textContent = 'Nicht gestartet: Die Messroute beginnt in der Halle (nicht in einem Raum) und nur, wenn keine andere Messung läuft.'; return; }
        routeStatus.textContent = r.available ? 'Fertig. Das Ergebnis lässt sich unten kopieren.' : 'Fertig, aber nicht belastbar: Das Fenster war im Hintergrund oder der Browser hat gedrosselt.';
        const fps = r.medianMs > 0 ? Math.round(1000 / r.medianMs) : 0;
        routeOut.value = [
          `NEXUS Messroute · ${new Date().toISOString()}`,
          `Stufe ${TIER_LABEL[r.tier]} (${r.mode === 'auto' ? 'Automatik, während der Messung fest' : 'manuell'}) · adaptive Auflösung ${Math.round(r.resScale * 100)} % je Achse`,
          `Fenster ${r.css[0]} × ${r.css[1]} CSS-px · Gerätefaktor ${r.dpr} · Zeichenpuffer ${r.buffer[0]} × ${r.buffer[1]} px · ${r.samples ? `MSAA ${r.samples}×` : 'keine Kantenglättung'}`,
          `Dauer ${r.seconds} s · ${r.frames} Bilder · Median ${r.medianMs.toFixed(1)} ms (${fps} fps) · p95 ${r.p95Ms.toFixed(1)} ms`,
          `Längstes Bild ${r.maxMs.toFixed(0)} ms · ${r.longFrames} Bilder über 50 ms`,
          `Räume gebaut: ${r.rooms} von ${PROJECTS.length}`,
          `Belastbar: ${r.available ? 'ja' : 'nein'}`,
          `GPU: ${r.gpu}`,
          `Browser: ${navigator.userAgent}`
        ].join('\n');
        routeOut.hidden = false;
      });
    });

    // ---------- Durchgangsdiagnose: was kostet welcher Teil des Bildes ----------
    const diagHead = el('div', 'section-head');
    diagHead.append(el('h3', 'section-title', 'Durchgangsdiagnose'), el('span', 'section-tag', 'an dieser Stelle'));
    const diagBtn = el('button', 'btn', 'Diagnose starten (rund 35 Sekunden)');
    diagBtn.type = 'button';
    const diagStatus = el('p', 'tiny');
    diagStatus.setAttribute('role', 'status');
    const diagTable = el('div', 'compare-out');
    const diagOut = el('textarea', 'field area route-out');
    diagOut.readOnly = true;
    diagOut.rows = 10;
    diagOut.hidden = true;
    diagOut.setAttribute('aria-label', 'Ergebnis der Durchgangsdiagnose zum Kopieren');
    const diagNote = el('p', 'tiny', 'Misst bei fester Kamera zuerst das volle Bild und schaltet dann je einen Teil ab. Die Zeit der Grafikkarte kommt aus einer Zeitabfrage des Browsers (nicht in jedem Browser verfügbar) und ist nicht durch den Monitor begrenzt. Je Variante 1,3 s Aufwärmen und 2,4 s Messung: eine kurze Stichprobe, keine Dauermessung.');
    diagBtn.addEventListener('click', () => {
      diagBtn.disabled = true;
      diagTable.replaceChildren();
      diagOut.hidden = true;
      void h.diagnose((label, i, n) => { diagStatus.textContent = `Messung ${i + 1} von ${n}: ${label} … Die Kamera bitte nicht bewegen.`; }).then((r) => {
        diagBtn.disabled = false;
        if (!r) { diagStatus.textContent = 'Nicht gestartet: Die 3D-Ansicht läuft nicht oder eine andere Messung ist unterwegs.'; return; }
        diagStatus.textContent = r.available ? 'Fertig. Alle Teile sind wieder eingeschaltet.' : 'Fertig, aber nicht belastbar: Das Fenster war im Hintergrund oder der Browser hat gedrosselt.';
        const ms = (v: number | null) => (v === null ? 'nicht messbar' : `${v.toFixed(2)} ms`);
        const base = r.rows.find((x) => x.key === 'all');
        if (base?.passes) {
          const t = el('table', 'compare-table');
          t.append(el('caption', '', `Volles Bild auf Stufe ${TIER_LABEL[r.tier]}: mittlere Zeit der Grafikkarte je Durchgang.`));
          const hd = el('tr');
          for (const c of ['Durchgang', 'Grafikkarte', 'Anteil']) { const th2 = el('th', '', c); th2.scope = 'col'; hd.append(th2); }
          t.append(hd);
          for (const p of base.passes) {
            const tr = el('tr'); const th2 = el('th', '', p.label); th2.scope = 'row';
            tr.append(th2, el('td', '', ms(p.ms)), el('td', '', base.gpuMs ? `${Math.round((p.ms / base.gpuMs) * 100)} %` : '–'));
            t.append(tr);
          }
          const sum = el('tr'); const sh2 = el('th', '', 'Summe'); sh2.scope = 'row';
          sum.append(sh2, el('td', '', ms(base.gpuMs)), el('td', '', '100 %'));
          t.append(sum);
          diagTable.append(t);
        }
        const saved = diagnoseSummary(r.rows);
        const t2 = el('table', 'compare-table');
        t2.append(el('caption', '', r.gpuTimer ? 'Je ein Teil abgeschaltet: Ersparnis an Zeit der Grafikkarte gegenüber dem vollen Bild.' : 'Je ein Teil abgeschaltet: Ersparnis am Bildabstand. Dieser Browser misst keine Zeit der Grafikkarte; Unterschiede unterhalb der Bildwiederholrate bleiben unsichtbar.'));
        const hd2 = el('tr');
        for (const c of ['Variante', r.gpuTimer ? 'Grafikkarte' : 'Bildabstand', 'Ersparnis', 'Bildabstand Median']) { const th2 = el('th', '', c); th2.scope = 'col'; hd2.append(th2); }
        t2.append(hd2);
        for (const row of r.rows) {
          const sv = saved.find((x) => x.key === row.key);
          const tr = el('tr'); const th2 = el('th', '', row.label); th2.scope = 'row';
          tr.append(th2, el('td', '', r.gpuTimer ? ms(row.gpuMs) : `${row.frameMedianMs.toFixed(1)} ms`),
            el('td', '', sv ? `${sv.savedMs.toFixed(2)} ms (${Math.round(sv.share * 100)} %)` : '–'),
            el('td', '', `${row.frameMedianMs.toFixed(1)} ms`));
          t2.append(tr);
        }
        diagTable.append(t2);
        const drift = diagnoseDrift(r.rows);
        if (drift !== null) diagTable.append(el('p', 'tiny', drift > 0.15
          ? `Achtung: Das volle Bild mass am Ende ${Math.round(drift * 100)} % anders als am Anfang. Das Gerät hat sich während der Diagnose verändert; kleine Ersparnisse sind nicht belastbar.`
          : `Kontrolle: Das volle Bild mass am Ende ${Math.round(drift * 100)} % anders als am Anfang. Bezugswert ist das Mittel beider Messungen.`));
        diagOut.value = [
          `NEXUS Durchgangsdiagnose · ${new Date().toISOString()}`,
          `Stufe ${TIER_LABEL[r.tier]} · ${r.where}`,
          `Fenster ${r.css[0]} × ${r.css[1]} CSS-px · Gerätefaktor ${r.dpr} · Zeichenpuffer ${r.buffer[0]} × ${r.buffer[1]} px · ${r.samples ? `MSAA ${r.samples}×` : 'keine Kantenglättung'}`,
          `Schattenkarte ${r.shadowMap ? `${r.shadowMap} × ${r.shadowMap}` : 'aus'} · Spiegeltextur ${r.mirror ? `${r.mirror[0]} × ${r.mirror[1]}` : 'aus'} · ${fmt(r.calls)} Zeichenaufrufe · ${fmt(r.triangles)} Dreiecke`,
          `Zeit der Grafikkarte: ${r.gpuTimer ? 'gemessen (Mittel je Bild)' : 'in diesem Browser nicht messbar'}`,
          ...(base?.passes ?? []).map((p) => `  ${p.label}: ${p.ms.toFixed(2)} ms`),
          ...r.rows.map((row) => `${row.label}: ${r.gpuTimer ? `Grafikkarte ${ms(row.gpuMs)} · ` : ''}Bildabstand Median ${row.frameMedianMs.toFixed(1)} ms, p95 ${row.frameP95Ms.toFixed(1)} ms, ${row.frames} Bilder`),
          `Abweichung Anfang zu Kontrolle: ${drift === null ? 'nicht gemessen' : `${Math.round(drift * 100)} %`}`,
          `Belastbar: ${r.available && (drift ?? 0) <= 0.15 ? 'ja (kurze Stichprobe)' : 'nein'}`,
          `GPU: ${r.gpu}`,
          `Browser: ${navigator.userAgent}`
        ].join('\n');
        diagOut.hidden = false;
      });
    });

    this.limits.append(sh, settings, this.comfort, lh, ul, th, this.tech, ch, cmp, status, table, cmpNote, diagHead, diagBtn, diagStatus, diagTable, diagOut, diagNote, routeHead, routeBtn, routeStatus, routeOut, routeNote, close);

    host.append(this.intro, this.chrome, this.notice, this.limits);
  }

  private tourHint() {
    return this.touch ? 'Wischen zum Gehen · Raum antippen' : 'Scrollen oder ↑ ↓ zum Gehen · Raum anklicken oder Enter · Z frei laufen · M Plan';
  }

  /** Freies Gehen (Taste Z): Hinweis zur Steuerung zeigen */
  setWalk(on: boolean) {
    this.root.classList.toggle('is-walking', on);
    this.hint.textContent = on ? 'W A S D laufen · Ziehen oder Q E zum Drehen · Umschalt rennen · Z oder Esc beendet' : this.tourHint();
    if (on) this.toast('Frei laufen: Z oder Esc bringt dich zurück zur Führung');
  }

  get dialogOpen() { return !!document.querySelector('dialog[open]'); }

  /** Von der 3D-Engine ergänzt: Übersichtsplan in der Leiste, Regler in den Einstellungen */
  readonly tools = el('div', 'toolgroup');
  readonly comfort = el('div', 'comfort');

  setVisited(visited: ReadonlySet<string>) {
    this.railItems.forEach((b, i) => {
      const seen = visited.has(PROJECTS[i].id);
      b.classList.toggle('is-visited', seen);
      b.title = seen ? 'besucht' : '';
    });
  }

  private finishStep(state: 'done' | 'fail') {
    if (!this.bootStep) return;
    const { li, t0 } = this.bootStep;
    li.className = `is-${state}`;
    (li.querySelector('.st') as HTMLElement).textContent = state === 'done' ? 'ok' : 'err';
    (li.querySelector('.ms') as HTMLElement).textContent = String(Math.round(performance.now() - t0));
    this.bootStep = null;
  }

  /** Neuer Ladeschritt; der vorige wird mit seiner gemessenen Dauer abgeschlossen */
  setLoading(text: string) {
    this.finishStep('done');
    const li = el('li', 'is-run');
    li.append(el('span', 'st', '..'), el('span', '', text), el('span', 'ms', ''));
    this.bootlog.append(li);
    this.bootStep = { li, t0: performance.now() };
  }

  /** Erstbesuch: Einstieg sofort bedienbar, die 3D-Engine lädt erst nach dem Klick */
  waiting(deepLink: Project | null) {
    this.enterBtn.disabled = false;
    this.guideBtn.disabled = false;
    this.enterBtn.textContent = deepLink ? `Raum «${deepLink.name}» betreten` : '3D-Ausstellung betreten';
    const li = el('li');
    li.append(el('span', 'st', '--'), el('span', '', '3D lädt erst nach dem Klick'), el('span', 'ms', ''));
    this.bootlog.append(li);
  }

  /** Klick auf «betreten», die Engine wird jetzt geladen */
  loadingStarted() {
    this.enterBtn.disabled = true;
    this.guideBtn.disabled = true;
    this.enterBtn.textContent = '3D wird geladen …';
    this.setLoading('3D-Engine herunterladen');
  }

  ready(deepLink: Project | null) {
    this.finishStep('done');
    this.enterBtn.disabled = false;
    this.guideBtn.disabled = false;
    this.enterBtn.textContent = deepLink ? `Raum «${deepLink.name}» betreten` : '3D-Ausstellung betreten';
    if (!this.intro.hidden && document.activeElement === document.body) this.enterBtn.focus();
  }

  /** 3D konnte nicht starten: Einstieg sperren, Grund nennen */
  failed(reason: string) {
    this.enterBtn.disabled = true;
    this.guideBtn.disabled = true;
    this.enterBtn.textContent = '3D nicht verfügbar';
    if (!this.bootStep) this.setLoading('3D starten');
    const step = this.bootStep as { li: HTMLElement } | null;
    if (step) step.li.children[1].textContent = reason;
    this.finishStep('fail');
  }

  showChrome() {
    this.intro.classList.add('is-gone');
    this.intro.inert = true;
    this.root.classList.add('is-touring');
    this.chrome.inert = false;
    window.setTimeout(() => { this.intro.hidden = true; }, 1400);
  }

  setQualityChoice(mode: QualityMode) { this.qualitySelect.value = mode; }

  setTier(tier: Tier, mode: QualityMode) {
    this.tierEl.textContent = mode === 'auto' ? `Stufe ${TIER_LABEL[tier]} · auto` : `Stufe ${TIER_LABEL[tier]}`;
    this.qualitySelect.value = mode;
  }

  setMotion(reduced: boolean) {
    this.motionBtn.setAttribute('aria-pressed', String(reduced));
    this.motionBtn.textContent = reduced ? 'Bewegung reduziert' : 'Bewegung';
    this.motionBtn2.setAttribute('aria-pressed', String(reduced));
    this.motionBtn2.textContent = reduced ? 'Bewegung reduziert' : 'Bewegung reduzieren';
    document.documentElement.classList.toggle('reduce-motion', reduced);
  }

  /** Füllt den Technikteil im Info-Dialog, solange er offen ist */
  setTech(t: TechInfo) {
    if (!this.limits.open) return;
    const rows: [string, string][] = [
      ['Grafikstufe', `${TIER_LABEL[t.tier]}${t.mode === 'auto' ? ' (Automatik)' : ' (manuell)'}`],
      ['Bildrate', `${t.stats.fps} fps`],
      ['Bildrate je Raum', t.fpsByRoom.map(([s, n], i) => `${i ? String(i).padStart(2, '0') : 'Halle'}: ${Math.round(s / n)}`).filter(Boolean).join(' · ')],
      ['Frame-Zeit p95', `${t.stats.p95} ms`],
      ['Ruckler > 50 ms', `${t.stats.stutters} pro Sekunde`],
      // Bezugsgrösse ist die native Auflösung des Fensters (CSS-Grösse × Gerätefaktor), gemessen am echten Zeichenpuffer
      ['Zeichenpuffer', `${t.buffer[0]} × ${t.buffer[1]} px`],
      ['Anteil an nativ', `${Math.round(t.resolution.axis * 100)} % je Achse · ${Math.round(t.resolution.pixels * 100)} % der Pixel`],
      ['Begrenzung', `${t.resolution.limit} · adaptiv ${Math.round(t.resolution.adaptive * 100)} % je Achse`],
      ['Kantenglättung', t.samples ? `MSAA ${t.samples}×` : 'keine'],
      ['Geladene Räume', `${t.loadedRooms} von ${PROJECTS.length}`],
      ['Längster Raumaufbau', t.longestBuild.room ? `${Math.round(t.longestBuild.ms)} ms (${t.longestBuild.room})` : 'noch keiner'],
      ['GPU', t.gpu]
    ];
    this.tech.replaceChildren(...rows.map(([k, v]) => { const d = el('div', 'readout'); d.append(el('dt', '', k), el('dd', '', v)); return d; }));
  }

  /** Stand der Führung anzeigen; null blendet die Leiste aus. `dwellMs` > 0: im Raum angekommen, so lange bleibt die Kamera. */
  setGuide(g: { index: number; count: number; name: string; dwellMs: number } | null) {
    this.root.classList.toggle('is-guided', !!g);
    if (!g) {
      // Lag der Fokus in der Leiste, geht er sonst mit ihr verloren
      const hadFocus = this.guideBar.contains(document.activeElement);
      this.guideBar.hidden = true;
      if (hadFocus) this.panel.querySelector<HTMLElement>('h2, [tabindex]')?.focus();
      return;
    }
    this.guideBar.hidden = false;
    this.guideText.textContent = `Führung · Raum ${g.index + 1} von ${g.count} · ${g.name}`;
    this.guideNextBtn.textContent = g.index === g.count - 1 ? 'Abschliessen' : 'Weiter';
    // Fortschritt der Verweildauer: läuft erst nach der Ankunft
    const f = this.guideFill;
    f.style.transition = 'none';
    f.style.transform = 'scaleX(0)';
    if (g.dwellMs > 0) {
      void f.offsetWidth;
      f.style.transition = `transform ${g.dwellMs}ms linear`;
      f.style.transform = 'scaleX(1)';
    }
  }

  toast(msg: string) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('is-on');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('is-on'), 3200);
  }

  dismissNotice() {
    this.notice.hidden = true;
  }

  /** Hinweis mit Aktionen, bleibt bis zur Entscheidung stehen */
  showNotice(text: string, actions: { label: string; primary?: boolean; run: () => void }[]) {
    this.notice.replaceChildren(el('p', '', text));
    const row = el('div', 'notice-actions');
    for (const a of actions) {
      const b = el('button', `btn ${a.primary ? 'btn-primary' : 'btn-ghost'}`, a.label);
      b.type = 'button';
      b.addEventListener('click', () => { this.notice.hidden = true; a.run(); });
      row.append(b);
    }
    this.notice.append(row);
    this.notice.hidden = false;
    (row.firstElementChild as HTMLElement | null)?.focus();
  }

  /** Im Gang: zeigt das nächstgelegene Projekt */
  setPassing(index: number | null) {
    this.railItems.forEach((b, i) => b.classList.toggle('is-near', i === index));
    if (index === null) { this.passing.classList.remove('is-on'); return; }
    const p = PROJECTS[index];
    this.passing.replaceChildren(el('span', 'passing-index', `R${p.index}`), el('span', 'passing-name', p.name), el('span', 'passing-cta', this.touch ? 'Antippen' : 'Enter / Klick'));
    this.passing.classList.add('is-on');
  }

  /** Position im Gang (0 bis 1) als Marke am Index */
  setProgress(p: number) {
    if (Math.abs(p - this.lastProgress) < 0.002) return;
    this.lastProgress = p;
    this.railMarker.style.top = `${(4 + p * 92).toFixed(2)}%`;
  }

  setHover(on: boolean) { document.body.style.cursor = on ? 'pointer' : ''; }

  openRoom(index: number, buildControls: (host: HTMLElement) => void, tap?: string) {
    const opener = document.activeElement as HTMLElement | null;
    if (opener && opener !== document.body && !this.panel.contains(opener)) this.lastFocus = opener;
    this.current = index;
    const p = PROJECTS[index];
    this.root.classList.add('in-room');
    this.passing.classList.remove('is-on');
    this.railItems.forEach((b, i) => { b.classList.toggle('is-active', i === index); b.setAttribute('aria-current', i === index ? 'true' : 'false'); });

    this.title.replaceChildren(el('p', 'plate-code', `R${p.index} · Raum`), el('p', 'plate-name', p.room));
    this.crumb.replaceChildren(el('span', '', 'Halle'), el('span', '', '/'), el('b', '', `R${p.index} ${p.room}`));
    this.title.classList.remove('is-on');
    void this.title.offsetWidth;
    this.title.classList.add('is-on');

    const head = el('header', 'panel-head');
    const h2 = el('h2', 'panel-title', p.name);
    h2.tabIndex = -1;
    const meta = el('div', 'panel-meta');
    meta.append(el('span', 'panel-code', `R${p.index} / ${String(PROJECTS.length).padStart(2, '0')}`), statusDot(p));
    head.append(meta, h2);
    const summary = el('p', 'panel-summary', p.summary);
    let figure: HTMLElement | null = null;
    const m = p.media[0];
    if (m) {
      figure = el('figure', 'panel-figure');
      const img = el('img');
      img.src = `${import.meta.env.BASE_URL}${m.src}`;
      img.alt = m.alt; img.width = m.width; img.height = m.height; img.loading = 'lazy'; img.decoding = 'async';
      figure.append(img, el('figcaption', '', m.caption));
    }
    const stackList = el('ul', 'chips');
    p.stack.forEach((s) => stackList.append(el('li', 'chip', s)));
    const spec = el('dl', 'spec');
    const specRow = (k: string, v: string | HTMLElement) => { const dd = el('dd'); dd.append(v); spec.append(el('dt', '', k), dd); };
    specRow('Bereich', p.category);
    specRow('Projekt-Stack', stackList);
    specRow('Demo in NEXUS', p.demoTech.join(' · '));
    specRow('Raum', p.room);
    const stack = spec;

    const demo = el('section', 'panel-section');
    const dh = el('div', 'section-head');
    dh.append(el('h3', 'section-title', 'Demo'), el('span', 'section-tag', 'läuft im Browser'));
    demo.append(dh);
    const demoBody = el('div', 'demo');
    demo.append(demoBody);
    buildControls(demoBody);
    demo.append(el('p', 'demo-note', p.demoNote));

    // Verbindung zur Projektansicht: dort stehen Fallstudie, Belege und Quellen zum selben Projekt
    const more = el('div', 'panel-more');
    const moreBtn = el('button', 'btn btn-ghost', 'Zur Projektbeschreibung');
    moreBtn.type = 'button';
    moreBtn.addEventListener('click', () => this.h.describe());
    more.append(moreBtn, el('p', 'tiny', 'Dort stehen Beitrag, Belege und Quellen. Browser-Zurück bringt dich wieder in diesen Raum.'));
    const sections: HTMLElement[] = [head, ...(figure ? [figure] : []), summary, stack, more, demo];
    if (p.repo) {
      const gh = el('section', 'panel-section');
      const ghh = el('div', 'section-head');
      ghh.append(el('h3', 'section-title', 'GitHub'), el('span', 'section-tag', 'live, ohne Token'));
      gh.append(ghh);
      const ghBody = el('div', 'gh');
      gh.append(ghBody);
      this.renderGitHub(p, p.repo, ghBody);
      sections.push(gh);
    } else {
      sections.push(el('p', 'panel-norepo', 'Kein öffentliches Repository hinterlegt.'));
    }

    const nav = el('nav', 'panel-nav');
    nav.setAttribute('aria-label', 'Räume');
    const prev = el('button', 'btn btn-ghost', '← Vorheriger');
    prev.type = 'button';
    prev.addEventListener('click', () => this.h.goTo((index + PROJECTS.length - 1) % PROJECTS.length));
    const back = el('button', 'btn btn-ghost', 'Zur Halle');
    back.type = 'button';
    back.addEventListener('click', () => this.h.back());
    const next = el('button', 'btn btn-ghost', 'Nächster →');
    next.type = 'button';
    next.addEventListener('click', () => this.h.goTo((index + 1) % PROJECTS.length));
    nav.append(prev, back, next);

    // Mobil: Sheet zwischen kompakt und ausgeklappt umschalten
    const handle = el('button', 'sheet-handle');
    handle.type = 'button';
    handle.setAttribute('aria-expanded', 'false');
    handle.setAttribute('aria-label', 'Details ausklappen');
    // Sichtbare Beschriftung neben dem Griff: Das Panel lässt sich ohne Ziehen öffnen und einklappen
    const handleText = el('span', 'sheet-handle-text', 'Mehr anzeigen');
    handle.append(handleText);
    handle.addEventListener('click', () => {
      const open = !this.panel.classList.contains('is-expanded');
      this.panel.classList.toggle('is-expanded', open);
      handle.setAttribute('aria-expanded', String(open));
      handle.setAttribute('aria-label', open ? 'Details einklappen' : 'Details ausklappen');
      handleText.textContent = open ? 'Weniger anzeigen' : 'Mehr anzeigen';
    });

    const scroller = el('div', 'panel-scroll');
    scroller.append(...sections);
    this.panel.replaceChildren(handle, scroller, nav);
    this.panel.classList.remove('is-expanded');
    this.panel.classList.add('is-on');
    this.panel.inert = false;
    // Fokus ins Panel, ohne die Seite zu verschieben
    h2.focus({ preventScroll: true });
    this.hint.textContent = (tap ? `${tap} · ` : '') + (this.touch ? 'Ziehen zum Umsehen' : 'Ziehen zum Umsehen · Esc zurück · M Plan');
  }

  closeRoom(restoreFocus = true) {
    const hadFocus = this.panel.contains(document.activeElement);
    this.current = -1;
    this.root.classList.remove('in-room');
    this.panel.classList.remove('is-on');
    this.panel.inert = true;
    this.title.classList.remove('is-on');
    this.crumb.replaceChildren(el('b', '', 'Halle'));
    this.railItems.forEach((b) => { b.classList.remove('is-active'); b.setAttribute('aria-current', 'false'); });
    this.hint.textContent = this.tourHint();
    if (restoreFocus && hadFocus) {
      const target = this.lastFocus && document.contains(this.lastFocus) ? this.lastFocus : null;
      (target ?? (document.querySelector('.wordmark') as HTMLElement | null))?.focus({ preventScroll: true });
    }
  }

  get currentIndex() { return this.current; }

  setAccent(color: string) { this.root.style.setProperty('--accent', color); }

  private renderRepo(host: HTMLElement, a: HTMLAnchorElement, r: RepoInfo, stale: boolean) {
    // Den bestehenden Link im DOM lassen, damit die Tastaturposition erhalten bleibt.
    a.textContent = r.fullName;
    a.href = githubHref(r.url, a.href);
    const facts = el('dl', 'readouts');
    const fact = (k: string, v: string) => { const d = el('div', 'readout'); d.append(el('dt', '', k), el('dd', '', v)); facts.append(d); };
    fact('Letzter Push', relTime(r.pushedAt));
    fact('Sprache', r.language ?? 'unbekannt');
    fact('Sterne', String(r.stars));
    fact('Offene Issues', String(r.openIssues));
    host.append(facts);
    if (r.commits.length) {
      const ol = el('ol', 'commits');
      for (const c of r.commits) {
        const li = el('li');
        const link = el('a', 'commit-sha', c.sha);
        link.href = githubHref(c.url, a.href); link.target = '_blank'; link.rel = 'noopener';
        li.append(link, el('span', 'commit-msg', c.message), el('span', 'commit-date', c.date ? relTime(c.date) : ''));
        ol.append(li);
      }
      host.append(ol);
    }
    if (r.commitsUnavailable) host.append(el('p', 'tiny', 'Commit-Verlauf derzeit nicht verfügbar.'));
    const when = new Date(r.fetchedAt).toLocaleString('de-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    host.append(el('p', 'tiny', stale ? `Gespeicherter Stand vom ${when}` : r.fromCache ? 'Aus dem Zwischenspeicher (unter 10 Minuten alt)' : 'Gerade live geladen'));
  }

  private async renderGitHub(p: Project, repo: string, host: HTMLElement) {
    // Der Link funktioniert auch dann, wenn die API nicht antwortet
    const link = el('a', 'gh-repo', `github.com/${repo}`);
    link.href = `https://github.com/${repo}`; link.target = '_blank'; link.rel = 'noopener';
    const loading = el('p', 'muted', 'Lädt von api.github.com …');
    host.append(link, loading);
    try {
      const r = await fetchRepo(repo);
      if (!host.isConnected || this.current !== PROJECTS.indexOf(p)) return;
      loading.remove();
      this.renderRepo(host, link, r, false);
    } catch (e) {
      if (!host.isConnected || this.current !== PROJECTS.indexOf(p)) return;
      const msg = e instanceof GitHubError ? e.message : 'GitHub-Daten konnten nicht geladen werden.';
      const stale = readCached(repo);
      if (stale) {
        loading.remove();
        this.renderRepo(host, link, stale, true);
        host.append(el('p', 'tiny', msg));
      } else {
        loading.textContent = msg;
      }
    }
  }
}
