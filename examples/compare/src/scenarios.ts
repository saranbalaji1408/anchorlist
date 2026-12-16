import type { ReactNode } from 'react'
import { Gen, line, message, post, renderLine, renderMessage, renderPost, type Line, type Message, type Post } from './content'
import type { PaneApi } from './panes/types'

/**
 * How a step is scored, in px (lower is better; Infinity means the row was
 * lost: unmounted or never shown):
 * - `anchor`: how far the row being read moved, worst painted frame.
 * - `restore`: how far the row being read is from where it was, worst painted
 *   frame after coming back.
 * - `target`: distance of the target row from the top of the viewport, once settled.
 * - `bottom`: distance from the bottom of the list, once settled.
 * - `tail`: distance from the bottom of the list, worst painted frame.
 */
export type Metric = 'anchor' | 'restore' | 'target' | 'bottom' | 'tail'

export const METRIC_LABEL: Record<Metric, string> = {
  anchor: 'row being read moved by',
  restore: 'restored position off by',
  target: 'target row off the top by',
  bottom: 'gap to the bottom after send',
  tail: 'worst gap to the bottom while streaming',
}

/** What a step can do to one pane. */
export interface PaneCtx<T> {
  items(): readonly T[]
  /** Updates the items synchronously (`flushSync`), as a state update from an event handler. */
  update(f: (items: readonly T[]) => T[], prepended?: number): void
  /** Updates the items with a normal (batched) state update. */
  updateLater(f: (items: readonly T[]) => T[]): void
  /** The pane's library API. */
  api(): PaneApi
  /** Replaces the list with a detail view, saving the list's position with the library's own API. */
  leave(): void
  /** Brings the list back, restoring the saved position. */
  back(): void
}

export interface Step<T, P = unknown> {
  id: string
  label: string
  /** What the user sees happen. */
  detail: string
  metric: Metric
  /** Positions the viewport before the measurement (not measured). */
  setup?: (ctx: PaneCtx<T>) => void | Promise<void>
  /** Builds the step's data once, from the first pane's items; every pane gets the same payload. */
  payload?: (items: readonly T[]) => P
  /** Runs the step. Returns the target key for `target` steps. */
  run: (ctx: PaneCtx<T>, payload: P) => Promise<string | void> | string | void
}

export interface Scenario<T> {
  id: string
  title: string
  align: 'start' | 'end'
  estimate: number
  /** The user-visible problem the scenario shows, in one sentence. */
  problem: string
  initial: readonly T[]
  getKey: (item: T) => string
  renderItem: (item: T) => ReactNode
  steps: Step<T, never>[]
}

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
export const frame = (): Promise<number> => new Promise((r) => requestAnimationFrame(r))
export async function frames(n: number): Promise<void> {
  for (let i = 0; i < n; i++) await frame()
}

const keyOf = (x: { id: string }): string => x.id
const at = <T extends { id: string }>(items: readonly T[], i: number): string => items[Math.max(0, Math.min(items.length - 1, i))]!.id
const indexOf = <T extends { id: string }>(items: readonly T[], id: string): number => items.findIndex((x) => x.id === id)
/** Applies `f` to the items whose id is in `ids`. */
const patch = <T extends { id: string }>(items: readonly T[], ids: ReadonlySet<string>, f: (x: T) => T): T[] =>
  items.map((x) => (ids.has(x.id) ? f(x) : x))

// A step type with its payload type checked, stored with the payload erased.
const step = <T, P>(s: Step<T, P>): Step<T, never> => s as unknown as Step<T, never>

export function chatScenario(): Scenario<Message> {
  const g = new Gen(7)
  const initial = Array.from({ length: 300 }, (_, i) => {
    const m = message(g, undefined, true)
    // Pictures just above the reading position (index 150) and a few below it load late.
    if (i >= 138 && i < 150 && i % 3 === 0) m.image = { height: 160 + (i % 5) * 20, loaded: false }
    if (m.image && ((i >= 130 && i < 150) || (i > 165 && i < 180))) m.image.loaded = false
    return m
  })
  const reading = initial[150]!.id
  return {
    id: 'chat',
    title: 'Chat',
    align: 'end',
    estimate: 100,
    problem: 'In a chat, older history, late pictures and new messages must not move the message being read, and sending must land at the bottom.',
    initial,
    getKey: keyOf,
    renderItem: renderMessage,
    steps: [
      step({
        id: 'older',
        label: 'Load older history',
        detail: 'Reading near the top, 40 older messages are prepended (as after a scroll-up page load).',
        metric: 'anchor',
        setup: (c) => c.api().scrollToKey(at(c.items(), 2)),
        payload: () => Array.from({ length: 40 }, () => message(g)),
        run: (c, older: Message[]) => c.update((m) => [...older, ...m], older.length),
      }),
      step({
        id: 'images',
        label: 'Pictures load late',
        detail: 'Pictures above the message being read (and some below it) finish loading in three batches and grow their rows.',
        metric: 'anchor',
        setup: (c) => c.api().scrollToKey(reading),
        payload: (items) => {
          const late = items.filter((m) => m.image && !m.image.loaded).map((m) => m.id)
          return [late.slice(0, 4), late.slice(4, 8), late.slice(8)]
        },
        run: async (c, batches: string[][]) => {
          for (const batch of batches) {
            const ids = new Set(batch)
            c.update((m) => patch(m, ids, (x) => ({ ...x, image: { ...x.image!, loaded: true } })))
            await sleep(120)
          }
        },
      }),
      step({
        id: 'incoming',
        label: 'Messages arrive while reading',
        detail: 'Still scrolled up, three replies arrive at the bottom, 150 ms apart.',
        metric: 'anchor',
        payload: () => Array.from({ length: 3 }, () => message(g, 'them')),
        run: async (c, incoming: Message[]) => {
          for (const m of incoming) {
            c.update((items) => [...items, m])
            await sleep(150)
          }
        },
      }),
      step({
        id: 'jump',
        label: 'Jump to replied message',
        detail: 'From the bottom, tap a quote to jump to a message far up that has never been rendered.',
        metric: 'target',
        setup: (c) => c.api().scrollToEnd(),
        payload: (items) => at(items, 5),
        run: (c, key: string) => {
          c.api().scrollToKey(key)
          return key
        },
      }),
      step({
        id: 'send',
        label: 'Send (follow the bottom)',
        detail: 'Scrolled up, the user sends a message: the app appends it and scrolls to the bottom.',
        metric: 'bottom',
        payload: (items) => ({ ...message(g, 'me'), replyTo: at(items, 5) }),
        run: (c, mine: Message) => {
          c.update((items) => [...items, mine])
          c.api().scrollToEnd()
        },
      }),
    ],
  }
}

