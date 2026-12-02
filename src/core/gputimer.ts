// Misst, wie lange die Grafikkarte für einen Abschnitt eines Bildes braucht (EXT_disjoint_timer_query_webgl2).
// Anders als Bildabstände ist diese Zeit nicht durch die Bildwiederholrate des Monitors begrenzt.
// Die Erweiterung fehlt in manchen Browsern (Firefox, Safari); dann ist `available` false und nichts wird gemessen.
// Ergebnisse kommen einige Bilder verspätet an und werden verworfen, wenn der Treiber eine Störung meldet
// (GPU_DISJOINT, etwa bei Taktwechsel oder Wechsel der Grafikkarte).

interface TimerExt { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

export class GpuTimer {
  readonly available: boolean;
  /** Gemessene Zeiten je Abschnitt in Millisekunden */
  readonly samples = new Map<string, number[]>();
  /** Wie oft der Treiber eine Störung gemeldet hat (diese Messwerte fehlen dann) */
  disjoint = 0;
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: TimerExt | null;
  private open: { label: string; query: WebGLQuery } | null = null;
  private pending: { label: string; query: WebGLQuery }[] = [];

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null;
    this.available = !!this.ext;
  }

  /** Beginnt einen Abschnitt. Abschnitte dürfen sich nicht überlappen; ein zweiter Beginn wird ignoriert. */
  begin(label: string) {
    if (!this.ext || this.open) return;
    const query = this.gl.createQuery();
    if (!query) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, query);
    this.open = { label, query };
  }

  end() {
    if (!this.ext || !this.open) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push(this.open);
    this.open = null;
  }

  /** Fertige Ergebnisse abholen; einmal pro Bild aufrufen */
  poll() {
    if (!this.ext || !this.pending.length) return;
    const gl = this.gl;
    const disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT) as boolean;
    if (disjoint) this.disjoint++;
    const rest: typeof this.pending = [];
    for (const p of this.pending) {
      if (!gl.getQueryParameter(p.query, gl.QUERY_RESULT_AVAILABLE)) { rest.push(p); continue; }
      if (!disjoint) {
        const ns = gl.getQueryParameter(p.query, gl.QUERY_RESULT) as number;
        let list = this.samples.get(p.label);
        if (!list) { list = []; this.samples.set(p.label, list); }
        list.push(ns / 1e6);
      }
      gl.deleteQuery(p.query);
    }
    this.pending = rest;
  }

  /** Messwerte leeren; offene Abfragen laufen aus und werden verworfen */
  reset() {
    this.samples.clear();
    for (const p of this.pending) this.gl.deleteQuery(p.query);
    this.pending = [];
    this.disjoint = 0;
  }
}
