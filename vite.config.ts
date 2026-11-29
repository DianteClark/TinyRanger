import { defineConfig, type Plugin } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';

/** Stamp the service worker with a build id so each deploy gets a fresh cache. */
function swVersion(): Plugin {
  return {
    name: 'sw-version',
    apply: 'build',
    closeBundle() {
      const p = 'dist/sw.js';
      writeFileSync(p, readFileSync(p, 'utf8').replace('__BUILD__', Date.now().toString(36)));
    },
  };
}

export default defineConfig({
  base: './',
  build: { target: 'es2020', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000, sourcemap: true },
  plugins: [swVersion()],
});
