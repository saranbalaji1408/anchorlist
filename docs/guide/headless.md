---
title: Headless virtual list core for any framework (plain DOM, Solid, Angular, Lit)
description: Use @anchorlist/core as a headless scroll-anchoring engine in any framework or in plain DOM - the scroller interface, the render and commit lifecycle, what the engine writes to the DOM, layout requirements and the footguns, with a complete plain JavaScript example.
---

# Headless core

`@anchorlist/core` is a headless, framework-agnostic engine with zero dependencies. The React, Vue
and Svelte packages are thin bindings of about a hundred lines each. For any other framework, or
for no framework at all, you write that binding yourself. This page gives you the contract they
follow.

```sh
npm install @anchorlist/core
```

Two bindings built on this page alone are covered by the end-to-end scenarios:

- **Plain DOM**: the [complete example](#complete-example-plain-dom) below, in
  [`examples/vanilla`](https://github.com/saranbalaji1408/anchorlist/tree/main/examples/vanilla).
- **Solid**: [`examples/solid`](https://github.com/saranbalaji1408/anchorlist/tree/main/examples/solid).
  It runs the shared prepend, resize and `scrollToKey` scenarios on Chromium, WebKit and Firefox.
  There is no `@anchorlist/solid` package.

The normative reference is the [adapter contract](/api/#adapter-contract) in the API reference.
This page explains it for binding authors.

## How the engine works

The engine owns the scroll offset and keeps the viewport anchored to an item **key**. Your binding
does four things:

1. **Render a plan.** `v.plan(options)` returns `{ start, end, options }`: render the rows
   `start..end` (inclusive) and nothing else.
2. **Register rows.** `v.measureElement(el, key)` when a row element appears,
   `v.measureElement(null, key)` when it goes away.
3. **Commit before paint.** After the DOM shows the plan, call `v.commit(plan)`, synchronously,
   before the browser paints.
4. **Re-render on request.** The engine calls `host.render(sync)` when the range must change.
   Re-plan, update the DOM and commit again.

A frame settles in at most 8 render and commit passes, all before paint. The engine never corrects
in `requestAnimationFrame`.

## Layout requirements

```html
<div id="scroller" style="height: 600px; overflow-y: auto; overflow-anchor: none">  <!-- element -->
  <div>                                                                             <!-- content -->
    <header>…</header>                                                              <!-- optional -->
    <div role="list" style="display: flex; flex-direction: column">                 <!-- list -->
      <div role="listitem" data-key="m12" style="display: flow-root">…</div>         <!-- rows -->
      …
    </div>
    <footer>…</footer>                                                              <!-- optional -->
  </div>
</div>
```

- The scroll container has a fixed size, `overflow-y: auto` and **`overflow-anchor: none`**.
  Without that, the browser's own scroll anchoring fights the engine.
- The list's direct children are **exactly** the planned rows, in index order, in normal flow.
  No placeholders, no wrappers, no `position: absolute` and no `position: sticky` rows.
- The spacers are the list's main-axis padding. The engine writes them, so do not style the list's
  padding. Use the `paddingStart` and `paddingEnd` options instead.
- A row's size is its border box. Keep margins inside it (`display: flow-root` on the row does
  that) or use the `gap` option with the same CSS `gap` on the list.
- Give the scroll container and the list no border on the main axis. Borders are not compensated.
- Wrap the header, the list and the footer in one **content** element. The engine translates it
  during deferred corrections, so they move together. Do not put your own `transform` on it.

## What the engine writes to the DOM

Through `elementScroller`, the engine writes only these:

| Where | What | When |
| --- | --- | --- |
| Scroll container | `scrollTop` (`scrollLeft` when horizontal) | Every correction that is not deferred, in whole pixels |
| List | Main-axis padding (the spacers): `padding-top` and `padding-bottom`; `padding-left` and `padding-right` with `HORIZONTAL`; `padding-right` and `padding-left` with `rtlScroller` | Every commit and every pass |
| Each row | `data-index`, `aria-posinset`, `aria-setsize` (`-1` with `hasMoreStart` or `hasMoreEnd`) | Every commit, through `setIndex` |
| Content wrapper | `transform: translateY(…)`; `translateX(…)` when horizontal, with the value negated for `rtlScroller` | Only while a correction is deferred: touch or momentum scrolling on iOS and iPadOS, or rubber-band overscroll. A deferred correction of 0.25 px or less is not written. The transform is cleared when the correction is committed to the offset. |

Do not pass the index to rows yourself. Because the engine writes the indices, a prepend changes
no row content, and a binding that keeps row nodes by key updates nothing in them.

The engine also observes the scroll container, the content wrapper, the list and every registered
row with one `ResizeObserver`, and listens to `scroll`, `touchstart`, `touchend`, `touchcancel`
and `wheel` on the scroll container.

## The scroller interface

`attach(scroller)` connects the engine to its environment. `elementScroller({ element, list,
content })` is the DOM implementation, and the one to use. The other scrollers wrap the same
interface: `windowScroller` (`@anchorlist/core/window`) scrolls the page, `HORIZONTAL` as
`axis` lays out left to right, and `rtlScroller` (`@anchorlist/core/rtl`) right to left.

```ts
interface Scroller<E> {
  offset(): number                                   // scroll offset
  setOffset(offset: number): void                    // the engine's only scroll write
  viewport(): number                                 // client size on the main axis
  crossSize(): number                                // client size on the cross axis
  scrollSize(): number                               // scroll size
  overscrolled(): number                             // distance past an edge while rubber-banding
  measure(el: E): { start: number; size: number }    // row box, relative to the viewport start
  listStart(): number                                // list start, relative to the viewport start
  setSpacers(before: number, after: number): void    // the list's main-axis padding
  translate(px: number): void                        // deferred correction on the content wrapper
  setIndex(el: E, index: number, setSize: number): void
  observe(el: E): void
  unobserve(el: E): void
  listen(handler: (event: ScrollerEvent) => void): () => void
  now(): number
  frame(cb: () => void): () => void
  timeout(cb: () => void, ms: number): () => void
  readonly touchWebKit: boolean
  readonly inputTarget?: EventTarget
}
```

A custom scroller is only needed for a scroll surface that is not a DOM element. To change one
behaviour, wrap `elementScroller` and override that method. The full reference is in
[Scrollers](/api/#scrollers).

## The render lifecycle

This is the sequence that the React, Vue and Svelte bindings follow.

1. **Create once.** `createVirtualizer(options, host)`, one per list. `align`, `initialSnapshot`
   and `maxCachedSizes` are read here only.
2. **Plan.** Call `v.plan(options)` with an options object that describes the items as they are
   now. `plan()` is pure: calling it again, or throwing the result away, is safe. Before `attach()`
   it returns an empty range, so rows never mount in the same update as the scroll container.
3. **Render** the rows of the plan, keyed by `options.getKey(i)`. Reuse the node of every row whose
   key stays in the range.
4. **Register** each new row element with `v.measureElement(el, key)`, and unregister each removed
   one with `v.measureElement(null, key)`. If your framework replaces a row's node, register the
   new node. The Svelte binding and the Solid example register rows by reading `data-key` from the
   list's children just before each commit, which works whatever the framework does with nodes.
5. **Attach** on the first commit, once the elements exist:
   `v.attach(elementScroller({ element, list, content }))`. Attaching runs the engine's first pass,
   which asks for a render: treat it as part of the commit (step 7).
6. **Commit**: `v.commit(plan)`, with the same plan object you rendered, after the DOM update and
   before paint. Not in `requestAnimationFrame`, `setTimeout` or a passive effect.
7. **Handle `host.render(sync)`.** It comes from three places, and each needs a different answer:

   | Called from | `sync` | What the binding must do |
   | --- | --- | --- |
   | Inside `commit()` or `attach()` | `false` | Re-plan and commit again **before paint**. Do not re-enter `commit()`: set a flag and loop once the current commit returns, or let the framework's running flush pick up the update (Svelte, Solid). |
   | A `scroll` event, or the microtask after `scrollToKey` / `scrollToEdge` | `true` | Re-plan, render and commit **before `render` returns** (React `flushSync`). |
   | A `ResizeObserver` callback | `false` | Re-render in a **new task** (`setTimeout`). Rendering synchronously would mount and observe rows inside the observer's delivery loop, which browsers report as an error. Overscan covers the frame this takes. |

8. **Callbacks.** `onStartReached`, `onEndReached`, `onRangeChange`, `onAtEdgeChange` and
   `subscribe` listeners run synchronously inside the engine's loop, once the offset is final for
   that pass. They may call `scrollToKey` and may schedule updates. They must not plan or commit,
   so a framework that updates the DOM synchronously when state changes (plain DOM, Solid) must
   defer state changes made there, for example with `queueMicrotask`. That still runs before paint.
9. **Data changes.** Replace the items array, build a new options object, and go to step 2.
10. **Destroy** on unmount: `v.destroy()` removes listeners, timers and any deferred transform.

## Complete example (plain DOM)

A list binding in plain DOM, with no framework. It is the code served by the end-to-end scenarios,
included here from
[`examples/vanilla/src/list.js`](https://github.com/saranbalaji1408/anchorlist/blob/main/examples/vanilla/src/list.js).

<<< ../../examples/vanilla/src/list.js

A chat built on it: pinned to the newest message, loading older pages near the top
([`chat.js`](https://github.com/saranbalaji1408/anchorlist/blob/main/examples/vanilla/src/chat.js)).

<<< ../../examples/vanilla/src/chat.js

```js
import { createChat } from './chat.js'

const chat = createChat(document.getElementById('scroller')) // a 600px high element
chat.send()
chat.list.virtualizer.scrollToKey('m10')
```

## Solid

[`examples/solid`](https://github.com/saranbalaji1408/anchorlist/tree/main/examples/solid) binds
the core in about a hundred lines (`src/createAnchorList.ts`). It maps onto Solid like this:

- The plan is a memo over a `version` signal and the options. `host.render` bumps the signal.
  Outside a batch, Solid re-plans, patches the DOM and runs effects before the setter returns,
  which satisfies `sync: true`. A resize request bumps it in a `setTimeout`.
- The commit is a `createEffect` on the plan. User effects run after Solid patched the DOM and
  synchronously within the same update, so before paint. A request from inside the commit joins
  the running update.
- Rows render with `<For>`, which keys by item identity, so the app must keep unchanged items as
  the same objects. Rows are registered by `data-key` in the commit effect.
- Engine callbacks run in a microtask (see step 8 above).

## Angular (untested)

::: warning Untested
No example or scenario covers Angular. This is a sketch of the wiring.
:::

`ChangeDetectorRef.detectChanges()` updates a component's view synchronously, so the binding can
render and commit the way the plain-DOM example does:

```ts
@Component({
  selector: 'chat-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #scroller style="height: 600px; overflow-y: auto; overflow-anchor: none">
      <div #content>
        <div #list role="list" style="display: flex; flex-direction: column">
          @for (item of rows; track item.id) {
            <div role="listitem" [attr.data-key]="item.id" style="display: flow-root">{{ item.text }}</div>
          }
        </div>
      </div>
    </div>
  `,
})
export class ChatList implements AfterViewInit, OnDestroy {
  @Input() items: Message[] = []
  @ViewChild('scroller') scroller!: ElementRef<HTMLElement>
  @ViewChild('content') content!: ElementRef<HTMLElement>
  @ViewChild('list') list!: ElementRef<HTMLElement>
  rows: Message[] = []
  private cdr = inject(ChangeDetectorRef)
  private v = createVirtualizer(this.options(), {
    render: (sync) => {
      if (this.busy) this.dirty = true
      else if (sync) this.flush()
      else this.timer ??= setTimeout(() => ((this.timer = undefined), this.flush()))
    },
  })
  private busy = false
  private dirty = false
  private attached = false
  private destroyed = false
  private timer: ReturnType<typeof setTimeout> | undefined
  private registered = new Map<Key, Element>()

  private options(): VirtualizerOptions {
    const items = this.items
    return { count: items.length, getKey: (i) => items[i]!.id, align: 'end' }
  }

  private flush(): void {
    if (this.destroyed) return
    this.busy = true
    do {
      this.dirty = false
      const plan = this.v.plan(this.options())
      this.rows = this.items.slice(plan.start, plan.end + 1)
      this.cdr.detectChanges() // the DOM shows the plan now
      if (!this.attached) {
        const [element, list, content] = [this.scroller, this.list, this.content].map((r) => r.nativeElement)
        this.v.attach(elementScroller({ element, list, content }))
        this.attached = true
      }
      this.register(plan)
      this.v.commit(plan)
    } while (this.dirty)
    this.busy = false
  }

  /** Pairs rows with plan keys by `data-key`, never by position, as the Solid example does. */
  private register(plan: Plan): void {
    const keys = new Map<string, Key>()
    for (let i = plan.start; i <= plan.end; i++) {
      const key = plan.options.getKey(i)
      keys.set(String(key), key)
    }
    const seen = new Set<Key>()
    for (const el of this.list.nativeElement.children) {
      const key = keys.get(el.getAttribute('data-key')!)
      if (key === undefined) continue
      seen.add(key)
      if (this.registered.get(key) !== el) {
        this.registered.set(key, el)
        this.v.measureElement(el, key)
      }
    }
    this.registered.forEach((_, key) => seen.has(key) || (this.registered.delete(key), this.v.measureElement(null, key)))
  }

  ngAfterViewInit(): void { this.flush() }
  ngOnChanges(): void { if (this.attached) queueMicrotask(() => this.flush()) }
  ngOnDestroy(): void {
    this.destroyed = true
    clearTimeout(this.timer)
    this.v.destroy()
  }
}
```

Run the engine's work outside the Angular zone (`NgZone.runOutsideAngular` around `attach`) if
its scroll listeners trigger too much change detection.

## Lit (untested)

::: warning Untested
No example or scenario covers Lit. This is a sketch of the wiring.
:::

Lit renders in a microtask. Plan in `willUpdate()`, and register the rows and commit in
`updated()`, which runs after the DOM update and before paint. If rows are themselves Lit
elements, they render in their own update cycles, after the parent's `updated()`: wait for them
with `await this.updateComplete` (and the rows' `updateComplete`) before you commit, or their
measured size is wrong. For `host.render(true)`, call `this.requestUpdate()` and then
`this.performUpdate()` to render synchronously, unless a commit is running (then only
`requestUpdate()`). For `host.render(false)` from a resize callback, call `requestUpdate()` in a
`setTimeout`.

## Footguns

- **Asynchronous rendering causes silent jumps.** If the DOM is not updated and committed before
  the browser paints, the user sees one frame with the content in the wrong place. There is no
  error: only a jump. Commit in the same task as the DOM update, and never in
  `requestAnimationFrame`.
- **Keys must be unique and stable.** The anchor is a key. A key that changes for the same item
  (an array index, a random id per render) loses the anchor on every change. Duplicate keys are not
  supported.
- **`getKey` must describe the list that was planned.** Capture the items array in the options
  object (`const items = props.items; getKey: (i) => items[i].id`), and never read a variable that
  a later change reassigns or an array that you mutate.
- **Keep row nodes by key.** Recreating every row on each render forces new measurements and
  re-renders everything on a prepend. A row node must also never move to another key.
- **Do not write the scroll offset.** Use `scrollToKey`, `scrollToIndex` and `scrollToEdge`. They
  are safe from any context and position the list before the next paint.
- **Do not render inside a `ResizeObserver` callback.** Defer resize-driven renders to a new task.
- **Do not plan or commit from engine callbacks.** Defer state changes made there when your
  framework renders synchronously.
- **Before the first commit, the engine knows no keys.** `scrollToKey` returns `false` and
  `indexOf` returns `-1` until then. Restore a position with `initialSnapshot` instead.
