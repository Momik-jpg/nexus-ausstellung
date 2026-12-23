// Übersichtsplan der Halle: Grundriss mit allen Räumen, dem eigenen Standort und den schon besuchten Räumen.
// Gehört zur 3D-Engine (eigener Chunk), damit der Einstieg klein bleibt.
import { PROJECTS } from '../data/projects';
import { readJSON, write } from '../core/storage';
import { nextUnvisited, parseVisited, planY, VISITED_KEY } from '../core/visited';
import { COMFORT_DEFAULT, COMFORT_KEY, COMFORT_RANGE, type Comfort } from '../core/comfort';
import { button, el, slider } from './controls';

export interface PlanHost {
  bays: readonly { side: 1 | -1; z: number }[];
  /** Standort: aktiver Raum oder −1, dazu die Lage im Gang (Welt) */
  where(): { room: number; x: number; z: number };
  goTo(index: number): void;
  guide(): void;
  onVisited(visited: ReadonlySet<string>): void;
}

const IDS = PROJECTS.map((p) => p.id);

export class Plan {
  readonly dialog = el('dialog', 'limits plan');
  private visited = parseVisited(readJSON<unknown>(VISITED_KEY, []), IDS);
  private rooms: { b: HTMLButtonElement; state: HTMLElement }[];
  private dot = el('span', 'plan-dot');
  private count = el('p', 'plan-count');
  private nextBtn: HTMLButtonElement;
  private forget: HTMLButtonElement;

  constructor(private h: PlanHost) {
    const title = el('h2', '', 'Übersichtsplan');
    title.id = 'plan-title';
    this.dialog.setAttribute('aria-labelledby', title.id);
    const map = el('div', 'plan-map');
    const hall = el('div', 'plan-hall');
    this.dot.setAttribute('aria-hidden', 'true');
    hall.append(this.dot);
    const n = PROJECTS.length;
    this.rooms = PROJECTS.map((p, i) => {
      const b = el('button', 'plan-room');
      b.type = 'button';
      const state = el('span', 'plan-state');
      b.append(el('span', 'plan-index', p.index), el('span', 'plan-name', p.name), state);
      // Grundriss: Der Eingang liegt unten, wer die Halle hinaufgeht, geht im Plan nach oben
      b.style.gridRow = `${n - i} / span 2`;
      b.style.gridColumn = h.bays[i].side < 0 ? '1' : '3';
      b.addEventListener('click', () => { this.dialog.close(); h.goTo(i); });
      map.append(b);
      return { b, state };
    });
    map.append(hall);
    const foot = el('div', 'settings-row');
    this.nextBtn = button(foot, 'Nächster neuer Raum', () => {
      const i = nextUnvisited(IDS, this.visited, h.where().room);
      this.dialog.close();
      if (i !== null) h.goTo(i);
    }, 'primary');
    button(foot, 'Führung starten', () => { this.dialog.close(); h.guide(); });
    this.forget = button(foot, 'Besuche vergessen', () => { this.visited.clear(); this.save(); this.render(); this.rooms[0].b.focus(); });
    button(foot, 'Schliessen', () => this.dialog.close());
    this.count.setAttribute('role', 'status');
    this.dialog.append(title, this.count, el('p', 'plan-end', 'Stirnwand mit Vitrine'), map, el('p', 'plan-end', 'Eingang'), foot);
    // Klick neben den Plan schliesst ihn
    this.dialog.addEventListener('click', (e) => { if (e.target === this.dialog) this.dialog.close(); });
    h.onVisited(this.visited);
  }

  get open() { return this.dialog.open; }

  show() {
    if (this.dialog.open) return;
    this.render();
    this.dialog.showModal();
    const { room } = this.h.where();
    this.rooms[Math.max(0, room)].b.focus();
  }

  visit(i: number) {
    if (this.visited.has(IDS[i])) return;
    this.visited.add(IDS[i]);
    this.save();
  }

  private save() {
    write(VISITED_KEY, [...this.visited]);
    this.h.onVisited(this.visited);
  }

  private render() {
    const { room, x, z } = this.h.where(), { bays } = this.h, n = IDS.length;
    this.rooms.forEach(({ b, state }, i) => {
      const seen = this.visited.has(IDS[i]);
      b.classList.toggle('is-visited', seen);
      if (i === room) b.setAttribute('aria-current', 'location'); else b.removeAttribute('aria-current');
      state.textContent = i === room ? 'Du bist hier' : seen ? 'besucht' : '';
    });
    this.dot.hidden = room >= 0;
    this.dot.style.top = `${(planY(z, bays[0].z, bays[n - 1].z, n) * 100).toFixed(1)}%`;
    this.dot.style.left = `${(50 + Math.max(-1, Math.min(1, x / 5)) * 38).toFixed(1)}%`;
    const all = this.visited.size === n;
    this.count.textContent = all ? `Alle ${n} Räume besucht.` : `${this.visited.size} von ${n} Räumen besucht. Ein Klick führt direkt vor das Ausstellungsstück.`;
    this.nextBtn.disabled = all;
    this.forget.disabled = this.visited.size === 0;
  }
}

/** Regler für Sichtfeld, Umsehen und Kopfbewegung; jede Änderung wirkt sofort und wird gespeichert */
export function comfortControls(host: HTMLElement, value: Comfort, apply: (c: Comfort) => void) {
  const build = () => {
    host.replaceChildren();
    const add = (k: keyof Comfort, label: string, fmt: (v: number) => string) => {
      const r = COMFORT_RANGE[k];
      slider(host, label, r.min, r.max, r.step, value[k], (v) => { value[k] = v; write(COMFORT_KEY, value); apply(value); }, fmt);
    };
    const percent = (v: number) => `${Math.round(v * 100)} %`;
    add('fov', 'Sichtfeld', (v) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)}°` : 'normal'));
    add('look', 'Empfindlichkeit beim Umsehen', percent);
    add('sway', 'Kopfbewegung beim Gehen', (v) => (v ? percent(v) : 'aus'));
    button(host, 'Regler zurücksetzen', () => {
      Object.assign(value, COMFORT_DEFAULT);
      write(COMFORT_KEY, value);
      apply(value);
      build();
      host.querySelector('button')?.focus();
    });
  };
  build();
}
