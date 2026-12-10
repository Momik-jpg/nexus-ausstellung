// Bildschirmanzeigen: Lebensbalken, Schnellleiste, Inventar, Fertigung, Truhe, Karte, Meldungen.
import { ITEMS, RECIPES, type ItemId, type Recipe, type Station } from '../logic/items.ts';
import { HOTBAR, type Inventory, type Slot } from '../logic/inventory.ts';
import type { Vitals } from '../logic/survival.ts';
import { biomeAt, WORLD_SIZE } from '../logic/terrain.ts';
import { STAT_NAME, xpToNext, type Progress, type StatId } from '../logic/progress.ts';
import { icon } from './icons.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const STATION_NAME: Record<Station, string> = { hand: 'Hand', werkbank: 'Werkbank', lagerfeuer: 'Lagerfeuer', schmelzofen: 'Schmelzofen' };

export interface HudActions {
  craft(r: Recipe): void;
  swap(a: number, b: number): void;
  use(i: number): void;
  select(i: number): void;
  toChest(i: number): void;
  fromChest(i: number): void;
  spend(stat: StatId): void;
}

/** Angaben für die Zielanzeige über einer Kreatur */
export interface CreatureInfo {
  name: string;
  health: number;
  torpor: number | null;
  tame: number | null;
  info: string;
}

export class Hud {
  private picked: number | null = null;
  private bars = new Map<string, HTMLElement>();
  private lag = new Map<string, { v: number; hold: number; t: number }>();

  constructor(private actions: HudActions) {
    for (const el of document.querySelectorAll<HTMLElement>('#vitals .bar')) this.bars.set(el.dataset.k!, el);
    // Symbole in alle Zeilen mit data-icon setzen
    for (const el of document.querySelectorAll<HTMLElement>('[data-icon]')) {
      const em = el.querySelector('em');
      if (em) em.innerHTML = icon(el.dataset.icon!);
      // Nachlaufender Balken: zeigt kurz, wie viel gerade verloren ging
      const fill = el.querySelector(':scope > i');
      if (fill && el.classList.contains('bar')) fill.insertAdjacentHTML('beforebegin', '<b class="lag"></b>');
    }
    $('lvl-icon').innerHTML = icon('stufe');
    const strip = $('compass-strip');
    // Kompassband: zweimal 360°, damit beim Drehen kein Loch entsteht
    const dirs = ['N', '·', 'NO', '·', 'O', '·', 'SO', '·', 'S', '·', 'SW', '·', 'W', '·', 'NW', '·'];
    strip.innerHTML = [...dirs, ...dirs, ...dirs].map((d) => `<span style="display:inline-block;width:30px;text-align:center">${d.length > 1 || d === 'N' || d === 'O' || d === 'S' || d === 'W' ? `<b>${d}</b>` : d}</span>`).join('');
  }

  vitals(v: Vitals, maxHealth: number, maxStamina: number, weight: number, maxWeight: number): void {
    for (const [k, el] of this.bars) {
      const frac = k === 'weight' ? Math.min(1, weight / maxWeight) : v[k as keyof Vitals] / 100;
      (el.querySelector('i') as HTMLElement).style.transform = `scaleX(${frac})`;
      // Für die runde Anzeige auf kleinen Bildschirmen
      el.style.setProperty('--f', frac.toFixed(3));
      const lag = el.querySelector('.lag') as HTMLElement | null;
      if (lag) {
        // Nachlauf: kleine, stetige Abnahme (Hunger) zeigt nichts, ein Treffer bleibt kurz hell stehen
        const now = performance.now();
        const st = this.lag.get(k) ?? { v: frac, hold: 0, t: now };
        const dt = Math.min(0.1, (now - st.t) / 1000);
        st.t = now;
        if (frac >= st.v || st.v - frac < 0.015) { st.v = frac; st.hold = now + 450; }
        else if (now > st.hold) st.v = Math.max(frac, st.v - dt * 0.5);
        this.lag.set(k, st);
        lag.style.transform = `scaleX(${st.v})`;
      }
      const label = k === 'health' ? `${Math.ceil((v.health / 100) * maxHealth)}/${maxHealth}` : k === 'stamina' ? `${Math.round((v.stamina / 100) * maxStamina)}/${maxStamina}` : k === 'weight' ? `${weight.toFixed(0)}/${maxWeight}` : `${Math.round(v[k as keyof Vitals])}`;
      const vEl = el.querySelector('.v') as HTMLElement;
      if (vEl.textContent !== label) vEl.textContent = label;
      el.classList.toggle('low', k !== 'weight' && frac < 0.2);
      if (k === 'weight') el.classList.toggle('over', weight > maxWeight);
    }
  }

