import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { PROJECTS } from './src/data/projects';
import { validateCatalog } from './src/data/validate';
import { liteMarkup } from './src/lite/markup';

const root = __dirname;

/** Prüft den Projektkatalog und schreibt die 2D-Projektübersicht als statisches HTML in index.html */
function prerenderLite(): Plugin {
  return {
    name: 'nexus-prerender-lite',
    buildStart() {
      const errors = validateCatalog(PROJECTS, (rel) => existsSync(resolve(root, 'public', rel)));
      if (errors.length) this.error(`Projektkatalog ungültig:\n- ${errors.join('\n- ')}`);
    },
    transformIndexHtml(html) {
      return html.replace('<!--LITE-->', liteMarkup(PROJECTS));
    }
  };
}

/**
 * Sicherheitsheader aus vercel.json lesen, damit `vite preview` dieselbe Richtlinie anwendet wie die Produktion.
 * Ausserdem prüfen, dass der Hash des Inline-Startskripts in der CSP noch stimmt.
 */
function securityHeaders(): Plugin & { headers: Record<string, string> } {
  const vercel = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf-8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
  const all = vercel.headers.find((h) => h.source === '/(.*)');
  const headers: Record<string, string> = {};
  for (const h of all?.headers ?? []) headers[h.key] = h.value;
  return {
    name: 'nexus-security-headers',
    // Nur beim Build prüfen: Der Dev-Server fügt eigene Skripte ein und liest vercel.json nicht neu ein
    apply: 'build',
    headers,
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
        const csp = headers['Content-Security-Policy'] ?? '';
        for (const code of inline) {
          const hash = `'sha256-${createHash('sha256').update(code).digest('base64')}'`;
          if (!csp.includes(hash)) throw new Error(`CSP in vercel.json erlaubt das Inline-Startskript nicht. Erwarteter Eintrag: ${hash}`);
        }
        return html;
      }
    }
  };
}

const security = securityHeaders();

// Für die Browser-Tests läuft die Vorschau ohne HTTPS. Die Direktive `upgrade-insecure-requests` liesse WebKit dann
// alle Skripte und Stile über HTTPS anfordern, was lokal scheitert (Chromium und Firefox nehmen localhost davon aus).
// Nur mit NEXUS_PREVIEW_HTTP=1 entfällt genau diese eine Direktive; tests/e2e/lite.spec.ts prüft, dass sie in der
// Produktionskonfiguration steht und dass sich die ausgelieferte Richtlinie sonst nicht unterscheidet.
const previewHeaders = process.env.NEXUS_PREVIEW_HTTP === '1'
  ? { ...security.headers, 'Content-Security-Policy': (security.headers['Content-Security-Policy'] ?? '').replace(/;\s*upgrade-insecure-requests/, '') }
  : security.headers;

export default defineConfig({
  plugins: [prerenderLite(), security],
  server: { port: 5181, strictPort: true },
  preview: { port: 5182, strictPort: true, headers: previewHeaders },
  build: {
    target: 'es2022',
    // Der 3D-Chunk enthält Three.js und ist absichtlich gross; sein hartes Budget (gzip) prüft tests/bundle-budget.mjs.
    // Dieser Wert schaltet nur Vites allgemeine Warnung für genau diese eine bekannte Datei stumm.
    chunkSizeWarningLimit: 900
  }
});
