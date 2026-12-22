import { defineConfig } from 'vite';

/** `--mode share` builds a copy for hosts that serve only plain pages: fonts inlined, no manifest or service worker. */
export default defineConfig(({ mode }) => ({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: mode === 'share' ? 60_000 : 0, chunkSizeWarningLimit: 900, outDir: mode === 'share' ? 'dist-share' : 'dist' },
  plugins: mode === 'share' ? [{ name: 'share', transformIndexHtml: (h: string) => h.replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\s*/g, '').replace(/ crossorigin/g, '') }] : [],
}));
