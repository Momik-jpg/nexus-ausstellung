// Die leichte 2D-Ansicht als reines HTML. Wird beim Build in index.html geschrieben,
// funktioniert also auch ohne JavaScript und ohne WebGL. Keine DOM-Abhängigkeiten.
import type { Project } from '../data/projects';
import { STATUS_LABEL } from '../data/projects';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function project(p: Project, total: number): string {
  const repo = p.repo
    ? `<a class="lite-link" href="https://github.com/${esc(p.repo)}" rel="noopener">github.com/${esc(p.repo)}</a>`
    : '<span class="lite-hint">Kein öffentliches Repository hinterlegt</span>';
  return `
    <article class="lite-project" id="${esc(p.id)}" tabindex="-1" aria-labelledby="t-${esc(p.id)}">
      <header class="lite-project-head">
        <p class="lite-code"><span>R${esc(p.index)} / ${String(total).padStart(2, '0')}</span><span class="status status-${p.status}"><span class="status-mark"></span><span>${esc(STATUS_LABEL[p.status])}</span></span></p>
        <h2 class="lite-name" id="t-${esc(p.id)}">${esc(p.name)}</h2>
      </header>
      ${p.image ? `<figure class="lite-figure"><img src="/${esc(p.image.src)}" alt="${esc(p.image.alt)}" width="${p.image.width}" height="${p.image.height}" loading="lazy" decoding="async"><figcaption>${esc(p.image.caption)}</figcaption></figure>` : ''}
      <p class="lite-summary">${esc(p.summary)}</p>
      <dl class="spec">
        <dt>Bereich</dt><dd>${esc(p.category)}</dd>
        <dt>Stack</dt><dd><ul class="chips">${p.stack.map((s) => `<li class="chip">${esc(s)}</li>`).join('')}</ul></dd>
        <dt>Raum</dt><dd>${esc(p.room)}</dd>
      </dl>
      <p class="lite-note"><strong>Demo in der Ausstellung:</strong> ${esc(p.demoNote)}</p>
      <p class="lite-actions">${repo}<button type="button" class="btn lite-open" data-js-only data-room="${esc(p.id)}">Im 3D-Raum ansehen</button></p>
    </article>`;
}

export function liteMarkup(projects: Project[]): string {
  return `
  <main id="lite" class="lite" aria-label="Projektübersicht">
    <div class="lite-bar"><span class="wordmark">NEXUS</span><span class="label">Portfolio · Liste</span></div>
    <header class="lite-hero">
      <h1 class="lite-title" tabindex="-1">Softwareprojekte von Andrin</h1>
      <p class="lite-lead">${projects.length} Projekte aus Game Development, Systems, Web und KI. Diese Ansicht benötigt keine 3D-Beschleunigung und eignet sich auch für schwächere Geräte. Die gleichen Projekte gibt es als begehbare Ausstellung mit bedienbaren Demos.</p>
      <p class="lite-hero-actions" data-js-only>
        <button type="button" class="btn btn-primary lite-3d">3D-Ausstellung öffnen</button>
        <span class="lite-hint" id="lite-3d-note"></span>
      </p>
    </header>
    <div class="lite-body">
      <nav class="lite-nav" aria-label="Projekte">
        <span class="label">Index · ${projects.length} Projekte</span>
        <ol>${projects.map((p) => `<li><a href="#${esc(p.id)}"><span class="lite-index">R${esc(p.index)}</span>${esc(p.name)}</a></li>`).join('')}</ol>
      </nav>
      <div class="lite-list">${projects.map((p) => project(p, projects.length)).join('')}
        <section class="lite-limits" aria-labelledby="lim-title">
          <h2 id="lim-title">Was echt ist und was nicht</h2>
          <ul>
            <li>Die Demos in der 3D-Ausstellung rechnen echt, aber nur lokal im Browser. Agenten, Server-Hardware und Arbeitsdauern sind simuliert.</li>
            <li>Ein öffentliches Repository ist nur für Useless Mobs Reworked hinterlegt.</li>
            <li>Gerendert wird mit Three.js auf WebGL 2. WebGPU, Rust und WebAssembly sind noch nicht eingebaut.</li>
          </ul>
        </section>
      </div>
    </div>
  </main>`;
}
