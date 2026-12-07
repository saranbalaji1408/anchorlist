import { appendFileSync, mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { BROWSER_NOTICE } from '../src/harness'

/**
 * Smoke test of the comparison demo (`examples/compare`), run by the
 * `-compare` projects only. For each scenario it presses Play and asserts that
 * anchorlist kept every step within 1 px (text rows have fractional heights;
 * see examples.spec.ts) and that all four panes mounted. The other libraries'
 * numbers are recorded in `test-results/compare.jsonl` and attached to the
 * report, not asserted.
 */
const LIBS = ['anchorlist', 'tanstack', 'virtuoso', 'plain'] as const
const SCENARIOS = ['chat', 'feed', 'log'] as const
const TEXT_TOLERANCE = 1

interface Result {
  px: number
  worstFrame: number
  renders: number
  nodes: number
}

declare global {
  interface Window {
    /** The demo's test hook (`CompareHook` in examples/compare/src/App.tsx). */
    __compare: { app: string; react: string; mounted(): string[]; results(): unknown }
  }
}

/**
 * The page must be the demo on React 19: a missing build would make the
 * preview server answer with another app (or 404), and the test must fail
 * then rather than pass against the wrong page.
 */
async function expectDemo(page: Page): Promise<void> {
  await page.waitForFunction(() => typeof window.__compare?.mounted === 'function')
  const app = await page.evaluate(() => ({ app: window.__compare.app, react: window.__compare.react }))
  expect(app.app, 'demo app').toBe('anchorlist-compare')
  expect(app.react, 'React version').toMatch(/^19\./)
}

for (const scenario of SCENARIOS) {
  test(`compare demo: ${scenario} Play keeps anchorlist within 1 px, all panes mounted`, async ({ page }) => {
    test.setTimeout(240_000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if ((m.type() === 'error' || m.type() === 'warning') && !BROWSER_NOTICE.test(m.text())) errors.push(m.text())
    })
    await page.setViewportSize({ width: 1600, height: 1000 })
    await page.goto(`./?scenario=${scenario}`)
    await expectDemo(page)
    await expect.poll(() => page.evaluate(() => window.__compare.mounted())).toEqual([...LIBS])
    for (const lib of LIBS) await expect(page.locator(`[data-lib="${lib}"] [data-id]`).first(), `${lib} rows`).toBeVisible()

    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(page.locator('.app')).toHaveAttribute('data-state', 'done', { timeout: 200_000 })
    const results = (await page.evaluate(() => window.__compare.results())) as Record<string, Partial<Record<(typeof LIBS)[number], Result>>>

    const project = test.info().project.name
    mkdirSync('test-results', { recursive: true })
    for (const [step, by] of Object.entries(results)) {
      appendFileSync('test-results/compare.jsonl', JSON.stringify({ project, scenario, step, ...by }) + '\n')
    }
    await test.info().attach(`${scenario}-results.json`, { body: JSON.stringify(results, null, 2), contentType: 'application/json' })

    expect(Object.keys(results).length, 'steps run').toBeGreaterThan(0)
    for (const [step, by] of Object.entries(results)) {
      for (const lib of LIBS) expect(by[lib], `${step}: ${lib} measured`).toBeDefined()
      expect(by.anchorlist!.px, `${step}: anchorlist px`).toBeLessThanOrEqual(TEXT_TOLERANCE)
    }
    expect(errors, 'console errors').toEqual([])
  })
}
