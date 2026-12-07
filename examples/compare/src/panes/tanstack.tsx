import { useVirtualizer, type VirtualItem } from '@tanstack/react-virtual'
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import type { PaneProps } from './types'

interface Saved {
  offset: number
  cache: VirtualItem[]
}

/**
 * @tanstack/react-virtual 3.14.14, configured as its dynamic-size example
 * (`measureElement` on every row, `getItemKey`, `estimateSize`) plus its
 * anchoring options, the same as the benchmark (`../lists/lists.tsx`):
 * - `anchorTo: 'end'` keeps the row being read in place when items are added
 *   before it. It is set for the feed too, where it handles the prepend of new
 *   posts.
 * - `followOnAppend` (bottom-pinned lists only) follows appends at the bottom.
 * - A bottom-pinned list opens with `scrollToIndex(last, { align: 'end' })`.
 * - Position restore: `takeSnapshot()` with `scrollOffset`, passed back as
 *   `initialMeasurementsCache` and `initialOffset`.
 *
 * Not used: smooth `behavior` (instant jumps keep the measurement independent
 * of animation time), `lanes`, `initialRect` (no server rendering here).
 */
export function TanstackPane<T>({ items, getKey, renderItem, align, estimate, restore, height, onApi }: PaneProps<T>): ReactNode {
  const parent = useRef<HTMLDivElement>(null)
  const saved = restore as Saved | undefined
  const itemsRef = useRef(items)
  itemsRef.current = items
  const v = useVirtualizer({
    count: items.length,
    getScrollElement: () => parent.current,
    estimateSize: () => estimate,
    getItemKey: (i) => getKey(items[i]!),
    anchorTo: 'end',
    followOnAppend: align === 'end',
    ...(saved ? { initialOffset: saved.offset, initialMeasurementsCache: saved.cache } : {}),
  })
  useLayoutEffect(() => {
    if (align === 'end' && !saved) v.scrollToIndex(items.length - 1, { align: 'end' })
    // Mount only.
  }, [])
  useEffect(() => {
    onApi({
      element: parent.current!,
      scrollToKey: (key) => {
        const i = itemsRef.current.findIndex((item) => getKey(item) === key)
        if (i >= 0) v.scrollToIndex(i, { align: 'start' })
      },
      scrollToEnd: () => v.scrollToEnd(),
      snapshot: (): Saved => ({ offset: v.scrollOffset ?? 0, cache: v.takeSnapshot() }),
    })
    return () => onApi(null)
  }, [onApi, v, getKey])
  const rows = v.getVirtualItems()
  return (
    <div ref={parent} style={{ height, overflowY: 'auto', contain: 'strict' }}>
      <div style={{ height: v.getTotalSize(), width: '100%', position: 'relative' }}>
        <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${rows[0]?.start ?? 0}px)` }}>
          {rows.map((r) => (
            <div key={r.key} data-index={r.index} ref={v.measureElement}>
              {renderItem(items[r.index]!)}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
