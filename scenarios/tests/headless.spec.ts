import { test as base, type Page } from '@playwright/test'
import { BROWSER_NOTICE, expect, remote, still, TOLERANCE } from '../src/harness'

/**
 * The plain-DOM example from the headless guide (`examples/vanilla`, served at
 * `/vanilla/`). It runs no framework, so it is checked once per browser, on the
 * projects without a fixture suffix.
 */
const test = base.extend<{ chat: Page }>({
  chat: async ({ page }, use) => {
    test.skip(base.info().project.name.includes('-'), 'Framework-neutral page: runs on the plain browser projects only')
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if ((m.type() === 'error' || m.type() === 'warning') && !BROWSER_NOTICE.test(m.text())) errors.push(m.text())
    })
    await page.goto('/vanilla/')
    await page.waitForFunction(() => typeof window.chat?.loadOlder === 'function')
    await use(page)
    expect(errors, 'console errors').toEqual([])
  },
})

const VIEWPORT = 600

declare global {
  interface Window {
    /** The chat from `examples/vanilla/src/chat.js`. */
    chat: {
      list: { virtualizer: { scrollToKey(key: string): boolean } }
      loadOlder(): void
      send(): void
      pages(): number
    }
  }
}

test.describe('headless guide example (plain DOM)', () => {
  test('opens pinned to the newest message with only the visible rows mounted', async ({ chat }) => {
    const d = remote(chat)
    await d.frames(2)
    expect(await d.distanceTo('end')).toBeLessThanOrEqual(1)
    expect(await d.isMounted('m49')).toBe(true)
    expect(await d.isMounted('m0')).toBe(false)
    // The engine wrote the indices and the spacers.
    expect(await chat.locator('[data-key="m49"]').getAttribute('data-index')).toBe('49')
    expect(await chat.locator('[data-key="m49"]').getAttribute('aria-setsize')).toBe('-1')
  })

  test('keeps the row being read still while older messages are prepended', async ({ chat }) => {
    const d = remote(chat)
    await d.frames(2)
    await d.scrollBy(-1500)
    const anchor = await d.rowAt(VIEWPORT / 2)
    const before = (await d.rowRect(anchor)).top
    const pages = await chat.evaluate(() => window.chat.pages())
    await still(d, [`top:${anchor}`], async () => {
      await chat.evaluate(() => window.chat.loadOlder())
      await d.frames(4)
    })
    expect(Math.abs((await d.rowRect(anchor)).top - before)).toBeLessThanOrEqual(TOLERANCE)
    expect(await chat.evaluate(() => window.chat.pages())).toBe(pages + 1)
  })

  test('keeps the row being read still while rows above it resize', async ({ chat }) => {
    const d = remote(chat)
    await d.frames(2)
    await d.scrollBy(-1500)
    const anchor = await d.rowAt(VIEWPORT / 2)
    const above = (await d.mountedKeys()).filter((k) => k !== anchor).slice(0, 3)
    await still(d, [`top:${anchor}`], async () => {
      for (const key of above) {
        // Grows like an image loading inside the row.
        await chat.evaluate((k) => {
          const bubble = document.querySelector<HTMLElement>(`[data-key="${k}"] .bubble`)!
          bubble.style.paddingBottom = '150px'
        }, key)
        await d.frames(1)
      }
      await d.frames(4)
    })
  })

  test('loads older pages at the top without moving the content', async ({ chat }) => {
    const d = remote(chat)
    await d.frames(2)
    await d.scrollToTop(0, 3)
    // onStartReached fired and the new page was prepended above the old first row.
    expect(await chat.evaluate(() => window.chat.pages())).toBeGreaterThanOrEqual(1)
    expect(await d.distanceTo('start')).toBeGreaterThan(0)
    const anchor = await d.rowAt(VIEWPORT / 2)
    await still(d, [`top:${anchor}`], () => d.frames(6))
  })

  test('follows a sent message while pinned and reaches a key with scrollToKey', async ({ chat }) => {
    const d = remote(chat)
    await d.frames(2)
    await chat.evaluate(() => window.chat.send())
    await d.frames(2)
    expect(await d.isMounted('m50')).toBe(true)
    expect(await d.distanceTo('end')).toBeLessThanOrEqual(1)
    expect(await chat.evaluate(() => window.chat.list.virtualizer.scrollToKey('m10'))).toBe(true)
    await d.frames(3)
    expect(Math.abs((await d.rowRect('m10')).top)).toBeLessThanOrEqual(1)
  })
})
