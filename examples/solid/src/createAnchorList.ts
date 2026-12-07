import { createVirtualizer, elementScroller } from '@anchorlist/core'
import type { ElementScrollerOptions, Key, Virtualizer, VirtualizerOptions } from '@anchorlist/core'
import { createEffect, createMemo, createSignal, onCleanup, untrack } from 'solid-js'

const CALLBACKS = ['onStartReached', 'onEndReached', 'onRangeChange', 'onAtEdgeChange'] as const

/** Virtualizer options without `count` and `getKey`, which come from the items. */
export type ListOptions = Omit<VirtualizerOptions, 'count' | 'getKey'>

/**
 * A minimal Solid binding for `@anchorlist/core`, written against the headless
 * contract (docs/guide/headless.md). Call it inside a component.
 *
 * Render `rows()` keyed by item identity (`<For>`) as the only children of
 * `list`, each with `data-key={getKey(item)}`. Rows are registered by
 * `data-key` before each commit, so they need no ref.
 *
 * @param items - The items (reactive). Replace the array to change it; never mutate it.
 * @param getKey - Unique, stable key of an item.
 * @param options - The other virtualizer options (reactive). `align` and
 *   `initialSnapshot` are read once.
 * @param elements - The scroll container, the list and the content wrapper once mounted.
 */
export function createAnchorList<T>(
  items: () => readonly T[],
  getKey: (item: T) => Key,
  options: () => ListOptions,
  elements: () => ElementScrollerOptions | undefined,
): { virtualizer: Virtualizer; rows: () => readonly T[] } {
  // `equals: false`: every request re-plans, even when nothing else changed.
  const [version, bump] = createSignal(undefined, { equals: false })
  /** Whether the commit effect is running. */
  let committing = false
  let timer: ReturnType<typeof setTimeout> | undefined

  // One immutable snapshot per change: the engine calls getKey for the list as it was when planned.
  const opts = createMemo((): VirtualizerOptions => {
    const all = items()
    const o: VirtualizerOptions = { ...options(), count: all.length, getKey: (i) => getKey(all[i]!) }
    // Engine callbacks run inside its loop, where nothing may plan or commit. A signal set
    // there from a scroll event would update Solid synchronously and re-enter commit(), so
    // the callbacks run in a microtask instead (still before paint).
    for (const name of CALLBACKS) {
      const f = o[name] as ((...args: never[]) => void) | undefined
      if (f) (o as unknown as Record<string, unknown>)[name] = (...args: never[]) => queueMicrotask(() => f(...args))
    }
    return o
  })
  const v = createVirtualizer(untrack(opts), {
    render(sync) {
      // Solid updates synchronously: outside a batch, `bump()` re-plans, patches
      // the DOM and runs the commit effect before it returns. Inside the commit
      // effect the update joins the running flush, still before paint.
      if (sync || committing) bump()
      // From a ResizeObserver callback: wait for a task, so rows are not
      // mounted and observed inside the observer's delivery loop.
      else timer ??= setTimeout(() => ((timer = undefined), bump()))
    },
  })

  const view = createMemo(() => {
    version()
    const o = opts()
    const plan = v.plan(o)
    return { plan, rows: untrack(items).slice(plan.start, plan.end + 1) }
  })

  let attached = false
  const registered = new Map<Key, Element>()
  // A user effect runs after Solid has patched the DOM for this update, and
  // synchronously within it, so before the browser paints.
  createEffect(() => {
    const { plan } = view()
    untrack(() => {
      committing = true
      try {
        if (!attached) {
          const e = elements()
          if (!e) return
          v.attach(elementScroller(e))
          attached = true
        }
        // Pair rows with plan keys by `data-key`, never by position.
        const keys = new Map<string, Key>()
        for (let i = plan.start; i <= plan.end; i++) {
          const key = plan.options.getKey(i)
          keys.set(String(key), key)
        }
        const seen = new Set<Key>()
        for (const el of elements()!.list.children) {
          const key = keys.get(el.getAttribute('data-key')!)
          if (key === undefined) continue
          seen.add(key)
          if (registered.get(key) !== el) {
            registered.set(key, el)
            v.measureElement(el, key)
          }
        }
        registered.forEach((_, key) => seen.has(key) || (registered.delete(key), v.measureElement(null, key)))
        v.commit(plan)
      } finally {
        committing = false
      }
    })
  })
  onCleanup(() => {
    clearTimeout(timer)
    v.destroy()
  })

  return { virtualizer: v, rows: () => view().rows }
}
