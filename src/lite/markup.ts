// Die leichte 2D-Ansicht als reines HTML. Wird beim Build in index.html geschrieben,
// funktioniert also auch ohne JavaScript und ohne WebGL. Keine DOM-Abhängigkeiten.
import type { Project } from '../data/projects';
import { STATUS_LABEL } from '../data/projects';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function project(p: Project): string {
  const repo = p.repo
    ? `<a class="lite-link" href="https://github.com/${esc(p.repo)}" rel="noopener">github.com/${esc(p.repo)}</a>`
    : '';
  return `
    <article class="lite-project" id="${esc(p.id)}" tabindex="-1" aria-labelledby="t-${esc(p.id)}">
      <header class="lite-project-head">
        <span class="lite-index">${esc(p.index)}</span>
        <p class="lite-kicker">${esc(p.category)}</p>
        <h2 class="lite-title" id="t-${esc(p.id)}">${esc(p.name)}</h2>
        <p class="lite-meta"><span class="status status-${p.status}"><span class="status-mark"></span><span>${esc(STATUS_LABEL[p.status])}</span></span><span class="lite-room">Raum: ${esc(p.room)}</span></p>
      </header>
      <p class="lite-summary">${esc(p.summary)}</p>
      <ul class="chips">${p.stack.map((s) => `<li class="chip">${esc(s)}</li>`).join('')}</ul>
      <p class="lite-note"><strong>Demo in der Ausstellung:</strong> ${esc(p.demoNote)}</p>
      <p class="lite-actions">${repo}<button type="button" class="btn btn-ghost lite-open" data-js-only data-room="${esc(p.id)}">Im 3D-Raum ansehen</button></p>
    </article>`;
}

export function liteMarkup(projects: Project[]): string {
  return `
  <main id="lite" class="lite" aria-label="Projektübersicht">
    <header class="lite-hero">
      <p class="lite-eyebrow">Projektübersicht · ${projects.length} Projekte</p>
      <h1 class="lite-word">Nexus</h1>
      <p class="lite-lead">Softwareprojekte von Andrin. Diese Ansicht braucht keine 3D-Grafik und läuft auf jedem Gerät. Die gleichen Projekte gibt es auch als begehbare Ausstellung mit bedienbaren Demos.</p>
      <p class="lite-hero-actions" data-js-only>
        <button type="button" class="btn btn-primary lite-3d">3D-Ausstellung öffnen</button>
        <span class="lite-hint" id="lite-3d-note"></span>
      </p>
    </header>
    <div class="lite-body">
      <nav class="lite-nav" aria-label="Projekte">
        <ol>${projects.map((p) => `<li><a href="#${esc(p.id)}"><span class="lite-index">${esc(p.index)}</span>${esc(p.name)}</a></li>`).join('')}</ol>
      </nav>
      <div class="lite-list">${projects.map(project).join('')}
        <section class="lite-limits" aria-labelledby="lim-title">
          <h2 class="lite-title" id="lim-title">Was echt ist und was nicht</h2>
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