  level(p: Progress): void {
    $('lvl').textContent = String(p.level);
    $('xp-bar').style.transform = `scaleX(${Math.min(1, p.xp / xpToNext(p.level))})`;
    const pts = $('pts');
    pts.hidden = p.points === 0;
    pts.textContent = `+${p.points} Punkte (Tab)`;
  }

  mount(info: { name: string; health: number; fire: number | null } | null): void {
    $('mount').hidden = !info;
    if (!info) return;
    $('mount-name').textContent = info.name;
    $('mount-hp').style.transform = `scaleX(${info.health})`;
    $('mount-fire-row').hidden = info.fire === null;
    $('mount-breath-hint').hidden = info.fire === null;
    if (info.fire !== null) $('mount-fire').style.transform = `scaleX(${info.fire})`;
  }

  creature(c: CreatureInfo | null): void {
    if (!c) return;
    $('target').hidden = false;
    $('target-name').textContent = c.name;
    $('target-bar').style.transform = `scaleX(${c.health})`;
    $('target-bar').parentElement!.parentElement!.hidden = false;
    $('target-torpor-row').hidden = c.torpor === null;
    if (c.torpor !== null) $('target-torpor').style.transform = `scaleX(${c.torpor})`;
    $('target-tame-row').hidden = c.tame === null;
    if (c.tame !== null) $('target-tame').style.transform = `scaleX(${c.tame})`;
    $('target-info').textContent = c.info;
  }

  clock(time: string, day: number): void {
    $('clock-time').textContent = time;
    $('clock-day').textContent = `Tag ${day}`;
  }

  /** yaw 0 schaut nach Norden (-z) */
  compass(yaw: number): void {
    const deg = ((-yaw * 180) / Math.PI + 360) % 360;
    // 16 Marken à 30 px decken 360° ab; mittlere Kopie zentrieren
    const px = (deg / 360) * 480 + 480 + 15 - 180;
    $('compass-strip').style.transform = `translateX(${-px}px)`;
  }

  prompt(html: string): void {
    const el = $('prompt');
    if (el.innerHTML !== html) el.innerHTML = html;
    $('crosshair').classList.toggle('hot', html !== '');
  }

  target(name: string | null, frac: number | null = null): void {
    $('target').hidden = !name;
    if (name) {
      $('target-name').textContent = name;
      $('target-bar').parentElement!.parentElement!.hidden = frac === null;
      if (frac !== null) $('target-bar').style.transform = `scaleX(${frac})`;
      $('target-torpor-row').hidden = true;
      $('target-tame-row').hidden = true;
      $('target-info').textContent = '';
    }
  }

  craftProgress(name: string | null, frac = 0, queued = 0): void {
    $('craftbar').hidden = !name;
    if (name) {
      $('craft-name').textContent = queued > 1 ? `${name} (+${queued - 1})` : name;
      $('craft-bar').style.transform = `scaleX(${frac})`;
    }
  }

