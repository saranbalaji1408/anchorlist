import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import solid from 'vite-plugin-solid'

// Builds into `fixtures/react/dist/solid`, served by the React fixture's
// preview server at `/solid/`. Build it after the React 19 fixture, which
// empties `dist`. Scenarios run against a development build, so Solid's dev
// warnings reach the console, where scenarios fail on them.
export default defineConfig(({ mode }) => ({
  base: '/solid/',
  plugins: [solid({ dev: mode === 'development' })],
  build: {
    outDir: fileURLToPath(new URL('../../fixtures/react/dist/solid', import.meta.url)),
    emptyOutDir: true,
    ...(mode === 'development' ? { minify: false } : {}),
  },
}))
