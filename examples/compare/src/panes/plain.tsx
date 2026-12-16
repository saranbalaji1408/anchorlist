import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import type { PaneProps } from './types'

/**
 * The baseline: every item in the DOM, no virtualization. Keeping the reading
 * position on prepend and resize is left to the browser's CSS scroll anchoring
 * (`overflow-anchor: auto`, the default where supported). A bottom-pinned list
 * opens scrolled to the end and, the usual hand-written way, scrolls to the end
 * after an update that found it at the bottom. Restore saves and sets `scrollTop`.
 *
 * Not used: `React.memo` on rows (the virtualized panes do not get it either).
 */
export function PlainPane<T>({ items, getKey, renderItem, align, restore, height, onApi }: PaneProps<T>): ReactNode {
  const el = useRef<HTMLDivElement>(null)
  const atBottom = useRef(true)
  useLayoutEffect(() => {
    const e = el.current!
    if (align === 'end' && atBottom.current) e.scrollTop = e.scrollHeight
  }, [items, align])
  useLayoutEffect(() => {
    const e = el.current!
    if (typeof restore === 'number') e.scrollTop = restore
    else if (align === 'end') e.scrollTop = e.scrollHeight
    // Mount only.
  }, [])
  useEffect(() => {
    const e = el.current!
    onApi({
      element: e,
      scrollToKey: (key) => {
        // Like scrollIntoView({ block: 'start' }), without scrolling the page as well.
        const row = e.querySelector(`[data-id="${CSS.escape(key)}"]`)
        if (row) e.scrollTop += row.getBoundingClientRect().top - e.getBoundingClientRect().top
      },
      scrollToEnd: () => void (e.scrollTop = e.scrollHeight),
      snapshot: () => e.scrollTop,
    })
    return () => onApi(null)
  }, [onApi])
  return (
    <div
      ref={el}
      style={{ height, overflowY: 'auto' }}
      onScroll={(ev) => {
        const e = ev.currentTarget
        atBottom.current = e.scrollHeight - e.scrollTop - e.clientHeight <= 2
      }}
    >
      {items.map((item) => (
        <div key={getKey(item)}>{renderItem(item)}</div>
      ))}
    </div>
  )
}
