import type { ReactNode } from 'react'

/**
 * What every pane renders: the same items and the same row content, laid out
 * by one library. A pane is configured as its library's own docs show for the
 * given `align`; see each pane's file.
 */
export interface PaneProps<T> {
  items: readonly T[]
  getKey: (item: T) => string
  renderItem: (item: T) => ReactNode
  /** `'end'`: pinned to the bottom (chat, log tail). `'start'`: pinned to the top (feed). */
  align: 'start' | 'end'
  /** Number of items prepended since mount (react-virtuoso's `firstItemIndex` needs it). */
  prepended: number
  /** Size estimate in px for unmeasured rows, given to every library that takes one. */
  estimate: number
  /** A value from a previous {@link PaneApi.snapshot}, restored on mount. */
  restore?: unknown
  /** Height of the scroll container in px. */
  height: number
  /** Receives the pane's imperative API once mounted, and null on unmount. */
  onApi: (api: PaneApi | null) => void
}

/** The same imperative actions on every library, each through its own API. */
export interface PaneApi {
  /** The scroll container. */
  element: HTMLElement
  /** Brings the item to the top of the viewport (a "jump to message"). */
  scrollToKey(key: string): void
  /** Scrolls to the newest item at the bottom. */
  scrollToEnd(): void
  /** The library's own saved position, passed back as `restore` on remount. */
  snapshot(): unknown
}

export const LIBS = ['anchorlist', 'tanstack', 'virtuoso', 'plain'] as const
export type Lib = (typeof LIBS)[number]

export const LIB_INFO: Record<Lib, { name: string; version: string; file: string }> = {
  anchorlist: { name: 'anchorlist', version: 'workspace', file: 'anchorlist.tsx' },
  tanstack: { name: '@tanstack/react-virtual', version: '3.14.14', file: 'tanstack.tsx' },
  virtuoso: { name: 'react-virtuoso', version: '4.18.16', file: 'virtuoso.tsx' },
  plain: { name: 'Plain DOM list', version: 'no virtualization', file: 'plain.tsx' },
}
