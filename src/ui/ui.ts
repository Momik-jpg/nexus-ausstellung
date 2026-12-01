import { PROJECTS, STATUS_LABEL, type Project } from '../data/projects';
import { fetchRepo, GitHubError, readCached, relTime, type RepoInfo } from '../services/github';
import { TIER_LABEL, type FrameStats, type QualityMode, type Tier } from '../core/quality';
import { isTouchDevice } from '../core/quality';
import { el } from './controls';

export type QualityChoice = QualityMode | 'lite';

export interface UIHandlers {
  enter(): void;
  goTo(index: number): void;
  back(): void;
  quality(mode: QualityChoice): void;
  sound(): boolean;
  lite(): void;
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
}

export class UI {
  readonly root: HTMLElement;
  private intro: HTMLElement;
  private loadLine: HTMLElement;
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
    const kicker = el('p', 'intro-kicker', `Eine begehbare Ausstellung · ${PROJECTS.length} Projekte`);
    const word = el('h1', 'intro-word', 'Nexus');
    const sub = el('p', 'intro-sub', 'Softwareprojekte von Andrin, gebaut als Halle aus Beton, Glas und Licht. Jeder Raum zeigt ein Projekt mit einer Demo, die du wirklich bedienen kannst.');
    const actions = el('div', 'intro-actions');
    this.enterBtn = el('button', 'btn btn-primary btn-large', '3D wird vorbereitet …');
    this.enterBtn.type = 'button';
    this.enterBtn.disabled = true;
    this.enterBtn.addEventListener('click', () => h.enter());
    const liteBtn = el('button', 'btn btn-ghost btn-large', 'Projekte direkt ansehen');
    liteBtn.type = 'button';
    liteBtn.addEventListener('click', () => h.lite());
    actions.append(this.enterBtn, liteBtn);
    this.loadLine = el('p', 'intro-load', 'Grafik wird geladen');
    this.loadLine.setAttribute('role', 'status');
    const tech = el('p', 'intro-tech', 'Three.js · WebGL 2 · eigene GLSL-Shader · PBR-Materialien');
    const introInner = el('div', 'intro-inner');
    introInner.append(kicker, word, sub, actions, this.loadLine);
    this.intro.append(introInner, tech);

    // ---------- Chrome ----------
    this.chrome = el('div', 'chrome');
    this.chrome.inert = true;
    const top = el('header', 'topbar');
    const mark = el('button', 'wordmark', 'NEXUS');
    mark.type = 'button';
    mark.setAttribute('aria-label', 'Zur Halle');
    mark.addEventListener('click', () => h.back());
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
    this.motionBtn.addEventListener('click', () => {
      const reduced = this.motionBtn.getAttribute('aria-pressed') !== 'true';
      this.setMotion(reduced);
      h.motion(reduced);
    });
    const sound = el('button', 'tool-btn tool-sound', 'Ton aus');
    sound.type = 'button';
    sound.setAttribute('aria-pressed', 'false');
    sound.addEventListener('click', () => { const on = h.sound(); sound.textContent = on ? 'Ton an' : 'Ton aus'; sound.setAttribute('aria-pressed', String(on)); });
    const info = el('button', 'tool-btn', 'Info');
    info.type = 'button';
    info.setAttribute('aria-label', 'Grenzen und Technik');
    info.addEventListener('click', () => this.limits.showModal());
    tools.append(this.tierEl, qLabel, this.qualitySelect, this.motionBtn, sound, lite, info);
    top.append(mark, tools);

    // Index-Schiene
    this.rail = el('nav', 'rail');
    this.rail.setAttribute('aria-label', 'Projekte');
    const ol = el('ol');
    PROJECTS.forEach((p, i) => {
      const li = el('li');
      const b = el('button', 'rail-item');
      b.type = 'button';
      b.append(el('span', 'rail-index', p.index), el('span', 'rail-name', p.name));
      b.addEventListener('click', () => h.goTo(i));
      li.append(b);
      ol.append(li);
      this.railItems.push(b);
    });
    this.rail.append(ol);

    this.title = el('div', 'room-title');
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
    this.chrome.append(top, this.rail, this.title, this.panel, this.passing, this.hint, this.toastEl);

