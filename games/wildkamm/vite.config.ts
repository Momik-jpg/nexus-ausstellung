import { defineConfig } from 'vite';

// Relativer Basispfad: Der Build läuft auch, wenn er unter einem Unterpfad ausgeliefert wird
export default defineConfig({
  base: './',
  server: { port: 5191, strictPort: true },
  preview: { port: 5192, strictPort: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: { main: 'index.html', modelle: 'modelle.html' } }
  }
});
