import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Builds are served under the docs site at `/anchorlist/demo/` (`build:docs`
// writes into the VitePress output; `build:e2e` writes the same build into the
// scenario fixture's preview server, at the same path). The dev server (and
// StackBlitz) serves at `/`.
export default defineConfig(({ command }) => ({
  plugins: [react()],
  base: command === 'build' ? '/anchorlist/demo/' : '/',
}))