    // ---------- Grenzen und Technik ----------
    this.limits = el('dialog', 'limits');
    this.limits.setAttribute('aria-label', 'Grenzen und Technik');
    const lh = el('h2', '', 'Was hier echt ist und was nicht');
    const items = [
      'Gerendert wird mit Three.js auf WebGL 2. WebGPU ist nicht eingebaut: Die eigenen Shader sind in GLSL geschrieben und müssten für den WebGPU-Renderer in TSL neu entstehen.',
      'Rust und WebAssembly sind in dieser Version noch nicht enthalten. Der Ferrum-Benchmark läuft in JavaScript in einem Web Worker.',
      'GitHub-Daten kommen live aus der öffentlichen API, ohne Anmeldung: höchstens 60 Anfragen pro Stunde, 10 Minuten zwischengespeichert. Ein Repository ist nur für UMR hinterlegt.',
      'Die Lichtschächte sind eine Shader-Näherung, kein echtes volumetrisches Raymarching. Die Bodenspiegelung (ab Stufe Hoch) ist ein planarer Spiegel unter halbtransparentem Estrich.',
      'Agenten, Server-Hardware und Arbeitsdauern sind simuliert. Countdown, Versionstresor, ML-Training, Benchmark und Minispiel rechnen echt, aber nur lokal im Browser.',
      'Texturen und Modelle entstehen zur Laufzeit im Code. Es gibt keine Bild- oder Modelldateien, deshalb auch keine KTX2- oder Meshopt-Kompression.'
    ];
    const ul = el('ul');
    items.forEach((t) => ul.append(el('li', '', t)));
    const th = el('h3', 'section-title', 'Technik, live gemessen');
    this.tech = el('dl', 'readouts tech');
    const close = el('button', 'btn btn-ghost', 'Schliessen');
    close.type = 'button';
    close.addEventListener('click', () => this.limits.close());
    this.limits.append(lh, ul, th, this.tech, close);

