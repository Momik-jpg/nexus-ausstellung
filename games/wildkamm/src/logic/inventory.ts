// Inventar mit festen Plätzen und Stapeln, Fertigung und Haltbarkeit von Werkzeugen.
import { ITEMS, type ItemId, type Recipe } from './items.ts';

export interface Slot {
  id: ItemId;
  n: number;
  /** Verbleibende Haltbarkeit, nur bei Werkzeugen */
  dur?: number;
}

export const INV_SIZE = 30;
export const HOTBAR = 8;

export class Inventory {
  slots: (Slot | null)[];

  constructor(size = INV_SIZE) {
    this.slots = new Array(size).fill(null);
  }

  count(id: ItemId): number {
    let n = 0;
    for (const s of this.slots) if (s?.id === id) n += s.n;
    return n;
  }

  /** Legt Gegenstände ab, füllt erst bestehende Stapel. Gibt zurück, was keinen Platz mehr fand. */
  add(id: ItemId, n: number): number {
    const def = ITEMS[id];
    for (const s of this.slots) {
      if (n <= 0) break;
      if (s && s.id === id && s.n < def.stack) {
        const take = Math.min(n, def.stack - s.n);
        s.n += take;
        n -= take;
      }
    }
    for (let i = 0; i < this.slots.length && n > 0; i++) {
      if (this.slots[i]) continue;
      const take = Math.min(n, def.stack);
      this.slots[i] = { id, n: take, dur: def.tool?.durability };
      n -= take;
    }
    return n;
  }

  /** Entfernt n Stück, false wenn nicht genug vorhanden war (dann bleibt alles unverändert) */
  remove(id: ItemId, n: number): boolean {
    if (this.count(id) < n) return false;
    for (let i = this.slots.length - 1; i >= 0 && n > 0; i--) {
      const s = this.slots[i];
      if (s?.id !== id) continue;
      const take = Math.min(n, s.n);
      s.n -= take;
      n -= take;
      if (s.n === 0) this.slots[i] = null;
    }
    return true;
  }

  removeAt(i: number, n = 1): void {
    const s = this.slots[i];
    if (!s) return;
    s.n -= n;
    if (s.n <= 0) this.slots[i] = null;
  }

  swap(a: number, b: number): void {
    [this.slots[a], this.slots[b]] = [this.slots[b], this.slots[a]];
  }

  canCraft(r: Recipe): boolean {
    return (Object.entries(r.needs) as [ItemId, number][]).every(([id, n]) => this.count(id) >= n);
  }

  /** Verbraucht die Zutaten und legt das Ergebnis ab. Bei vollem Inventar wird nichts verbraucht. */
  craft(r: Recipe): boolean {
    if (!this.canCraft(r)) return false;
    const backup = this.snapshot();
    for (const [id, n] of Object.entries(r.needs) as [ItemId, number][]) this.remove(id, n);
    if (this.add(r.out, r.count) > 0) {
      this.restore(backup);
      return false;
    }
    return true;
  }

  /** Nutzt das Werkzeug im Platz i ab. true, wenn es dabei zerbrochen ist. */
  wear(i: number, amount = 1): boolean {
    const s = this.slots[i];
    if (!s || s.dur === undefined) return false;
    s.dur -= amount;
    if (s.dur <= 0) {
      this.slots[i] = null;
      return true;
    }
    return false;
  }

  snapshot(): (Slot | null)[] {
    return this.slots.map((s) => (s ? { ...s } : null));
  }

  restore(slots: (Slot | null)[]): void {
    this.slots = slots.map((s) => (s ? { ...s } : null));
  }

  isEmpty(): boolean {
    return this.slots.every((s) => !s);
  }
}
