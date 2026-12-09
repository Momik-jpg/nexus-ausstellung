// Bildschirmanzeigen: Lebensbalken, Schnellleiste, Inventar, Fertigung, Truhe, Karte, Meldungen.
import { ITEMS, RECIPES, type ItemId, type Recipe, type Station } from '../logic/items.ts';
import { HOTBAR, type Inventory, type Slot } from '../logic/inventory.ts';
import type { Vitals } from '../logic/survival.ts';
import { biomeAt, WORLD_SIZE } from '../logic/terrain.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const STATION_NAME: Record<Station, string> = { hand: 'Hand', werkbank: 'Werkbank', lagerfeuer: 'Lagerfeuer', schmelzofen: 'Schmelzofen' };

export interface HudActions {
  craft(r: Recipe): void;
  swap(a: number, b: number): void;
  use(i: number): void;
  select(i: number): void;
  toChest(i: number): void;
  fromChest(i: number): void;
}

export class Hud {
  private picked: number | null = null;
  private bars = new Map<string, HTMLElement>();

  constructor(private actions: HudActions) {
    for (const el of document.querySelectorAll<HTMLElement>('#vitals .bar')) this.bars.set(el.dataset.k!, el);
    const strip = $('compass-strip');
    // Kompassband: zweimal 360°, damit beim Drehen kein Loch entsteht
    const dirs = ['N', '·', 'NO', '·', 'O', '·', 'SO', '·', 'S', '·', 'SW', '·', 'W', '·', 'NW', '·'];
    strip.innerHTML = [...dirs, ...dirs, ...dirs].map((d) => `<span style="display:inline-block;width:30px;text-align:center">${d.length > 1 || d === 'N' || d === 'O' || d === 'S' || d === 'W' ? `<b>${d}</b>` : d}</span>`).join('');
  }

  vitals(v: Vitals): void {
    for (const [k, el] of this.bars) {
      const val = v[k as keyof Vitals];
      (el.querySelector('i') as HTMLElement).style.transform = `scaleX(${val / 100})`;
      el.classList.toggle('low', val < 20);
    }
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

  target(name: string | null, frac = 0): void {
    $('target').hidden = !name;
    if (name) {
      $('target-name').textContent = name;
      $('target-bar').style.transform = `scaleX(${frac})`;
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
    return `<div class="slot" data-i="${i}" title="${def.name}">${key ? `<span class="k">${key}</span>` : ''}${def.icon}${s.n > 1 ? `<span class="n">${s.n}</span>` : ''}${dur}</div>`;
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

  inventory(inv: Inventory, sel: number, stations: Set<Station>, chest: { id: ItemId; n: number; dur?: number }[] | null): void {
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
      li.innerHTML = `<button ${ok ? '' : 'disabled'} data-out="${r.out}"><span style="font-size:1.4rem">${def.icon}</span><span><b>${def.name}${r.count > 1 ? ` ×${r.count}` : ''}</b><br><span class="needs">${needs}</span></span><span class="st" style="${here ? '' : 'color:var(--bad)'}">${STATION_NAME[r.station]}</span></button>`;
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
