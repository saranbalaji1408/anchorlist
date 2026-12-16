import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// Builds into `fixtures/react/dist/vanilla`, served by the React fixture's
// preview server at `/vanilla/` (build it after the React 19 fixture, which
// empties `dist`). Unminified, so the served code reads like the guide.
export default defineConfig({
  base: '/vanilla/',
  build: {
    outDir: fileURLToPath(new URL('../../fixtures/react/dist/vanilla', import.meta.url)),
    emptyOutDir: true,
    minify: false,
  },
})
