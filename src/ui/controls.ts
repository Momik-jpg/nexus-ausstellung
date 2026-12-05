// Kleine DOM-Bausteine für die Demo-Steuerung in den Projektpanels.

let uid = 0;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function group(host: HTMLElement, label: string): HTMLElement {
  const g = el('div', 'ctl-group');
  g.append(el('div', 'ctl-label', label));
  host.append(g);
  return g;
}

/** Zieloption einer Radiogruppe für eine Taste; `null`, wenn die Taste die Gruppe nichts angeht. Läuft an den Enden um. */
export function nextRadioIndex(key: string, index: number, count: number): number | null {
  if (count <= 0) return null;
  if (key === 'ArrowRight' || key === 'ArrowDown') return (index + 1) % count;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (index + count - 1) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

export function segmented<T extends string>(host: HTMLElement, label: string, options: { value: T; label: string }[], value: T, onChange: (v: T) => void) {
  const g = group(host, label);
  const row = el('div', 'seg');
  row.setAttribute('role', 'radiogroup');
  row.setAttribute('aria-label', label);
  const buttons = options.map((o) => {
    const b = el('button', 'seg-btn', o.label);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    // Radiogruppe nach ARIA-Muster: nur die gewählte Option liegt in der Tab-Reihenfolge, Pfeiltasten wechseln innerhalb
    const sync = (v: T) => { const on = v === o.value; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; };
    sync(value);
    b.addEventListener('click', () => { buttons.forEach((x) => x.sync(o.value)); onChange(o.value); });
    row.append(b);
    return { b, sync };
  });
  // Passt der Startwert zu keiner Option, bleibt die erste erreichbar
  if (!options.some((o) => o.value === value) && buttons[0]) buttons[0].b.tabIndex = 0;
  row.addEventListener('keydown', (e) => {
    const i = buttons.findIndex((x) => x.b === e.target);
    if (i < 0) return;
    const next = nextRadioIndex(e.key, i, buttons.length);
    if (next === null) return;
    // Die Szenensteuerung (Pfeiltasten wechseln den Raum) darf diese Taste nicht auch noch auswerten
    e.preventDefault();
    e.stopPropagation();
    const target = buttons[next].b;
    target.focus();
    if (next !== i) target.click();
  });
  g.append(row);
  return { set: (v: T) => buttons.forEach((x) => x.sync(v)) };
}

export function button(host: HTMLElement, label: string, onClick: () => void, variant: 'primary' | 'ghost' = 'ghost'): HTMLButtonElement {
  const b = el('button', `btn btn-${variant}`, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  host.append(b);
  return b;
}

export function row(host: HTMLElement): HTMLElement {
  const r = el('div', 'ctl-row');
  host.append(r);
  return r;
}

export function slider(host: HTMLElement, label: string, min: number, max: number, step: number, value: number, onInput: (v: number) => void, fmt: (v: number) => string = (v) => String(v)) {
  const g = el('div', 'ctl-group');
  const id = `ctl-${++uid}`;
  const head = el('div', 'ctl-head');
  const lab = el('label', 'ctl-label', label);
  lab.htmlFor = id;
  const out = el('output', 'ctl-value', fmt(value));
  head.append(lab, out);
  const input = el('input', 'range');
  input.type = 'range';
  input.id = id;
  input.min = String(min); input.max = String(max); input.step = String(step); input.value = String(value);
  input.addEventListener('input', () => { const v = Number(input.value); out.textContent = fmt(v); onInput(v); });
  g.append(head, input);
  host.append(g);
  return input;
}

export function readouts(host: HTMLElement, items: { key: string; label: string; value?: string }[]) {
  const dl = el('dl', 'readouts');
  const map = new Map<string, HTMLElement>();
  for (const it of items) {
    const d = el('div', 'readout');
    const dt = el('dt', '', it.label);
    const dd = el('dd', '', it.value ?? '–');
    d.append(dt, dd);
    dl.append(d);
    map.set(it.key, dd);
  }
  host.append(dl);
  return (key: string, value: string) => { const e = map.get(key); if (e) e.textContent = value; };
}

export function note(host: HTMLElement, text: string): HTMLElement {
  const p = el('p', 'ctl-note', text);
  host.append(p);
  return p;
}

export function list(host: HTMLElement, cls = 'ctl-list'): HTMLOListElement {
  const ol = el('ol', cls);
  host.append(ol);
  return ol;
}