    host.append(this.intro, this.chrome, this.notice, this.limits);
  }

  private tourHint() {
    return this.touch ? 'Wischen zum Gehen · Raum antippen' : 'Scrollen oder ↑ ↓ zum Gehen · Raum anklicken oder Enter';
  }

  get dialogOpen() { return this.limits.open; }

  setLoading(text: string) { this.loadLine.textContent = text; }

  ready(deepLink: Project | null) {
    this.enterBtn.disabled = false;
    this.enterBtn.textContent = deepLink ? `Raum «${deepLink.name}» betreten` : '3D-Ausstellung betreten';
    this.loadLine.textContent = 'Bereit';
    if (!this.intro.hidden && document.activeElement === document.body) this.enterBtn.focus();
  }

  /** 3D konnte nicht starten: Einstieg sperren, Grund nennen */
  failed(reason: string) {
    this.enterBtn.disabled = true;
    this.enterBtn.textContent = '3D nicht verfügbar';
    this.loadLine.textContent = reason;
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
    this.tierEl.textContent = mode === 'auto' ? `Auto · ${TIER_LABEL[tier]}` : TIER_LABEL[tier];
    this.qualitySelect.value = mode;
  }

  setMotion(reduced: boolean) {
    this.motionBtn.setAttribute('aria-pressed', String(reduced));
    this.motionBtn.textContent = reduced ? 'Bewegung reduziert' : 'Bewegung';
    document.documentElement.classList.toggle('reduce-motion', reduced);
  }

  /** Füllt den Technikteil im Info-Dialog, solange er offen ist */
  setTech(t: TechInfo) {
    if (!this.limits.open) return;
    const rows: [string, string][] = [
      ['Grafikstufe', `${TIER_LABEL[t.tier]}${t.mode === 'auto' ? ' (Automatik)' : ' (manuell)'}`],
      ['Bildrate', `${t.stats.fps} fps`],
      ['Frame-Zeit p95', `${t.stats.p95} ms`],
      ['Ruckler > 50 ms', `${t.stats.stutters} pro Sekunde`],
      ['Renderauflösung', `${Math.round(t.stats.resScale * 100)} % · Faktor ${t.pixelRatio.toFixed(2)}`],
      ['Geladene Räume', `${t.loadedRooms} von ${PROJECTS.length}`],
      ['GPU', t.gpu]
    ];
    this.tech.replaceChildren(...rows.map(([k, v]) => { const d = el('div', 'readout'); d.append(el('dt', '', k), el('dd', '', v)); return d; }));
  }

  toast(msg: string) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('is-on');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('is-on'), 3200);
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
    this.passing.replaceChildren(el('span', 'passing-index', p.index), el('span', 'passing-name', p.name), el('span', 'passing-cta', this.touch ? 'Antippen' : 'Klick oder Enter'));
    this.passing.classList.add('is-on');
  }

  setHover(on: boolean) { document.body.style.cursor = on ? 'pointer' : ''; }

  openRoom(index: number, buildControls: (host: HTMLElement) => void) {
    const opener = document.activeElement as HTMLElement | null;
    if (opener && opener !== document.body && !this.panel.contains(opener)) this.lastFocus = opener;
    this.current = index;
    const p = PROJECTS[index];
    this.root.classList.add('in-room');
    this.passing.classList.remove('is-on');
    this.railItems.forEach((b, i) => { b.classList.toggle('is-active', i === index); b.setAttribute('aria-current', i === index ? 'true' : 'false'); });

    this.title.replaceChildren(el('span', 'room-index', p.index), el('span', 'room-name', p.room));
    this.title.classList.remove('is-on');
    void this.title.offsetWidth;
    this.title.classList.add('is-on');

    const head = el('header', 'panel-head');
    const h2 = el('h2', 'panel-title', p.name);
    h2.tabIndex = -1;
    head.append(el('p', 'panel-kicker', p.category), h2, statusDot(p));
    const summary = el('p', 'panel-summary', p.summary);
    const stack = el('ul', 'chips');
    p.stack.forEach((s) => stack.append(el('li', 'chip', s)));

    const demo = el('section', 'panel-section');
    demo.append(el('h3', 'section-title', 'Demo'));
    const demoBody = el('div', 'demo');
    demo.append(demoBody);
    buildControls(demoBody);
    demo.append(el('p', 'demo-note', p.demoNote));

    const sections: HTMLElement[] = [head, summary, stack, demo];
    if (p.repo) {
      const gh = el('section', 'panel-section');
      gh.append(el('h3', 'section-title', 'GitHub'));
      const ghBody = el('div', 'gh');
      gh.append(ghBody);
      this.renderGitHub(p, p.repo, ghBody);
      sections.push(gh);
    } else {
      sections.push(el('p', 'tiny panel-norepo', 'Kein öffentliches Repository hinterlegt.'));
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
    handle.addEventListener('click', () => {
      const open = !this.panel.classList.contains('is-expanded');
      this.panel.classList.toggle('is-expanded', open);
      handle.setAttribute('aria-expanded', String(open));
      handle.setAttribute('aria-label', open ? 'Details einklappen' : 'Details ausklappen');
    });

    const scroller = el('div', 'panel-scroll');
    scroller.append(...sections);
    this.panel.replaceChildren(handle, scroller, nav);
    this.panel.classList.remove('is-expanded');
    this.panel.classList.add('is-on');
    this.panel.inert = false;
    // Fokus ins Panel, ohne die Seite zu verschieben
    h2.focus({ preventScroll: true });
    this.hint.textContent = this.touch ? 'Ziehen zum Umsehen' : 'Ziehen zum Umsehen · Esc zurück · ← → Nachbarräume';
  }

  closeRoom(restoreFocus = true) {
    const hadFocus = this.panel.contains(document.activeElement);
    this.current = -1;
    this.root.classList.remove('in-room');
    this.panel.classList.remove('is-on');
    this.panel.inert = true;
    this.title.classList.remove('is-on');
    this.railItems.forEach((b) => { b.classList.remove('is-active'); b.setAttribute('aria-current', 'false'); });
    this.hint.textContent = this.tourHint();
    if (restoreFocus && hadFocus) {
      const target = this.lastFocus && document.contains(this.lastFocus) ? this.lastFocus : null;
      (target ?? (document.querySelector('.wordmark') as HTMLElement | null))?.focus({ preventScroll: true });
    }
  }

  get currentIndex() { return this.current; }

  setAccent(color: string) { this.root.style.setProperty('--accent', color); }

  private renderRepo(host: HTMLElement, r: RepoInfo, stale: boolean) {
    host.replaceChildren();
    const a = el('a', 'gh-repo', r.fullName);
    a.href = r.url; a.target = '_blank'; a.rel = 'noopener';
    const facts = el('dl', 'readouts');
    const fact = (k: string, v: string) => { const d = el('div', 'readout'); d.append(el('dt', '', k), el('dd', '', v)); facts.append(d); };
    fact('Letzter Push', relTime(r.pushedAt));
    fact('Sprache', r.language ?? 'unbekannt');
    fact('Sterne', String(r.stars));
    fact('Offene Issues', String(r.openIssues));
    host.append(a, facts);
    if (r.commits.length) {
      const ol = el('ol', 'commits');
      for (const c of r.commits) {
        const li = el('li');
        const link = el('a', 'commit-sha', c.sha);
        link.href = c.url; link.target = '_blank'; link.rel = 'noopener';
        li.append(link, el('span', 'commit-msg', c.message), el('span', 'commit-date', c.date ? relTime(c.date) : ''));
        ol.append(li);
      }
      host.append(ol);
    }
    const when = new Date(r.fetchedAt).toLocaleString('de-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    host.append(el('p', 'tiny', stale ? `Gespeicherter Stand vom ${when}` : r.fromCache ? 'Aus dem Zwischenspeicher (unter 10 Minuten alt)' : 'Gerade live geladen'));
  }

  private async renderGitHub(p: Project, repo: string, host: HTMLElement) {
    // Der Link funktioniert auch dann, wenn die API nicht antwortet
    const link = el('a', 'gh-repo', `github.com/${repo}`);
    link.href = `https://github.com/${repo}`; link.target = '_blank'; link.rel = 'noopener';
    host.append(link, el('p', 'muted', 'Lädt von api.github.com …'));
    try {
      const r = await fetchRepo(repo);
      if (this.current !== PROJECTS.indexOf(p)) return;
      this.renderRepo(host, r, false);
    } catch (e) {
      if (this.current !== PROJECTS.indexOf(p)) return;
      const msg = e instanceof GitHubError ? e.message : 'GitHub-Daten konnten nicht geladen werden.';
      const stale = readCached(repo);
      if (stale) {
        this.renderRepo(host, stale, true);
        host.append(el('p', 'tiny', msg));
      } else {
        host.replaceChildren(link, el('p', 'muted', msg));
      }
    }
  }
}
