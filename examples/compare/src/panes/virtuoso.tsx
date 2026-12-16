import { useEffect, useRef, type ReactNode } from 'react'
import { Virtuoso, type StateSnapshot, type VirtuosoHandle } from 'react-virtuoso'
import type { PaneProps } from './types'

/** Large enough that `firstItemIndex` never goes negative. */
const FIRST = 1_000_000

/**
 * react-virtuoso 4.18.16, configured as its prepend and chat examples, the
 * same as the benchmark (`../lists/lists.tsx`):
 * - `firstItemIndex` decreases by the number of prepended items (both aligns).
 * - Bottom-pinned lists: `initialTopMostItemIndex` at the last item,
 *   `followOutput="auto"` (follows appends while at the bottom) and
 *   `alignToBottom`.
 * - `computeItemKey`, `defaultItemHeight` from the shared estimate.
 * - Position restore: `getState()` passed back as `restoreStateFrom`.
 *
 * Not used: `VirtuosoMessageList` (a separate commercial package),
 * `followOutput="smooth"` (animation time would count against it), and
 * `increaseViewportBy` (left at its default, like the other libraries'
 * overscan).
 */
export function VirtuosoPane<T>({ items, getKey, renderItem, align, prepended, estimate, restore, height, onApi }: PaneProps<T>): ReactNode {
  const ref = useRef<VirtuosoHandle>(null)
  const scroller = useRef<HTMLElement | null>(null)
  const itemsRef = useRef(items)
  itemsRef.current = items
  useEffect(() => {
    const h = ref.current!
    onApi({
      element: scroller.current!,
      scrollToKey: (key) => {
        const i = itemsRef.current.findIndex((item) => getKey(item) === key)
        if (i >= 0) h.scrollToIndex({ index: i, align: 'start' })
      },
      scrollToEnd: () => h.scrollToIndex({ index: 'LAST', align: 'end' }),
      snapshot: () => {
        let state: StateSnapshot | undefined
        h.getState((s) => (state = s))
        return state
      },
    })
    return () => onApi(null)
  }, [onApi, getKey])
  const end = align === 'end'
  return (
    <Virtuoso
      ref={ref}
      style={{ height }}
      data={items}
      firstItemIndex={FIRST - prepended}
      defaultItemHeight={estimate}
      {...(end ? { initialTopMostItemIndex: items.length - 1, followOutput: 'auto' as const, alignToBottom: true } : {})}
      {...(restore ? { restoreStateFrom: restore as StateSnapshot } : {})}
      computeItemKey={(_, item) => getKey(item)}
      itemContent={(_, item) => renderItem(item)}
      scrollerRef={(el) => {
        if (el instanceof HTMLElement) scroller.current = el
      }}
    />
  )
}
