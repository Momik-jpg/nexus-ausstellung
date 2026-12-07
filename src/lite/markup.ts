// Die Projektansicht als reines HTML. Wird beim Build in index.html geschrieben,
// funktioniert also auch ohne JavaScript und ohne WebGL. Keine DOM-Abhängigkeiten.
// Alle Texte laufen durch esc(); Adressen kommen nur aus dem validierten Katalog.
import type { Media, Project } from '../data/projects';
import { STATUS_LABEL } from '../data/projects';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const KIND_LABEL: Record<Media['kind'], string> = {
  ingame: 'Aufnahme aus dem Spiel',
  screenshot: 'Bildschirmfoto der Anwendung',
  render: 'Rendering in NEXUS',
  replica: 'Nachbau für NEXUS'
};

function figure(m: Media, eager = false): string {
  return `<figure class="lite-figure">
        <img src="/${esc(m.src)}" alt="${esc(m.alt)}" width="${m.width}" height="${m.height}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">
        <figcaption><span class="media-kind">${esc(KIND_LABEL[m.kind])}</span> ${esc(m.caption)}${m.license ? ` · Lizenz: ${esc(m.license)}` : ''}</figcaption>
      </figure>`;
}

/** Fallstudie: nur bestätigte Felder erscheinen; fehlt alles, entfällt der Block */
/** Knöpfe, die im 3D-Raum direkt eine bestimmte Stelle der Demo zeigen */
function points(p: Project): string {
  if (!p.points.length) return '';
  return `<div class="lite-points" data-js-only>
          <p class="lite-points-title">Im 3D-Raum direkt zeigen</p>
          <ul>${p.points.map((pt) => `<li><button type="button" class="link-btn lite-open" data-room="${esc(p.id)}" data-point="${esc(pt.key)}">${esc(pt.label)}</button></li>`).join('')}</ul>
        </div>`;
}