  /** Erträge zusammenfassen: «+6 Holz» statt sechs Zeilen «+1 Holz» */
  gain(name: string, n: number): void {
    const last = $('log').lastElementChild as HTMLElement | null;
    if (last?.dataset.gain === name) {
      const total = Number(last.dataset.n) + n;
      last.dataset.n = String(total);
      last.textContent = `+${total} ${name}`;
      // Animation neu starten, damit die Zeile wieder voll sichtbar ist
      last.style.animation = 'none';
      void last.offsetWidth;
      last.style.animation = '';
      return;
    }
    const li = this.log(`+${n} ${name}`);
    li.dataset.gain = name;
    li.dataset.n = String(n);
  }

  log(text: string, kind: 'good' | 'bad' | '' = ''): HTMLElement {
    const li = document.createElement('li');
    li.textContent = text;
    if (kind) li.className = kind;
    const log = $('log');
    log.append(li);
    while (log.children.length > 6) log.firstElementChild!.remove();
    li.addEventListener('animationend', () => li.remove());
    return li;
  }

  private slotHtml(s: Slot | null, i: number, key?: string): string {
    if (!s) return `<div class="slot" data-i="${i}">${key ? `<span class="k">${key}</span>` : ''}</div>`;
    const def = ITEMS[s.id];
    const dur = s.dur !== undefined && def.tool ? `<span class="dur"><i style="width:${(s.dur / def.tool.durability) * 100}%"></i></span>` : '';
    return `<div class="slot" data-i="${i}" title="${def.name}">${key ? `<span class="k">${key}</span>` : ''}${icon(s.id)}${s.n > 1 ? `<span class="n">${s.n}</span>` : ''}${dur}</div>`;
  }

  hotbar(inv: Inventory, sel: number): void {
    const html = inv.slots.slice(0, HOTBAR).map((s, i) => this.slotHtml(s, i, String(i + 1))).join('');
    const el = $('hotbar');
    if (el.dataset.h !== html + sel) {
      el.dataset.h = html + sel;
      el.innerHTML = html;
      el.children[sel]?.classList.add('sel');
    }
  }

  inventory(inv: Inventory, sel: number, stations: Set<Station>, chest: { id: ItemId; n: number; dur?: number }[] | null, p: Progress, derived: Record<StatId, string>): void {
    const ps = $('player-stats');
    ps.innerHTML = `<h3>${icon('stufe', 20)} Stufe ${p.level} <small style="color:var(--dim);font-weight:400">${p.xp}/${xpToNext(p.level)} EP${p.points ? ` · <b style="color:#e8c23a">${p.points} Punkte frei</b>` : ''}</small></h3>` +
      (Object.keys(STAT_NAME) as StatId[]).map((k) => `<div class="row">${icon(k === 'gewicht' ? 'gewicht' : k === 'leben' ? 'leben' : k === 'ausdauer' ? 'ausdauer' : k)}<span>${STAT_NAME[k]}</span><span>${derived[k]}</span><button data-stat="${k}" ${p.points ? '' : 'disabled'} aria-label="${STAT_NAME[k]} erhöhen">+</button></div>`).join('');
    ps.querySelectorAll<HTMLButtonElement>('button[data-stat]').forEach((b) => (b.onclick = () => this.actions.spend(b.dataset.stat as StatId)));

    const grid = $('inv-grid');
    grid.innerHTML = inv.slots.map((s, i) => this.slotHtml(s, i, i < HOTBAR ? String(i + 1) : undefined)).join('');
    grid.children[sel]?.classList.add('sel');
    if (this.picked !== null) grid.children[this.picked]?.classList.add('pick');
    grid.querySelectorAll<HTMLElement>('.slot').forEach((el) => {
      const i = Number(el.dataset.i);
      el.onclick = () => {
        if (chest) return this.actions.toChest(i);
        if (this.picked === null) {
          if (inv.slots[i]) this.picked = i;
          else this.actions.select(i < HOTBAR ? i : sel);
        } else {
          this.actions.swap(this.picked, i);
          this.picked = null;
        }
        this.refresh();
      };
      el.oncontextmenu = (e) => {
        e.preventDefault();
        this.actions.use(i);
      };
    });

    $('chest').hidden = !chest;
    if (chest) {
      const cg = $('chest-grid');
      cg.innerHTML = chest.map((s, i) => this.slotHtml(s as Slot, i)).join('') + '<div class="slot"></div>'.repeat(Math.max(0, 16 - chest.length));
      cg.querySelectorAll<HTMLElement>('.slot[data-i]').forEach((el) => (el.onclick = () => this.actions.fromChest(Number(el.dataset.i))));
    }

    $('stations').textContent = `In der Nähe: ${[...stations].map((s) => STATION_NAME[s]).join(', ')}`;
    const list = $('recipes');
    list.innerHTML = '';
    for (const r of RECIPES) {
      const def = ITEMS[r.out];
      const here = stations.has(r.station);
      const ok = here && inv.canCraft(r);
      const needs = (Object.entries(r.needs) as [ItemId, number][]).map(([id, n]) => `<span class="${inv.count(id) >= n ? '' : 'miss'}">${n} ${ITEMS[id].name}</span>`).join(' · ');
      const li = document.createElement('li');
      li.innerHTML = `<button ${ok ? '' : 'disabled'} data-out="${r.out}">${icon(r.out, 28)}<span><b>${def.name}${r.count > 1 ? ` ×${r.count}` : ''}</b><br><span class="needs">${needs}</span></span><span class="st" style="${here ? '' : 'color:var(--bad)'}">${STATION_NAME[r.station]}</span></button>`;
      li.querySelector('button')!.onclick = () => this.actions.craft(r);
      list.append(li);
    }
  }

