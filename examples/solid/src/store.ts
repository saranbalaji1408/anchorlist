import type { Virtualizer } from '@anchorlist/core'
import { createSignal } from 'solid-js'
import { createStore } from 'solid-js/store'
import type { Events, ListState, MountConfig } from '../../../scenarios/src/driver'

export const DEFAULTS: ListState = {
  items: [],
  align: 'end',
  height: 600,
  width: 400,
  header: null,
  footer: null,
  sticky: false,
  estimate: null,
  overscan: null,
  gap: 0,
  paddingStart: 0,
  paddingEnd: 0,
  hasMoreStart: false,
  hasMoreEnd: false,
  followMine: false,
  stickyItems: false,
  busy: false,
}

// Module-level signals live for the page; `createRoot` would only add an owner to dispose.
/** The list state, replaced as a whole so items keep their identity like an immutable app store. */
export const [state, setState] = createSignal<ListState>(DEFAULTS)
/** Row heights set by `setItemHeight`, per item id (fine-grained: one row updates). */
export const [heights, setHeights] = createStore<Record<string, number>>({})

/** Non-reactive fixture state shared by the driver and the app. */
export const fixture: {
  config: MountConfig
  list: Virtualizer | undefined
  element: HTMLElement | undefined
  renders: Record<string, number>
  withoutScroller: string[]
  events: Events
} = {
  config: { items: [] },
  list: undefined,
  element: undefined,
  renders: {},
  withoutScroller: [],
  events: { startReached: 0, endReached: 0, atEdge: [] },
}
