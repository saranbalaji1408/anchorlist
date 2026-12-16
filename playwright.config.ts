import { defineConfig, devices } from '@playwright/test'

// Overridable so parallel worktrees don't reuse each other's preview server via reuseExistingServer.
const PORT = Number(process.env.E2E_PORT ?? 4173)
const isCI = !!process.env.CI
const BASE = `http://localhost:${PORT}/`
/** The comparison demo's smoke spec, run only by the `-compare` projects. */
const COMPARE = /compare\.spec\.ts$/
const browsers = [
  { name: 'chromium', device: devices['Desktop Chrome'] },
  { name: 'webkit', device: devices['Desktop Safari'] },
  { name: 'firefox', device: devices['Desktop Firefox'] },
]

export default defineConfig({
  testDir: './scenarios/tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  // Retries must not hide flaky drift: a test that only passes on retry fails the run.
  failOnFlakyTests: isCI,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    trace: 'on-first-retry',
  },
  // Every browser runs the fixture on React 19 (`/`) and on React 18 (`/react18/`).
  // Scenarios navigate with relative URLs (`./`), so they stay under the base path.
  // The fixture projects run every spec except the demo's smoke spec (`compare.spec.ts`).
  projects: browsers.flatMap(({ name, device }) => [
    { name, testIgnore: COMPARE, use: { ...device, baseURL: BASE } },
    { name: `${name}-react18`, testIgnore: COMPARE, use: { ...device, baseURL: `${BASE}react18/` } },
    // The Vue fixture (`fixtures/vue`), built into the same preview server at `/vue/`.
    { name: `${name}-vue`, testIgnore: COMPARE, use: { ...device, baseURL: `${BASE}vue/` } },
    // The Svelte fixture (`fixtures/svelte`), built into the same preview server at `/svelte/`.
    { name: `${name}-svelte`, testIgnore: COMPARE, use: { ...device, baseURL: `${BASE}svelte/` } },
    // The Solid example (`examples/solid`, core only, no adapter package), at `/solid/`. It
    // implements the driver for vertical element-scrolled lists, so it runs these specs only.
    {
      name: `${name}-solid`,
      testMatch: /\/(prepend|resize|scrollTo)\.spec\.ts$/,
      use: { ...device, baseURL: `${BASE}solid/` },
    },
    // The comparison demo (`examples/compare`), built into the same preview server at its docs path.
    { name: `${name}-compare`, testMatch: COMPARE, use: { ...device, baseURL: `${BASE}anchorlist/demo/` } },
  ]),
  webServer: {
    // Builds the packages, then development builds of the fixture for React 19
    // and React 18 (StrictMode checks and React warnings on), served together.
    command:
      // `pnpm -C <dir> run <script>` fails on a missing script (`pnpm --filter` exits 0).
      'pnpm build && pnpm -C fixtures/react run build:dev && ' +
      'pnpm -C fixtures/react18 run build:dev && pnpm -C fixtures/vue run build:dev && pnpm -C fixtures/vue run build && ' +
      'pnpm -C fixtures/svelte run build:dev && ' +
      'pnpm -C examples/solid run build:dev && pnpm -C examples/vanilla run build && ' +
      'pnpm -C examples/compare run build:e2e && ' +
      `pnpm -C fixtures/react run preview --port ${PORT} --strictPort`,
    url: BASE,
    reuseExistingServer: !isCI,
    timeout: 180_000,
  },
})
