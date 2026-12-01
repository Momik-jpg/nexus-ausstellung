import { PROJECTS, STATUS_LABEL, type Project } from '../data/projects';
import { fetchRepo, GitHubError, relTime } from '../services/github';
import type { QualityMode, Tier } from '../core/quality';
import { el } from './controls';

export interface UIHandlers {
  enter(): void;
  goTo(index: number): void;
  back(): void;
  quality(mode: QualityMode): void;
  sound(): boolean;
}

const TIER_LABEL: Record<Tier, string> = { low: 'Niedrig', medium: 'Mittel', high: 'Hoch' };

function statusDot(p: Project): HTMLElement {
  const s = el('span', `status status-${p.status}`);
  s.append(el('span', 'status-mark'), el('span', '', STATUS_LABEL[p.status]));
  return s;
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
  private fpsEl: HTMLElement;
  private tierEl: HTMLElement;
  private limits: HTMLDialogElement;
  private toastTimer = 0;
  private current = -1;

  constructor(host: HTMLElement, private h: UIHandlers, gpuName: string) {
    this.root = host;

    // ---------- Intro ----------
    this.intro = el('section', 'intro');
    this.intro.setAttribute('aria-label', 'Willkommen');
    const kicker = el('p', 'intro-kicker', 'Eine begehbare Ausstellung · 11 Projekte');
    const word = el('h1', 'intro-word', 'Nexus');
    const sub = el('p', 'intro-sub', 'Softwareprojekte von Andrin, gebaut als Halle aus Beton, Glas und Licht. Jeder Raum zeigt ein Projekt mit einer Demo, die du wirklich bedienen kannst.');
    this.enterBtn = el('button', 'btn btn-primary btn-large', 'Wird vorbereitet …');
    this.enterBtn.type = 'button';
    this.enterBtn.disabled = true;
    this.enterBtn.addEventListener('click', () => h.enter());
    this.loadLine = el('p', 'intro-load', 'Texturen werden erzeugt');
    const tech = el('p', 'intro-tech', 'Three.js · WebGL 2 · eigene GLSL-Shader · PBR-Materialien');
    const introInner = el('div', 'intro-inner');
    introInner.append(kicker, word, sub, this.enterBtn, this.loadLine);
    this.intro.append(introInner, tech);

    // ---------- Chrome ----------
    this.chrome = el('div', 'chrome');
    const top = el('header', 'topbar');
    const mark = el('button', 'wordmark', 'NEXUS');
    mark.type = 'button';
    mark.setAttribute('aria-label', 'Zur Halle');
    mark.addEventListener('click', () => h.back());
    const tools = el('div', 'tools');
    const qLabel = el('label', 'sr-only', 'Grafikqualität');
    qLabel.htmlFor = 'quality';
    const q = el('select', 'select');
    q.id = 'quality';
    for (const [v, l] of [['auto', 'Qualität: Auto'], ['low', 'Niedrig'], ['medium', 'Mittel'], ['high', 'Hoch']] as const) {
      const o = el('option', '', l); o.value = v; q.append(o);
    }
    q.addEventListener('change', () => h.quality(q.value as QualityMode));
    this.tierEl = el('span', 'meter');
    this.fpsEl = el('span', 'meter');
    const sound = el('button', 'tool-btn', 'Ton aus');
    sound.type = 'button';
    sound.setAttribute('aria-pressed', 'false');
    sound.addEventListener('click', () => { const on = h.sound(); sound.textContent = on ? 'Ton an' : 'Ton aus'; sound.setAttribute('aria-pressed', String(on)); });
    const lim = el('button', 'tool-btn', 'Grenzen');
    lim.type = 'button';
    lim.addEventListener('click', () => this.limits.showModal());
    tools.append(this.tierEl, this.fpsEl, qLabel, q, sound, lim);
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
    this.hint = el('p', 'hint', 'Scrollen oder ↑ ↓ zum Gehen · Raum anklicken zum Betreten');
    this.passing = el('div', 'passing');
    this.toastEl = el('div', 'toast');
    this.toastEl.setAttribute('role', 'status');
    this.chrome.append(top, this.rail, this.title, this.panel, this.passing, this.hint, this.toastEl);

    // ---------- Grenzen ----------
    this.limits = el('dialog', 'limits');
    this.limits.setAttribute('aria-label', 'Technische Grenzen');
    const lh = el('h2', '', 'Was hier echt ist und was nicht');
    const items = [
      'Gerendert wird mit Three.js auf WebGL 2. Ein WebGPU-Renderer ist noch nicht eingebaut.',
      'Rust und WebAssembly sind in dieser Version noch nicht enthalten. Der Ferrum-Benchmark läuft in JavaScript in einem Web Worker.',
      'GitHub-Daten kommen live aus der öffentlichen API, ohne Anmeldung: höchstens 60 Anfragen pro Stunde, 10 Minuten zwischengespeichert. Ein Repository ist nur für UMR hinterlegt.',
      'Die Lichtschächte sind eine Shader-Näherung, kein echtes volumetrisches Raymarching. Die Bodenspiegelung (Stufe Hoch) ist ein planarer Spiegel unter halbtransparentem Estrich.',
      'Agenten, Server-Hardware und Arbeitsdauern sind simuliert. Countdown, Versionstresor, ML-Training, Benchmark und Minispiel rechnen echt, aber nur lokal im Browser.',
      'Es gibt keinen Mehrspielermodus und keine Speicherung auf einem Server.',
      `Erkannte GPU: ${gpuName}`
    ];
    const ul = el('ul');
    items.forEach((t) => ul.append(el('li', '', t)));
    const close = el('button', 'btn btn-ghost', 'Schliessen');
    close.type = 'button';
    close.addEventListener('click', () => this.limits.close());
    this.limits.append(lh, ul, close);

    host.append(this.intro, this.chrome, this.limits);
  }

  setLoading(text: string) { this.loadLine.textContent = text; }

  ready() {
    this.enterBtn.disabled = false;
    this.enterBtn.textContent = 'Ausstellung betreten';
    this.loadLine.textContent = 'Bereit';
    this.enterBtn.focus();
  }

  showChrome() {
    this.intro.classList.add('is-gone');
    this.root.classList.add('is-touring');
    window.setTimeout(() => { this.intro.hidden = true; }, 1400);
  }

  setTier(tier: Tier, mode: QualityMode) { this.tierEl.textContent = mode === 'auto' ? `Auto · ${TIER_LABEL[tier]}` : TIER_LABEL[tier]; }
  setFps(fps: number) { this.fpsEl.textContent = `${fps} fps`; }

  toast(msg: string) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('is-on');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('is-on'), 2600);
  }

  /** Im Gang: zeigt das nächstgelegene Projekt */
  setPassing(index: number | null) {
    this.railItems.forEach((b, i) => b.classList.toggle('is-near', i === index));
    if (index === null) { this.passing.classList.remove('is-on'); return; }
    const p = PROJECTS[index];
    this.passing.replaceChildren(el('span', 'passing-index', p.index), el('span', 'passing-name', p.name), el('span', 'passing-cta', 'Klick oder Enter'));
    this.passing.classList.add('is-on');
  }

  setHover(on: boolean) { document.body.style.cursor = on ? 'pointer' : ''; }

  openRoom(index: number, buildControls: (host: HTMLElement) => void) {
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
    head.append(el('p', 'panel-kicker', p.category), el('h2', 'panel-title', p.name), statusDot(p));
    const summary = el('p', 'panel-summary', p.summary);
    const stack = el('ul', 'chips');
    p.stack.forEach((s) => stack.append(el('li', 'chip', s)));

    const demo = el('section', 'panel-section');
    demo.append(el('h3', 'section-title', 'Demo'));
    const demoBody = el('div', 'demo');
    demo.append(demoBody);
    buildControls(demoBody);
    demo.append(el('p', 'demo-note', p.demoNote));

    const gh = el('section', 'panel-section');
    gh.append(el('h3', 'section-title', 'GitHub'));
    const ghBody = el('div', 'gh');
    gh.append(ghBody);
    this.renderGitHub(p, ghBody);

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

    const scroller = el('div', 'panel-scroll');
    scroller.append(head, summary, stack, demo, gh);
    this.panel.replaceChildren(scroller, nav);
    this.panel.style.setProperty('--accent', '');
    this.panel.classList.add('is-on');
    this.hint.textContent = 'Ziehen zum Umsehen · Esc zurück · ← → Nachbarräume';
  }

  closeRoom() {
    this.current = -1;
    this.root.classList.remove('in-room');
    this.panel.classList.remove('is-on');
    this.title.classList.remove('is-on');
    this.railItems.forEach((b) => { b.classList.remove('is-active'); b.setAttribute('aria-current', 'false'); });
    this.hint.textContent = 'Scrollen oder ↑ ↓ zum Gehen · Raum anklicken zum Betreten';
  }

  get currentIndex() { return this.current; }

  setAccent(color: string) { this.root.style.setProperty('--accent', color); }

  private async renderGitHub(p: Project, host: HTMLElement) {
    if (!p.repo) {
      host.append(el('p', 'muted', 'Für dieses Projekt ist kein öffentliches Repository hinterlegt. Live-Daten gibt es deshalb nicht.'));
      return;
    }
    host.append(el('p', 'muted', 'Lädt von api.github.com …'));
    try {
      const r = await fetchRepo(p.repo);
      if (this.current !== PROJECTS.indexOf(p)) return;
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
      host.append(el('p', 'tiny', r.fromCache ? 'Aus dem Zwischenspeicher (unter 10 Minuten alt)' : 'Gerade live geladen'));
    } catch (e) {
      host.replaceChildren(el('p', 'muted', e instanceof GitHubError ? e.message : 'GitHub-Daten konnten nicht geladen werden.'));
    }
  }

  renderFallback(reason: string) {
    this.root.replaceChildren();
    const s = el('main', 'fallback');
    s.append(el('h1', 'intro-word', 'Nexus'), el('p', 'intro-sub', `Die 3D-Ausstellung braucht WebGL 2 (${reason}). Hier ist die Textfassung.`));
    const ol = el('ol', 'fallback-list');
    for (const p of PROJECTS) {
      const li = el('li');
      li.append(el('span', 'rail-index', p.index), el('h2', '', p.name), statusDot(p), el('p', '', p.summary), el('p', 'muted', p.stack.join(' · ')));
      if (p.repo) { const a = el('a', '', `github.com/${p.repo}`); a.href = `https://github.com/${p.repo}`; li.append(a); }
      ol.append(li);
    }
    s.append(ol);
    this.root.append(s);
    document.getElementById('gl')?.remove();
  }
}