  private refresher: () => void = () => {};
  onRefresh(fn: () => void): void {
    this.refresher = fn;
  }
  refresh(): void {
    this.refresher();
  }
  clearPick(): void {
    this.picked = null;
  }

  private mapBase: ImageData | null = null;
  map(seed: number, player: { x: number; z: number; yaw: number }, marks: { x: number; z: number; color: string; label?: string }[]): void {
    const cv = $<HTMLCanvasElement>('map-canvas');
    const ctx = cv.getContext('2d')!;
    const N = cv.width;
    if (!this.mapBase) {
      const img = ctx.createImageData(N, N);
      const col: Record<string, [number, number, number]> = { wasser: [44, 110, 138], strand: [216, 198, 144], wiese: [122, 160, 74], wald: [79, 122, 55], fels: [138, 133, 122], gipfel: [220, 218, 212] };
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const c = col[biomeAt((x / N - 0.5) * WORLD_SIZE, (y / N - 0.5) * WORLD_SIZE, seed)];
          const o = (y * N + x) * 4;
          img.data[o] = c[0];
          img.data[o + 1] = c[1];
          img.data[o + 2] = c[2];
          img.data[o + 3] = 255;
        }
      this.mapBase = img;
    }
    ctx.putImageData(this.mapBase, 0, 0);
    const toMap = (x: number, z: number) => [(x / WORLD_SIZE + 0.5) * N, (z / WORLD_SIZE + 0.5) * N];
    ctx.font = '12px sans-serif';
    const labelled: [number, number][] = [];
    for (const m of marks) {
      const [x, y] = toMap(m.x, m.z);
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      // Beschriftung nur, wenn sie keine andere überdeckt
      if (m.label && labelled.every(([lx, ly]) => Math.abs(lx - x) > 60 || Math.abs(ly - y) > 14)) {
        labelled.push([x, y]);
        ctx.fillStyle = '#fff';
        ctx.fillText(m.label, x + 7, y + 4);
      }
    }
    const [px, py] = toMap(player.x, player.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-player.yaw);
    ctx.fillStyle = '#e8a23a';
    ctx.strokeStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(6, 7);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
