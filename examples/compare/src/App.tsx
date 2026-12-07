import { memo, useCallback, useEffect, useMemo, useRef, useState, version as reactVersion, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { measure, type Result, type Stats } from './measure'
import { AnchorlistPane } from './panes/anchorlist'
import { PlainPane } from './panes/plain'
import { TanstackPane } from './panes/tanstack'
import { LIB_INFO, LIBS, type Lib, type PaneApi, type PaneProps } from './panes/types'
import { VirtuosoPane } from './panes/virtuoso'
import { METRIC_LABEL, SCENARIOS, sleep, type AnyScenario, type PaneCtx, type ScenarioId, type Step } from './scenarios'

const REPO = 'https://github.com/saranbalaji1408/anchorlist'
const DOCS = 'https://saranbalaji1408.github.io/anchorlist'
const STACKBLITZ = 'https://stackblitz.com/github/saranbalaji1408/anchorlist/tree/main/examples/compare'
const HEIGHT = 460

const PANES: Record<Lib, <T>(props: PaneProps<T>) => ReactNode> = {
  anchorlist: AnchorlistPane,
  tanstack: TanstackPane,
  virtuoso: VirtuosoPane,
  plain: PlainPane,
}

type Tab = ScenarioId | 'mobile'
const TABS: { id: Tab; title: string }[] = [
  { id: 'chat', title: 'Chat' },
  { id: 'feed', title: 'Feed' },
  { id: 'log', title: 'Log viewer' },
  { id: 'mobile', title: 'Mobile momentum' },
]

/** One pane's scenario state, its library API and its counters. */
interface Host<T = unknown> extends PaneCtx<T> {
  stats: Stats
  ready(): boolean
}

type Results = Record<string, Partial<Record<Lib, Result>>>

/** The public test hook (`window.__compare`), read by the smoke scenario in `scenarios/tests`. */
export interface CompareHook {
  app: 'anchorlist-compare'
  react: string
  /** Libraries whose pane is mounted with its list. */
  mounted(): Lib[]
  /** Results of the last run, by step id and library. */
  results(): Results
}

declare global {
  interface Window {
    __compare: CompareHook
  }
}

/** Counts row content renders, then renders the shared row content. */
function Counted<T>({ item, render, stats }: { item: T; render: (item: T) => ReactNode; stats: Stats }): ReactNode {
  stats.renders++
  return render(item)
}

interface HostProps {
  lib: Lib
  scenario: AnyScenario
  onHost: (lib: Lib, host: Host | null) => void
}

/** Holds one pane's items and implements the step actions for it. Memoized: the app's re-renders do not reach it. */
const PaneHost = memo(function PaneHost({ lib, scenario, onHost }: HostProps): ReactNode {
  const sc = scenario as unknown as { initial: readonly unknown[]; renderItem: (item: unknown) => ReactNode; getKey: (item: unknown) => string }
  const [s, set] = useState({ items: sc.initial, prepended: 0, away: false, restore: undefined as unknown, mount: 0 })
  const state = useRef(s)
  state.current = s
  const api = useRef<PaneApi | null>(null)
  const onApi = useCallback((a: PaneApi | null) => void (api.current = a), [])
  const stats = useRef<Stats>({ renders: 0 }).current
  const renderItem = useMemo(() => (item: unknown) => <Counted item={item} render={sc.renderItem} stats={stats} />, [sc, stats])

  useEffect(() => {
    const host: Host = {
      stats,
      ready: () => api.current !== null,
      items: () => state.current.items,
      update: (f, prepended = 0) => flushSync(() => set((x) => ({ ...x, items: f(x.items), prepended: x.prepended + prepended }))),
      updateLater: (f) => set((x) => ({ ...x, items: f(x.items) })),
      api: () => {
        if (!api.current) throw new Error(`${lib}: list not mounted`)
        return api.current
      },
      leave: () => {
        const restore = api.current?.snapshot()
        flushSync(() => set((x) => ({ ...x, away: true, restore })))
      },
      back: () => flushSync(() => set((x) => ({ ...x, away: false, mount: x.mount + 1 }))),
    }
    onHost(lib, host)
    return () => onHost(lib, null)
  }, [lib, onHost, stats])

  const Pane = PANES[lib]
  if (s.away)
    return (
      <div className="detail" style={{ height: HEIGHT }}>
        <p>Post detail</p>
        <p>The list is unmounted. Going back remounts it from the position saved with this library's own API.</p>
      </div>
    )
  return (
    <Pane
      key={s.mount}
      items={s.items}
      getKey={sc.getKey}
      renderItem={renderItem}
      align={scenario.align}
      prepended={s.prepended}
      estimate={scenario.estimate}
      restore={s.restore}
      height={HEIGHT}
      onApi={onApi}
    />
  )
})

const fmt = (px: number | undefined): string => (px === undefined ? '-' : Number.isFinite(px) ? `${px}` : 'lost')

function Meters({ result, step }: { result: Result | undefined; step: Step<unknown, never> | undefined }): ReactNode {
  return (
    <dl className="meters">
      <div title={step ? METRIC_LABEL[step.metric] : 'Run a step'}>
        <dt>drift px</dt>
        <dd data-meter="px" className={result && result.px > 1 ? 'bad' : ''}>
          {fmt(result?.px)}
        </dd>
      </div>
      <div title="Elements inside the scroll container after the action">
        <dt>DOM nodes</dt>
        <dd data-meter="nodes">{result?.nodes ?? '-'}</dd>
      </div>
      <div title="Row content renders during the action">
        <dt>renders</dt>
        <dd data-meter="renders">{result?.renders ?? '-'}</dd>
      </div>
      <div title="Longest frame during the action">
        <dt>worst frame ms</dt>
        <dd data-meter="frame">{result ? Math.round(result.worstFrame) : '-'}</dd>
      </div>
    </dl>
  )
}

function initialTab(): Tab {
  const t = new URLSearchParams(location.search).get('scenario')
  return TABS.some((x) => x.id === t) ? (t as Tab) : 'chat'
}

export function App(): ReactNode {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [version, setVersion] = useState(0)
  const [running, setRunning] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'running' | 'done'>('idle')
  const [results, setResults] = useState<Results>({})
  const [last, setLast] = useState<{ step: string; by: Partial<Record<Lib, Result>> } | null>(null)
  const [libTab, setLibTab] = useState<Lib>('anchorlist')
  const [mine, setMine] = useState(false)
  const id: ScenarioId = tab === 'mobile' ? 'chat' : tab
  const scenario = useMemo(() => SCENARIOS[id](), [id, version]) as AnyScenario
  const steps = scenario.steps as Step<unknown, never>[]
  const hosts = useRef<Partial<Record<Lib, Host>>>({})
  const [mounted, setMounted] = useState<Lib[]>([])
  const resultsRef = useRef(results)
  resultsRef.current = results

  const onHost = useCallback((lib: Lib, host: Host | null) => {
    if (host) hosts.current[lib] = host
    else delete hosts.current[lib]
    setMounted(LIBS.filter((l) => hosts.current[l]))
  }, [])

  useEffect(() => {
    window.__compare = {
      app: 'anchorlist-compare',
      react: reactVersion,
      mounted: () => LIBS.filter((l) => hosts.current[l]?.ready()),
      results: () => resultsRef.current,
    }
  }, [])

  const reset = (): void => {
    setResults({})
    setLast(null)
    setState('idle')
    setVersion((v) => v + 1)
  }
  const select = (t: Tab): void => {
    setTab(t)
    reset()
    const url = new URL(location.href)
    url.searchParams.set('scenario', t)
    history.replaceState(null, '', url)
  }

  /** Runs one step on every pane in turn (one at a time, so each pane's frame times are its own). */
  const runStep = async (step: Step<unknown, never>): Promise<void> => {
    const payload = step.payload?.(hosts.current.anchorlist!.items() as never) as never
    const s = mine ? { ...step, setup: undefined } : step
    for (const lib of LIBS) {
      const host = hosts.current[lib]
      if (!host) continue
      setRunning(`${step.label}: ${LIB_INFO[lib].name}`)
      const r = await measure(host, host.stats, s as Step<unknown, never>, payload)
      setResults((x) => ({ ...x, [step.id]: { ...x[step.id], [lib]: r } }))
      setLast((x) => ({ step: step.id, by: { ...(x?.step === step.id ? x.by : {}), [lib]: r } }))
      await sleep(50)
    }
  }
  const run = async (list: Step<unknown, never>[]): Promise<void> => {
    if (state === 'running') return
    setState('running')
    for (const step of list) await runStep(step)
    setRunning(null)
    setState('done')
  }

  /** Mobile: runs an action on every pane at once after a delay, so it lands during a fling. */
  const later = async (stepId: string): Promise<void> => {
    const step = steps.find((s) => s.id === stepId)!
    setRunning(`${step.label} in 2 s: fling now`)
    await sleep(2000)
    const payload = step.payload?.(hosts.current.anchorlist!.items() as never) as never
    await Promise.all(LIBS.map((l) => hosts.current[l] && step.run(hosts.current[l], payload)))
    setRunning(null)
  }

  const lastStep = steps.find((s) => s.id === last?.step)
  return (
    <div className="app" data-state={state} data-scenario={tab}>
      <header>
        <h1>anchorlist side by side</h1>
        <p>
          The same items, the same row content and the same scripted actions in four lists: anchorlist,
          @tanstack/react-virtual, react-virtuoso and a plain DOM list. Every number below is measured in your
          browser as the action runs.
        </p>
        <nav className="tabs" role="tablist" aria-label="Scenario">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => select(t.id)} disabled={state === 'running'}>
              {t.title}
            </button>
          ))}
        </nav>
      </header>

      {tab === 'mobile' ? (
        <section className="note">
          <p>
            iOS momentum scrolling cannot be scripted, so this one is manual. Open this page on a phone:{' '}
            <a href={location.href.split('?')[0] + '?scenario=mobile'}>{location.href.split('?')[0]}?scenario=mobile</a>
          </p>
          <p>
            Pick a list in the tabs below, fling it upwards, and press a button: the action runs on every list two seconds
            later, while the list is still gliding. Watch whether the glide stops, whether the text you are reading jumps,
            and whether the list snaps when the glide ends.
          </p>
          <div className="controls">
            <button onClick={() => void later('older')} disabled={!!running}>
              Prepend older messages in 2 s
            </button>
            <button onClick={() => void later('images')} disabled={!!running}>
              Load pictures in 2 s
            </button>
            <button onClick={reset}>Reset</button>
            <span className="status">{running}</span>
          </div>
        </section>
      ) : (
        <section className="controls">
          <button className="play" onClick={() => void run(steps)} disabled={state === 'running'}>
            Play
          </button>
          {steps.map((s) => (
            <button key={s.id} onClick={() => void run([s])} disabled={state === 'running'} title={s.detail}>
              {s.label}
            </button>
          ))}
          <button onClick={reset} disabled={state === 'running'}>
            Reset
          </button>
          <label title="Skip each step's positioning and act wherever each list is scrolled to">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> act at my scroll position
          </label>
          <span className="status" aria-live="polite">
            {running ?? (lastStep ? `${lastStep.label}: ${lastStep.detail} Drift = ${METRIC_LABEL[lastStep.metric]}.` : 'Press Play, or run one step.')}
          </span>
        </section>
      )}

      <nav className="lib-tabs" role="tablist" aria-label="List">
        {LIBS.map((l) => (
          <button key={l} role="tab" aria-selected={libTab === l} onClick={() => setLibTab(l)}>
            {LIB_INFO[l].name}
          </button>
        ))}
      </nav>
      <div className="panes" data-mounted={mounted.join(' ')}>
        {LIBS.map((l) => (
          <section key={l} className={libTab === l ? 'pane current' : 'pane'} data-lib={l}>
            <h2>
              {LIB_INFO[l].name} <small>{LIB_INFO[l].version}</small>{' '}
              <a href={`${REPO}/blob/main/examples/compare/src/panes/${LIB_INFO[l].file}`} target="_blank" rel="noreferrer">
                config
              </a>
            </h2>
            <div className="list">
              <PaneHost key={`${id}-${version}`} lib={l} scenario={scenario} onHost={onHost} />
            </div>
            <Meters result={last?.by[l]} step={lastStep} />
          </section>
        ))}
      </div>

      {tab !== 'mobile' ? <Why scenario={scenario} steps={steps} results={results} /> : null}
      <Fairness />
    </div>
  )
}

