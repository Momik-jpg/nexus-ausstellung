import { defineConfig, type Plugin } from 'vite';
import { PROJECTS } from './src/data/projects';
import { liteMarkup } from './src/lite/markup';

/** Schreibt die 2D-Projektübersicht als statisches HTML in index.html */
function prerenderLite(): Plugin {
  return {
    name: 'nexus-prerender-lite',
    transformIndexHtml(html) {
      return html.replace('<!--LITE-->', liteMarkup(PROJECTS));
    }
  };
}

export default defineConfig({
  plugins: [prerenderLite()],
  server: { port: 5181, strictPort: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200
  }
});
