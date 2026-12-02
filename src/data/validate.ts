// Prüft den Projektkatalog. Läuft beim Build (vite.config.ts) und bricht ihn bei Fehlern ab.
// Keine DOM-Abhängigkeiten, damit es auch in Node läuft.
import type { MediaKind, Project, Status } from './projects';

const STATUS: Status[] = ['dev', 'experiment', 'concept', 'open'];
const KINDS: MediaKind[] = ['ingame', 'screenshot', 'render', 'replica'];

/** Nur sichere, relative Pfade ohne Schema und ohne Ausbruch aus dem Webroot */
export function isSafeRelativePath(src: string): boolean {
  return /^[a-z0-9][a-z0-9/_.-]*\.(webp|png|jpg|jpeg|avif|mp4|webm)$/i.test(src) && !src.includes('..') && !src.includes('//');
}

/** Nur HTTPS-Adressen mit Host; keine javascript:, data: oder ähnliche Schemata */
export function isSafeHttpsUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname.length > 0 && !u.username && !u.password;
  } catch {
    return false;
  }
}

export function validateCatalog(projects: Project[], fileExists?: (relPath: string) => boolean): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  projects.forEach((p, i) => {
    const at = `Projekt ${i + 1} (${p.id || '?'})`;
    if (!/^[a-z0-9-]{2,32}$/.test(p.id)) errors.push(`${at}: ungültige Kennung`);
    if (ids.has(p.id)) errors.push(`${at}: Kennung doppelt`);
    ids.add(p.id);
    if (!/^\d{2}$/.test(p.index)) errors.push(`${at}: Index muss zweistellig sein`);
    if (!STATUS.includes(p.status)) errors.push(`${at}: unbekannter Status`);
    for (const k of ['name', 'room', 'category', 'summary', 'demoNote', 'explore'] as const) {
      if (typeof p[k] !== 'string' || !p[k].trim()) errors.push(`${at}: Feld ${k} fehlt`);
    }
    if (p.repo !== null && !/^[\w.-]+\/[\w.-]+$/.test(p.repo)) errors.push(`${at}: Repository muss owner/name sein`);
    p.media.forEach((m, j) => {
      const mat = `${at}, Medium ${j + 1}`;
      if (!KINDS.includes(m.kind)) errors.push(`${mat}: unbekannte Art`);
      if (!isSafeRelativePath(m.src)) errors.push(`${mat}: unsicherer oder ungültiger Pfad`);
      else if (fileExists && !fileExists(m.src)) errors.push(`${mat}: Datei ${m.src} fehlt`);
      if (!(m.width > 0 && m.height > 0)) errors.push(`${mat}: Abmessungen fehlen`);
      if (!m.alt.trim()) errors.push(`${mat}: Alternativtext fehlt`);
      if (!m.caption.trim()) errors.push(`${mat}: Bildunterschrift fehlt`);
      if (!m.origin.trim()) errors.push(`${mat}: Herkunft fehlt`);
    });
    p.caseStudy.evidence.forEach((e, j) => {
      if (!e.label.trim()) errors.push(`${at}, Beleg ${j + 1}: Bezeichnung fehlt`);
      if (!isSafeHttpsUrl(e.url)) errors.push(`${at}, Beleg ${j + 1}: nur HTTPS-Adressen erlaubt`);
    });
  });
  return errors;
}
