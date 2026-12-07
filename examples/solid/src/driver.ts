import type { Virtualizer } from '@anchorlist/core'
import { animateToKey } from '@anchorlist/core/animate'
import { takeSnapshot } from '@anchorlist/core/snapshot'
import { version } from 'solid-js/package.json'
import { reconcile } from 'solid-js/store'
import { render } from 'solid-js/web'
import { createDom } from '../../../scenarios/src/dom'
import type { Driver, Item, MountConfig } from '../../../scenarios/src/driver'
import { App } from './App'
import { DEFAULTS, fixture, setHeights, setState, state } from './store'

/** Not part of this example: the core-only binding covers vertical element-scrolled lists. */
const unsupported = (what: string): never => {
  throw new Error(`${what} is not supported by the Solid example`)
}

/**
 * Items arrive as fresh copies through each `page.evaluate`. Interning them by
 * id (when unchanged) keeps object identity like an immutable app store does,
 * so `<For>` keeps their rows. Only the current items are kept.
 */
let interned = new Map<string, Item>()
const intern = (items: Item[]): Item[] => {
  const next = new Map<string, Item>()
  const out = items.map((m) => {
    const prev = interned.get(m.id)
    const item = prev && prev.height === m.height && prev.text === m.text && prev.mine === m.mine && prev.header === m.header ? prev : m
    next.set(m.id, item)
    return item
  })
  interned = next
  for (const id in fixture.renders) if (!next.has(id)) delete fixture.renders[id]
  return out
}

export function installDriver(container: HTMLElement): void {
  let dispose: (() => void) | null = null
  const dom = createDom('scroller')
  const list = (): Virtualizer => fixture.list ?? unsupported('A call before mount')

  const stop = (): void => {
    dispose?.()
    dispose = null
    fixture.list = fixture.element = undefined
  }

  let lastUpdateMs = 0

  const driver: Driver = {
    ...dom,
    async mount(config: MountConfig) {
      stop()
      if (config.layout && config.layout !== 'vertical') unsupported(`layout ${config.layout}`)
      if (config.lanes) unsupported('lanes')
      if (config.initialRect) unsupported('server rendering')
      // Solid has no strict mode: `config.strict` is ignored.
      setHeights(reconcile({}))
      interned.clear()
      driver.resetCounters()
      fixture.config = config
      setState({ ...DEFAULTS, ...config, items: intern(config.items) })
      if (state().sticky || state().stickyItems) unsupported('sticky overlays')
      dispose = render(App, container)
      await dom.frames(2)
    },
    async unmount() {
      stop()
      await dom.frames(1)
    },
    async update(patch) {
      // Both modes render and commit before this returns (Solid updates synchronously).
      if (patch.items) patch = { ...patch, items: intern(patch.items) }
      const t = performance.now()
      setState({ ...state(), ...patch })
      lastUpdateMs = performance.now() - t
    },
    setItemHeight(id, height) {
      setHeights(id, height)
    },
    scrollToKey: (key, o) => list().scrollToKey(key, o),
    scrollToIndex: (i, o) => list().scrollToIndex(i, o),
    scrollToEdge: (edge) => list().scrollToEdge(edge),
    isAtEdge: (edge) => list().isAtEdge(edge),
    getSnapshot: () => list().getSnapshot(),
    getVisibleRange: () => list().getVisibleRange(),
    getItemRect: (key) => list().getItemRect(key),
    events: () => ({ ...fixture.events, atEdge: [...fixture.events.atEdge] }),
    renders: () => ({ ...fixture.renders }),
    rendersWithoutScroller: () => [...fixture.withoutScroller],
    frameworkVersion: () => version,
    lastUpdateMs: () => lastUpdateMs,
    animateToKey: (key, o) => animateToKey(list(), fixture.element!, key, o),
    takeSnapshot() {
      const { items } = state()
      return takeSnapshot(list(), (i) => items[i]!.id, items.length)
    },
    serverRender: () => unsupported('Server rendering'),
    hydrate: () => unsupported('Hydration'),
    resetCounters() {
      fixture.renders = {}
      fixture.withoutScroller = []
      fixture.events = { startReached: 0, endReached: 0, atEdge: [] }
    },
  }
  window.__driver = driver
}
