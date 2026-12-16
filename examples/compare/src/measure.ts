import { frame, frames, type Metric, type PaneCtx, type Step } from './scenarios'

/** One pane's numbers for one step. */
export interface Result {
  /** Error in px for the step's metric (see {@link Metric}); Infinity when the row was lost. */
  px: number
  /** Longest frame during the step, in ms. */
  worstFrame: number
  /** Row content renders during the step. */
  renders: number
  /** Elements inside the scroll container after the step. */
  nodes: number
}

/** Frames waited after a step before it is scored. */
const SETTLE = 24

/** Top of row `key` relative to the scroll container's top, or NaN when not mounted. */
export function topOf(el: HTMLElement, key: string): number {
  const row = el.querySelector(`[data-id="${CSS.escape(key)}"]`)
  return row ? row.getBoundingClientRect().top - el.getBoundingClientRect().top : Number.NaN
}

/** The row being read: the first row whose top is at least a quarter of the viewport down. */
export function readingRow(el: HTMLElement): string | null {
  const box = el.getBoundingClientRect()
  const line = box.top + box.height / 4
  for (const row of el.querySelectorAll<HTMLElement>('[data-id]')) {
    const r = row.getBoundingClientRect()
    if (r.top >= line && r.top < box.bottom) return row.dataset.id!
  }
  return null
}

const fromBottom = (el: HTMLElement): number => el.scrollHeight - el.scrollTop - el.clientHeight

/**
 * Calls `read` once per painted frame, after the layout corrections of every
 * list. The read runs in a ResizeObserver created in that frame's
 * requestAnimationFrame callback: observers are notified in creation order,
 * so it runs after the observers of every list, including lists that mounted
 * after sampling started. (The benchmark uses one long-lived observer on a
 * probe element, which is equivalent while no list mounts mid-run.)
 */
export function sampleFrames(read: () => number): () => number[] {
  const samples: number[] = []
  let on = true
  const tick = (): void => {
    if (!on) return
    const probe = document.body.appendChild(document.createElement('div'))
    probe.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;pointer-events:none'
    const ro = new ResizeObserver(() => {
      ro.disconnect()
      probe.remove()
      if (on) samples.push(read())
    })
    ro.observe(probe)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  return () => {
    on = false
    return samples
  }
}

/** Records animation frame intervals until stopped; returns the longest, in ms. */
export function worstFrame(): () => number {
  let on = true
  let last = 0
  let worst = 0
  const tick = (t: number): void => {
    if (!on) return
    if (last) worst = Math.max(worst, t - last)
    last = t
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  return () => {
    on = false
    return worst
  }
}

/** Counters a pane increments while rendering. */
export interface Stats {
  renders: number
}

/** Runs `step` on one pane and scores it. */
export async function measure<T>(ctx: PaneCtx<T>, stats: Stats, step: Step<T, never>, payload: never): Promise<Result> {
  if (step.setup) {
    await step.setup(ctx)
    await frames(SETTLE)
  }
  const el = (): HTMLElement | null => {
    try {
      return ctx.api().element
    } catch {
      return null
    }
  }
  const start = el()!
  const metric: Metric = step.metric
  const reading = metric === 'anchor' || metric === 'restore' ? readingRow(start) : null
  const base = reading ? topOf(start, reading) : 0
  const read = (): number => {
    const e = el()
    if (!e) return Number.NaN
    if (metric === 'tail') return fromBottom(e)
    return reading ? topOf(e, reading) - base : Number.NaN
  }
  await frame()
  const stopSamples = sampleFrames(read)
  const stopFrames = worstFrame()
  stats.renders = 0
  const target = await step.run(ctx, payload)
  await frames(SETTLE)
  const samples = stopSamples()
  const worst = stopFrames()
  const renders = stats.renders
  const end = el()
  let px = Number.POSITIVE_INFINITY
  if (end) {
    if (metric === 'anchor') px = reading && !samples.some(Number.isNaN) ? maxAbs(samples) : Number.POSITIVE_INFINITY
    else if (metric === 'restore') {
      // The list is away (NaN) while the detail view is open; score the frames after it is back.
      let away = -1
      samples.forEach((s, i) => Number.isNaN(s) && (away = i))
      const back = samples.slice(away + 1)
      px = reading && back.length ? maxAbs(back) : Number.POSITIVE_INFINITY
    } else if (metric === 'tail') px = maxAbs(samples.filter((s) => !Number.isNaN(s)))
    else if (metric === 'bottom') px = Math.abs(fromBottom(end))
    else if (metric === 'target' && typeof target === 'string') px = Math.abs(topOf(end, target))
    if (Number.isNaN(px)) px = Number.POSITIVE_INFINITY
  }
  return { px: round(px), worstFrame: round(worst), renders, nodes: end ? end.getElementsByTagName('*').length : 0 }
}

const maxAbs = (xs: number[]): number => xs.reduce((m, x) => Math.max(m, Math.abs(x)), 0)
const round = (x: number): number => (Number.isFinite(x) ? Math.round(x * 10) / 10 : x)