function Why({ scenario, steps, results }: { scenario: AnyScenario; steps: Step<unknown, never>[]; results: Results }): ReactNode {
  const any = Object.keys(results).length > 0
  return (
    <section className="why">
      <h2>Why adopt: {scenario.title.toLowerCase()}</h2>
      <p>{scenario.problem}</p>
      {any ? (
        <table>
          <thead>
            <tr>
              <th>Step (px off; 0 is perfect)</th>
              {LIBS.map((l) => (
                <th key={l}>{LIB_INFO[l].name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {steps.map((s) => (
              <tr key={s.id} data-step={s.id}>
                <td title={s.detail}>
                  {s.label}
                  <br />
                  <small>{METRIC_LABEL[s.metric]}</small>
                </td>
                {LIBS.map((l) => {
                  const r = results[s.id]?.[l]
                  return (
                    <td key={l} className={r && r.px > 1 ? 'bad' : ''}>
                      {fmt(r?.px)}
                      {r ? <small> · {r.renders} renders · {Math.round(r.worstFrame)} ms</small> : null}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="hint">Press Play to measure every step in this browser.</p>
      )}
      <p className="hint">
        These are this run's numbers in this browser, nothing else. The cross-browser benchmark with several runs per
        scenario is in the <a href={`${DOCS}/compare/benchmark`}>chat benchmark</a>; feature comparisons are in{' '}
        <a href={`${DOCS}/compare/tanstack-virtual`}>vs TanStack Virtual</a> and{' '}
        <a href={`${DOCS}/compare/react-virtuoso`}>vs react-virtuoso</a>.
      </p>
    </section>
  )
}

function Fairness(): ReactNode {
  return (
    <section className="fairness">
      <h2>How the comparison is set up</h2>
      <ul>
        <li>
          Pinned versions: @tanstack/react-virtual 3.14.14 and react-virtuoso 4.18.16, each configured as its own docs show
          (the same configuration as the <a href={`${REPO}/tree/main/bench`}>benchmark</a>). Every pane's <em>config</em> link
          opens its source, which lists the options used and the ones left out, and why.
        </li>
        <li>
          react-virtuoso's VirtuosoMessageList is not included: it is a separate, commercially licensed package.
        </li>
        <li>
          The plain list renders every item and relies on the browser's CSS scroll anchoring where the browser has it.
        </li>
        <li>
          Steps run on one pane at a time, so a pane's frame times are not slowed by the others. Each step first positions
          every list on the same item with its own scroll-to API (turn this off with "act at my scroll position").
        </li>
        <li>
          Drift is read once per painted frame, after every list's layout corrections. Text rows have fractional heights
          while scroll offsets are whole pixels, so up to 1 px is rounding.
        </li>
      </ul>
      <p>
        <a href={STACKBLITZ}>Open in StackBlitz</a> (runs once anchorlist is published to npm; see the example's README) ·{' '}
        <a href={`${REPO}/tree/main/examples/compare`}>Source</a>
      </p>
    </section>
  )
}