function caseStudy(p: Project): string {
  const c = p.caseStudy;
  const rows: [string, string | null][] = [
    ['Aufgabe', c.task], ['Eigener Beitrag', c.role], ['Team', c.team],
    ['Technische Entscheidung', c.decision], ['Ergebnis', c.result], ['Grenzen', c.limits]
  ];
  const filled = rows.filter((r): r is [string, string] => !!r[1]);
  const evidence = c.evidence.map((e) => `<li><a href="${esc(e.url)}" rel="noopener">${esc(e.label)}</a></li>`).join('');
  if (!filled.length && !evidence) return '';
  return `<div class="lite-case">
        ${filled.length ? `<dl class="spec">${filled.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
        ${evidence ? `<div class="lite-evidence"><span class="label">Belege</span><ul>${evidence}</ul></div>` : ''}
      </div>`;
}

function project(p: Project, total: number): string {
  const repo = p.repo
    ? `<a class="lite-link" href="https://github.com/${esc(p.repo)}" rel="noopener">github.com/${esc(p.repo)}</a>`
    : '<span class="lite-hint">Kein öffentliches Repository hinterlegt</span>';
  return `
    <article class="lite-project${p.featured ? ' is-featured' : ''}" id="${esc(p.id)}" tabindex="-1" aria-labelledby="t-${esc(p.id)}">
      <header class="lite-project-head">
        <p class="lite-code"><span>R${esc(p.index)} / ${String(total).padStart(2, '0')}</span><span class="status status-${p.status}"><span class="status-mark" aria-hidden="true"></span><span>${esc(STATUS_LABEL[p.status])}</span></span></p>
        <h3 class="lite-name" id="t-${esc(p.id)}">${esc(p.name)}</h3>
      </header>
      <section class="lite-step" aria-labelledby="a-${esc(p.id)}">
        <h4 class="lite-step-title" id="a-${esc(p.id)}">Ansehen</h4>
        ${p.media.map((m) => figure(m)).join('')}
        <p class="lite-summary">${esc(p.summary)}</p>
        <dl class="spec">
          <dt>Bereich</dt><dd>${esc(p.category)}</dd>
          <dt>Projekt-Stack</dt><dd><ul class="chips">${p.stack.map((s) => `<li class="chip">${esc(s)}</li>`).join('')}</ul></dd>
        </dl>
      </section>
      <section class="lite-step" aria-labelledby="u-${esc(p.id)}">
        <h4 class="lite-step-title" id="u-${esc(p.id)}">Untersuchen</h4>
        <p class="lite-explore">${esc(p.explore)}</p>
        ${points(p)}
        <p class="lite-note"><strong>Was die Demo zeigt:</strong> ${esc(p.demoNote)}</p>
        <dl class="spec">
          <dt>Demo in NEXUS</dt><dd>${esc(p.demoTech.join(' · '))}</dd>
          <dt>Raum</dt><dd>${esc(p.room)}</dd>
        </dl>
        <p class="lite-hint" role="status" tabindex="-1" data-room-3d-note hidden></p>
        <p class="lite-actions"><button type="button" class="btn lite-open" data-js-only data-room="${esc(p.id)}" aria-label="Im 3D-Raum ansehen: ${esc(p.name)}">Im 3D-Raum ansehen</button></p>
      </section>
      <section class="lite-step" aria-labelledby="b-${esc(p.id)}">
        <h4 class="lite-step-title" id="b-${esc(p.id)}">Belegen</h4>
        ${caseStudy(p) || '<p class="lite-hint">Eigener Beitrag, Entscheidung und Ergebnis sind für dieses Projekt noch nicht hinterlegt.</p>'}
        <p class="lite-actions">${repo}</p>
      </section>
    </article>`;
}

export function liteMarkup(projects: Project[]): string {
  const featured = projects.filter((p) => p.featured);
  const rest = projects.filter((p) => !p.featured);
  return `
  <a class="skip-link" href="#projekte">Zum Inhalt springen</a>
  <main id="lite" class="lite">
    <div class="lite-bar"><span class="wordmark">NEXUS</span><span class="label">Portfolio</span></div>
    <header class="lite-hero">
      <div class="lite-hero-text">
        <h1 class="lite-title" tabindex="-1">Softwareprojekte von Andrin</h1>
        <p class="lite-lead">${projects.length} Projekte aus Game Development, Systems, Web und KI. Diese Ansicht benötigt keine 3D-Beschleunigung und eignet sich auch für schwächere Geräte. Dieselben Projekte gibt es als begehbare 3D-Ausstellung mit bedienbaren Demos.</p>
        <p class="lite-hero-actions">
          <a class="btn" href="#projekte">Projekte ansehen</a>
          <button type="button" class="btn btn-primary lite-3d" data-js-only>3D-Ausstellung betreten</button>
        </p>
        <p class="lite-hint" id="lite-3d-note" role="status" tabindex="-1"></p>
        <noscript><p class="lite-hint">Die 3D-Ausstellung braucht JavaScript und WebGL 2. Alle Projektinformationen stehen auf dieser Seite.</p></noscript>
      </div>
      <figure class="lite-hero-media">
        <img src="/images/entrance.webp" srcset="/images/entrance_sm.webp 800w, /images/entrance.webp 1600w" sizes="(max-width: 900px) 100vw, 55vw" width="1600" height="900" fetchpriority="high" decoding="async" alt="Blick vom Eingang durch die Halle der NEXUS-Ausstellung: heller Putz, Holzboden, Eichenrahmen um die Raumöffnungen, Deckenbalken mit Pendelleuchten und Pflanzkübel">
        <figcaption><span class="media-kind">Rendering in NEXUS</span> Blick vom Eingang durch die Halle, Stufe Hoch.</figcaption>
      </figure>
    </header>
    <p class="lite-unknown" id="lite-unknown" role="status" hidden></p>
    <div class="lite-body" id="projekte" tabindex="-1">
      <nav class="lite-nav" aria-label="Projekte">
        <span class="label">Index · ${projects.length} Projekte</span>
        <ol>${projects.map((p) => `<li><a href="#${esc(p.id)}"><span class="lite-index">R${esc(p.index)}</span><span>${esc(p.name)}</span></a></li>`).join('')}</ol>
      </nav>
      <div class="lite-list">
        ${featured.length ? `<section class="lite-section" aria-labelledby="sel-title"><h2 class="lite-section-title" id="sel-title">Ausgewählte Arbeiten</h2>${featured.map((p) => project(p, projects.length)).join('')}</section>` : ''}
        <section class="lite-section" aria-labelledby="all-title"><h2 class="lite-section-title" id="all-title">Weitere Projekte</h2>${rest.map((p) => project(p, projects.length)).join('')}</section>
        <section class="lite-limits" aria-labelledby="lim-title">
          <h2 id="lim-title">Was echt ist und was nicht</h2>
          <ul>
            <li>Die Demos in der 3D-Ausstellung rechnen echt, aber nur lokal im Browser. Agenten, Server-Hardware und Arbeitsdauern sind simuliert.</li>
            <li>Bilder sind beschriftet: «Rendering in NEXUS» ist eine Darstellung in dieser Website, keine Aufnahme aus dem Originalprojekt.</li>
            <li>Wo ein öffentliches Originalprojekt verfügbar ist, führt der Code-Link in der Projektkarte dorthin. NEXUS-Demos sind separat gekennzeichnet.</li>
            <li>Gerendert wird mit Three.js auf WebGL 2. WebGPU, Rust und WebAssembly sind noch nicht eingebaut.</li>
          </ul>
        </section>
      </div>
    </div>
  </main>`;
}
