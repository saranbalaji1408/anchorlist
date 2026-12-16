// @ts-check
import { createVirtualizer, elementScroller } from '@anchorlist/core'

/**
 * @template T
 * @typedef {object} ListProps
 * @property {readonly T[]} items Replace the array to change it; never mutate it.
 * @property {(item: T) => string | number} getKey Unique and stable per item.
 * @property {(item: T) => HTMLElement} renderRow Creates a row's content.
 * @property {'start' | 'end'} [align] `'end'` for chat. Read once.
 * @property {boolean} [hasMoreStart] More items can be loaded before the first.
 * @property {() => void} [onStartReached] Called near the start while `hasMoreStart`.
 */

/**
 * A virtual list in plain DOM on `@anchorlist/core`. `element` is the scroll
 * container; give it a fixed height.
 *
 * @template T
 * @param {HTMLElement} element
 * @param {ListProps<T>} initial
 */
export function createList(element, initial) {
  // Scroll container > content wrapper > list > rows.
  element.style.overflowY = 'auto'
  element.style.overflowAnchor = 'none' // required: the browser's own anchoring fights the engine
  const content = document.createElement('div')
  const list = document.createElement('div')
  list.setAttribute('role', 'list')
  list.style.display = 'flex'
  list.style.flexDirection = 'column'
  content.append(list)
  element.append(content)

  let props = initial
  /** @type {import('@anchorlist/core').VirtualizerOptions} */
  let options = toOptions(props)
  /** Mounted rows by key, with the item each one shows. */
  const rows = new Map(/** @type {[string | number, { el: HTMLElement, item: T }][]} */ ([]))
  let attached = false
  let busy = false // inside flush(): render() and update() only mark it dirty
  let dirty = false
  let queued = false
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer

  /** @param {ListProps<T>} p */
  function toOptions(p) {
    const items = p.items // a snapshot: getKey must describe the list as it was planned
    return {
      count: items.length,
      getKey: (/** @type {number} */ i) => p.getKey(/** @type {T} */ (items[i])),
      align: p.align ?? 'start',
      hasMoreStart: p.hasMoreStart ?? false,
      ...(p.onStartReached && { onStartReached: p.onStartReached }),
    }
  }

  const v = createVirtualizer(options, {
    render(sync) {
      if (busy) dirty = true // from inside commit(): flush() loops before returning
      else if (sync) flush() // from a scroll event or scrollToKey: render now
      else timer ??= setTimeout(flush) // from a ResizeObserver callback: render in a new task
    },
  })

  /** Renders the plan and commits it, until the engine stops asking. Never yields before paint. */
  function flush() {
    clearTimeout(timer)
    timer = undefined
    busy = true
    try {
      do {
        dirty = false
        const plan = v.plan(options)
        const items = props.items
        // 1. Unmount rows that left the range.
        const keep = new Set()
        for (let i = plan.start; i <= plan.end; i++) keep.add(options.getKey(i))
        rows.forEach((row, key) => {
          if (keep.has(key)) return
          row.el.remove()
          rows.delete(key)
          v.measureElement(null, key)
        })
        // 2. Mount new rows and put all of them in index order. Existing rows keep their node.
        /** @type {ChildNode | null} */
        let cursor = list.firstChild
        for (let i = plan.start; i <= plan.end; i++) {
          const item = /** @type {T} */ (items[i])
          const key = options.getKey(i)
          let row = rows.get(key)
          if (!row) {
            const el = document.createElement('div')
            el.setAttribute('role', 'listitem')
            el.dataset.key = String(key)
            el.style.display = 'flow-root' // keeps content margins inside the measured box
            row = { el, item: /** @type {T} */ (/** @type {unknown} */ (undefined)) }
            rows.set(key, row)
            v.measureElement(el, key)
          }
          if (row.item !== item) row.el.replaceChildren(props.renderRow((row.item = item)))
          if (row.el === cursor) cursor = cursor.nextSibling
          else list.insertBefore(row.el, cursor)
        }
        // 3. Attach once the elements exist, then commit: synchronously, before paint.
        if (!attached) {
          v.attach(elementScroller({ element, list, content }))
          attached = true
        }
        v.commit(plan)
      } while (dirty)
    } finally {
      busy = false
    }
  }

  flush()

  return {
    virtualizer: v,
    /** @param {Partial<ListProps<T>>} patch */
    update(patch) {
      props = { ...props, ...patch }
      options = toOptions(props)
      // Engine callbacks (onStartReached) run inside its loop and must not plan or
      // commit there: render in a microtask, which still runs before paint.
      if (busy) dirty = true
      else if (!queued) {
        queued = true
        queueMicrotask(() => {
          queued = false
          flush()
        })
      }
    },
    destroy() {
      clearTimeout(timer)
      v.destroy()
      content.remove()
    },
  }
}
