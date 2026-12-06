// Technologiegraph: welche Projekte dieselbe Technologie nennen. Abgeleitet ausschliesslich aus dem Projektkatalog,
// durch exakten Vergleich der dort eingetragenen Namen. Nichts wird geschätzt oder sinngemäss zusammengelegt:
// «Minecraft Forge» und «Minecraft» sind zwei Einträge und ergeben keine Verbindung.
// Zwei Arten bleiben getrennt und dürfen nie gemischt werden:
//   project: Technik des Originalprojekts (Feld `stack`)
//   demo:    Technik der NEXUS-Demo im Raum (Feld `demoTech`), sagt nichts über das Originalprojekt
import type { Project } from './projects.ts';

export type Origin = 'project' | 'demo';
export interface TechLink {
  tech: string;
  origin: Origin;
  /** Kennungen der Projekte, in Katalogreihenfolge; immer mindestens zwei */
  projects: string[];
}
export interface TechEdge { a: string; b: string; origin: Origin; techs: string[] }

/** Technologien, die mindestens zwei Projekte in derselben Art nennen */
export function techLinks(projects: readonly Pick<Project, 'id' | 'stack' | 'demoTech'>[]): TechLink[] {
  const out: TechLink[] = [];
  for (const origin of ['project', 'demo'] as const) {
    const byTech = new Map<string, string[]>();
    for (const p of projects) {
      for (const tech of new Set(origin === 'project' ? p.stack : p.demoTech)) {
        const list = byTech.get(tech) ?? [];
        list.push(p.id);
        byTech.set(tech, list);
      }
    }
    for (const [tech, ids] of byTech) if (ids.length >= 2) out.push({ tech, origin, projects: ids });
  }
  return out;
}

/** Paarweise Verbindungen zwischen Projekten; je Paar und Art eine Kante mit allen gemeinsamen Technologien */
export function techEdges(links: readonly TechLink[]): TechEdge[] {
  const edges = new Map<string, TechEdge>();
  for (const l of links) {
    for (let i = 0; i < l.projects.length; i++) for (let j = i + 1; j < l.projects.length; j++) {
      const a = l.projects[i], b = l.projects[j];
      const key = `${l.origin}:${a}:${b}`;
      const e = edges.get(key) ?? { a, b, origin: l.origin, techs: [] };
      e.techs.push(l.tech);
      edges.set(key, e);
    }
  }
  return [...edges.values()];
}
