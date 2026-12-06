// Lebenszyklus und Fehlerisolation der Exponate.
// Die Engine ruft Exponate nie direkt auf, sondern über diese Hülle. Sie hält den Zustand fest, lässt nur erlaubte
// Übergänge zu (kein doppeltes Betreten oder Verlassen) und fängt Fehler ab: Fällt ein Exponat aus, steht es still
// und meldet das im eigenen Panel; Renderschleife, Halle und die übrigen Räume laufen weiter.
// Ohne Abhängigkeit zu three.js und DOM-Typen der Exponate, damit die Regeln in Node prüfbar sind.

export type Phase =
  /** gebaut, noch nie betreten */
  | 'ready'
  /** der Besucher ist im Raum */
  | 'active'
  /** gebaut und verlassen; wird noch gezeichnet, solange der Raum sichtbar ist */
  | 'inactive'
  /** ausgefallen: wird nicht mehr aufgerufen */
  | 'failed'
  /** Ressourcen freigegeben; jeder weitere Aufruf wird ignoriert */
  | 'disposed';

export interface Hooks {
  update?(dt: number, t: number, active: boolean): void;
  buildControls?(host: unknown): void;
  onEnter?(): void;
  onLeave?(): void;
  pointer?(ray: unknown, type: 'down' | 'move' | 'up'): boolean;
  key?(e: unknown, down: boolean): boolean;
  setTier?(s: unknown): void;
  showPoint?(key: string): void;
  dispose?(): void;
}
export interface Failure { where: keyof Hooks | 'create'; message: string }
export interface Lifecycle {
  readonly phase: Phase;
  readonly failure: Failure | null;
}

const text = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e));

/**
 * Umhüllt ein Exponat. Das Ergebnis hat dieselben Felder wie das Exponat und zusätzlich `phase` und `failure`.
 * @param renderFailure zeichnet den Ausfall in das Panel, wenn `buildControls` für ein ausgefallenes Exponat aufgerufen wird
 */
export function guard<T extends Hooks>(target: T, onFail: (f: Failure) => void, renderFailure: (host: unknown, f: Failure) => void): T & Lifecycle {
  let phase: Phase = 'ready';
  let failure: Failure | null = null;
  const fail = (where: Failure['where'], e: unknown) => {
    if (phase === 'failed' || phase === 'disposed') return;
    phase = 'failed';
    failure = { where, message: text(e) };
    try { onFail(failure); } catch { /* das Melden darf den Ausfall nicht vergrössern */ }
  };
  const live = () => phase !== 'failed' && phase !== 'disposed';
  const call = <R>(where: keyof Hooks, fallback: R, fn: () => R): R => {
    if (!live()) return fallback;
    try { return fn(); } catch (e) { fail(where, e); return fallback; }
  };
  const wrapped: Hooks & Lifecycle = {
    get phase() { return phase; },
    get failure() { return failure; },
    update: (dt, t, active) => call('update', undefined, () => target.update?.(dt, t, active)),
    buildControls: (host) => {
      call('buildControls', undefined, () => target.buildControls?.(host));
      // Auch wenn der Aufbau selbst scheitert: Das Panel sagt, was los ist, statt halb leer zu bleiben
      if (phase === 'failed' && failure) renderFailure(host, failure);
    },
    onEnter: () => { if (phase === 'ready' || phase === 'inactive') { phase = 'active'; call('onEnter', undefined, () => target.onEnter?.()); } },
    onLeave: () => { if (phase === 'active') { phase = 'inactive'; call('onLeave', undefined, () => target.onLeave?.()); } },
    pointer: (ray, type) => (phase === 'active' ? call('pointer', false, () => target.pointer?.(ray, type) ?? false) : false),
    key: (e, down) => (phase === 'active' ? call('key', false, () => target.key?.(e, down) ?? false) : false),
    setTier: (s) => call('setTier', undefined, () => target.setTier?.(s)),
    showPoint: (key) => call('showPoint', undefined, () => target.showPoint?.(key)),
    dispose: () => {
      if (phase === 'disposed') return;
      // Erst verlassen, dann freigeben; ein Fehler beim Freigeben ändert nichts daran, dass das Exponat danach ruht
      if (phase === 'active') { try { target.onLeave?.(); } catch { /* wird ohnehin freigegeben */ } }
      try { target.dispose?.(); } catch { /* siehe oben */ }
      phase = 'disposed';
    }
  };
  // Datenfelder (root, focus, project …) bleiben die des Exponats; die Methoden kommen aus der Hülle
  return Object.create(target, Object.getOwnPropertyDescriptors(wrapped)) as T & Lifecycle;
}
