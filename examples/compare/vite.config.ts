import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Production build, served under the docs site at `/anchorlist/demo/`
// (`build:docs` writes it into the VitePress output). `build:e2e` writes the
// same build into the scenario fixture's preview server, at the same path.
export default defineConfig({
  plugins: [react()],
  base: '/anchorlist/demo/',
})
