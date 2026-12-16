import type { FollowContext } from '@anchorlist/core'
import { createRenderEffect, For, Show, type JSX } from 'solid-js'
import type { Item } from '../../../scenarios/src/driver'
import { createAnchorList, type ListOptions } from './createAnchorList'
import { fixture, heights, state } from './store'

/** Row content. Counts its renders: creation and every update of what it shows. */
function Row(props: { item: Item }): JSX.Element {
  createRenderEffect(() => {
    const { id } = props.item
    void heights[id]
    fixture.renders[id] = (fixture.renders[id] ?? 0) + 1
    if (!document.getElementById('scroller')) fixture.withoutScroller.push(id)
  })
  const height = (): number | undefined => heights[props.item.id] ?? props.item.height
  return (
    <div
      style={{
        height: height() === undefined ? undefined : `${height()}px`,
        'box-sizing': 'border-box',
        'border-bottom': '1px solid #ccc',
        'overflow-wrap': 'anywhere',
        background: props.item.header ? '#ffd' : '#fff',
      }}
    >
      {props.item.text ?? props.item.id}
    </div>
  )
}

const getKey = (item: Item): string => item.id

const follow = ({ atEdge, added }: FollowContext): boolean => {
  const { items, align } = state()
  return atEdge || (align === 'end' ? items.slice(-added) : items.slice(0, added)).some((m) => m.mine)
}

export function App(): JSX.Element {
  let element: HTMLDivElement | undefined
  let content: HTMLDivElement | undefined
  let list: HTMLDivElement | undefined
  const { initialSnapshot } = fixture.config

  const options = (): ListOptions => {
    const s = state()
    return {
      align: s.align,
      gap: s.gap,
      paddingStart: s.paddingStart,
      paddingEnd: s.paddingEnd,
      hasMoreStart: s.hasMoreStart,
      hasMoreEnd: s.hasMoreEnd,
      onStartReached: () => void fixture.events.startReached++,
      onEndReached: () => void fixture.events.endReached++,
      onAtEdgeChange: (at) => void fixture.events.atEdge.push(at),
      ...(s.estimate === null ? {} : { estimateSize: () => s.estimate! }),
      ...(s.overscan === null ? {} : { overscan: s.overscan }),
      ...(s.followMine ? { follow } : {}),
      ...(initialSnapshot ? { initialSnapshot } : {}),
    }
  }
  const al = createAnchorList(
    () => state().items,
    getKey,
    options,
    () => element && list && content && { element, list, content },
  )
  fixture.list = al.virtualizer

  return (
    <main>
      <h1>anchorlist example (Solid, core only)</h1>
      <div
        id="scroller"
        ref={(el) => (element = fixture.element = el)}
        style={{
          height: `${state().height}px`,
          width: `${state().width}px`,
          'overflow-y': 'auto',
          'overflow-anchor': 'none',
          position: 'relative',
        }}
      >
        <div ref={(el) => (content = el)}>
          <Show when={state().header !== null}>
            <div style={{ height: `${state().header}px`, background: '#eef' }}>header</div>
          </Show>
          <div
            ref={(el) => (list = el)}
            role="list"
            aria-busy={state().busy}
            style={{ display: 'flex', 'flex-direction': 'column', position: 'relative', gap: `${state().gap}px` }}
          >
            <For each={al.rows()}>
              {(item) => (
                // `flow-root` keeps the content's margins inside the measured border box.
                <div role="listitem" data-key={getKey(item)} style={{ display: 'flow-root' }}>
                  <Row item={item} />
                </div>
              )}
            </For>
          </div>
          <Show when={state().footer !== null}>
            <div style={{ height: `${state().footer}px`, background: '#efe' }}>footer</div>
          </Show>
        </div>
      </div>
    </main>
  )
}
