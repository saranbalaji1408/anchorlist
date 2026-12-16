import { AnchorList, type AnchorListHandle, type Snapshot } from 'anchorlist'
import { useEffect, useRef, type ReactNode } from 'react'
import type { PaneProps } from './types'

/**
 * anchorlist, configured as its README shows: `align="end"` for a chat or a
 * log tail, `align="start"` (default) for a feed. Position restore uses
 * `getSnapshot()` and `initialSnapshot`. Defaults everywhere else (`follow`
 * follows appends while pinned to the bottom).
 */
export function AnchorlistPane<T>({ items, getKey, renderItem, align, estimate, restore, height, onApi }: PaneProps<T>): ReactNode {
  const list = useRef<AnchorListHandle>(null)
  useEffect(() => {
    const h = list.current!
    onApi({
      element: h.element,
      scrollToKey: (key) => void h.scrollToKey(key, { align: 'start' }),
      scrollToEnd: () => h.scrollToEdge('end'),
      snapshot: () => h.getSnapshot(),
    })
    return () => onApi(null)
  }, [onApi])
  return (
    <AnchorList
      ref={list}
      items={items}
      getKey={getKey}
      renderItem={renderItem}
      align={align}
      estimateSize={() => estimate}
      {...(restore ? { initialSnapshot: restore as Snapshot } : {})}
      style={{ height }}
    />
  )
}
