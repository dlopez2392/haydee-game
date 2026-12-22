import { defineConfig } from 'vite';

// Kept unminified enough to debug on a phone; three.js is split out so game updates stay small.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900, assetsInlineLimit: 0 },
});