export function feedScenario(): Scenario<Post> {
  const g = new Gen(11)
  const initial = Array.from({ length: 200 }, () => post(g))
  const reading = initial[40]!.id
  return {
    id: 'feed',
    title: 'Feed',
    align: 'start',
    estimate: 260,
    problem: 'In a feed, new posts at the top and media that resizes must not move the post being read, and coming back from a post must restore the position.',
    initial,
    getKey: keyOf,
    renderItem: renderPost,
    steps: [
      step({
        id: 'new-posts',
        label: '"12 new posts"',
        detail: 'Reading in the middle of the feed, 12 new posts are inserted at the top.',
        metric: 'anchor',
        setup: (c) => c.api().scrollToKey(reading),
        payload: () => Array.from({ length: 12 }, () => post(g, true)),
        run: (c, fresh: Post[]) => c.update((p) => [...fresh, ...p], fresh.length),
      }),
      step({
        id: 'media',
        label: 'Media cards resize',
        detail: 'Media above the post being read (and below it) learn their real size, in two batches.',
        metric: 'anchor',
        setup: (c) => c.api().scrollToKey(reading),
        payload: (items) => {
          const i = indexOf(items, reading)
          const above = items.slice(Math.max(0, i - 6), i).map((p) => p.id)
          const below = items.slice(i + 5, i + 9).map((p) => p.id)
          return [new Set([...above.slice(0, 3), ...below.slice(0, 2)]), new Set([...above.slice(3), ...below.slice(2)])]
        },
        run: async (c, batches: Set<string>[]) => {
          for (const ids of batches) {
            c.update((p) => patch(p, ids, (x) => ({ ...x, media: x.media ? x.media + 140 : 200 })))
            await sleep(120)
          }
        },
      }),
      step({
        id: 'back',
        label: 'Open a post, then back',
        detail: 'The user opens a post (the list unmounts), then goes back: the list remounts from its saved position.',
        metric: 'restore',
        run: async (c) => {
          c.leave()
          await sleep(300)
          c.back()
        },
      }),
    ],
  }
}

export function logScenario(): Scenario<Line> {
  const g = new Gen(13)
  const initial = Array.from({ length: 3000 }, () => line(g))
  const batch = (n: number): Line[] => Array.from({ length: n }, () => line(g))
  const stream = async (c: PaneCtx<Line>, batches: Line[][]): Promise<void> => {
    for (const b of batches) {
      c.updateLater((l) => [...l, ...b])
      await frame()
    }
  }
  return {
    id: 'log',
    title: 'Log viewer',
    align: 'end',
    estimate: 22,
    problem: 'In a log viewer, a fast tail must stay at the bottom, expanding rows above must not move the line being read, and scrolling up must pause following.',
    initial,
    getKey: keyOf,
    renderItem: renderLine,
    steps: [
      step({
        id: 'tail',
        label: 'Fast tail',
        detail: 'Pinned to the bottom, 25 lines arrive every frame for 60 frames (1500 lines).',
        metric: 'tail',
        setup: (c) => c.api().scrollToEnd(),
        payload: () => Array.from({ length: 60 }, () => batch(25)),
        run: stream,
      }),
      step({
        id: 'expand',
        label: 'Expand rows above',
        detail: 'Reading older lines, stack traces above the viewport expand, then collapse.',
        metric: 'anchor',
        setup: (c) => c.api().scrollToKey(at(c.items(), c.items().length - 600)),
        payload: (items) => {
          const i = items.length - 600
          return new Set(items.slice(i - 60, i).filter((l) => l.stack).map((l) => l.id))
        },
        run: async (c, ids: Set<string>) => {
          c.update((l) => patch(l, ids, (x) => ({ ...x, open: true })))
          await sleep(150)
          c.update((l) => patch(l, ids, (x) => ({ ...x, open: false })))
        },
      }),
      step({
        id: 'pause',
        label: 'Scroll up pauses follow',
        detail: 'At the bottom, the user scrolls up 300 px while 25 lines keep arriving every frame for 30 frames.',
        metric: 'anchor',
        setup: async (c) => {
          c.api().scrollToEnd()
          await frames(20)
          c.api().element.scrollTop -= 300
        },
        payload: () => Array.from({ length: 30 }, () => batch(25)),
        run: stream,
      }),
    ],
  }
}

export type AnyScenario = Scenario<Message> | Scenario<Post> | Scenario<Line>

export const SCENARIOS = { chat: chatScenario, feed: feedScenario, log: logScenario } as const
export type ScenarioId = keyof typeof SCENARIOS
