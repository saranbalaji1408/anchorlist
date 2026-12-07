---
title: Side-by-side demo (anchorlist vs TanStack Virtual vs react-virtuoso vs a plain list)
description: Run the same chat, feed and log viewer actions in anchorlist, @tanstack/react-virtual, react-virtuoso and a plain DOM list, and watch anchor drift, DOM nodes, renders and frame time measured live in your browser.
---

# Side-by-side demo

The same items, row content and scripted actions in four lists: anchorlist,
@tanstack/react-virtual 3.14.14, react-virtuoso 4.18.16 and a plain DOM list with no virtualization.
Press **Play** to run a scenario on every list, or run its steps one at a time and scroll the lists
yourself. Each pane shows, for the last action:

- **drift px**: how far the row being read moved (or, for a jump or a send, how far the list ended from
  where it should be), read once per painted frame;
- **DOM nodes** inside the scroll container;
- **renders** of row content during the action;
- **worst frame ms** during the action.

The numbers are this run's, in this browser. The repeatable cross-browser numbers are in the
[chat benchmark](./benchmark), which uses the same list configurations.

<p><a href="/anchorlist/demo/" target="_blank" rel="noopener">Open the demo full screen</a></p>

<iframe src="/anchorlist/demo/" title="anchorlist side-by-side demo" loading="lazy" style="width: 100%; height: 1100px; border: 1px solid var(--vp-c-divider); border-radius: 8px;"></iframe>

## Scenarios

- **Chat**: load older history while reading near the top, pictures that load late above the message
  being read, replies arriving while scrolled up, jumping to a replied message that was never rendered,
  and sending a message from a scrolled-up position.
- **Feed**: a "12 new posts" insert at the top, media cards resizing around the post being read, and
  opening a post then going back (each library restores with its own snapshot API).
- **Log viewer**: a fast tail (25 lines per frame), expanding stack traces above the viewport, and
  scrolling up while lines keep arriving.
- **Mobile momentum**: manual. Open the demo on a phone, fling a list, and trigger a prepend or a
  picture load that lands two seconds later, during the glide.

## Fairness

Each competitor is configured as its own docs show; every pane links to its source, which lists the
options used, the ones left out and why. react-virtuoso's VirtuosoMessageList is a separate,
commercially licensed package and is not included. The source is in
[`examples/compare`](https://github.com/saranbalaji1408/anchorlist/tree/main/examples/compare).
