---
title: "Live demo: React virtual lists side by side (TanStack Virtual, react-virtuoso)"
description: "anchorlist, TanStack Virtual, react-virtuoso and a plain list run the same React chat, feed and log actions, with live scroll anchoring drift and render meters."
---

# Side-by-side demo: React virtual lists under the same actions

This demo runs the same items, row content and scripted actions in four React lists:
**anchorlist**, **@tanstack/react-virtual 3.14.14**, **react-virtuoso 4.18.16** and a **plain DOM
list** with no virtualization. Press **Play** to run a scenario on every list, or run one step at a
time and scroll the lists yourself. Each pane has meters for the last action:

- **drift px**: how far the row being read moved, read once per painted frame. For a jump or a
  send, it is how far the list ended from where it should be;
- **DOM nodes** inside the scroll container;
- **renders** of row content during the action;
- **worst frame ms** during the action.

<p><a href="/anchorlist/demo/" target="_blank" rel="noopener">Open the demo full screen</a></p>

<iframe src="/anchorlist/demo/" title="anchorlist side-by-side demo" loading="lazy" style="width: 100%; height: 1100px; border: 1px solid var(--vp-c-divider); border-radius: 8px;"></iframe>

## Chat

The list is pinned to the bottom. The steps:

- **Load older history**: while the user reads near the top, 40 older messages are prepended.
- **Pictures load late**: pictures above the message being read finish loading in three batches,
  and their rows grow.
- **Messages arrive while reading**: three replies arrive while the user is scrolled up.
- **Jump to replied message**: from the bottom, the list jumps to a message far up that was never
  rendered.
- **Send**: the user sends a message from a scrolled-up position, and the list must end at the
  bottom.

## Feed

The list is pinned to the top. The steps:

- **"12 new posts"**: 12 new posts are inserted at the top while the user reads in the middle.
- **Media cards resize**: media above and below the post being read learn their real size.
- **Open a post, then back**: the list unmounts, then remounts from the position saved with each
  library's own snapshot API.

## Log viewer

The list tails the end of a log. The steps:

- **Fast tail**: 25 lines arrive every frame for 60 frames, and the list must stay at the bottom.
- **Expand rows above**: stack traces above the viewport expand, then collapse.
- **Scroll up pauses follow**: the user scrolls up 300 px while lines keep arriving.

## Mobile momentum

iOS momentum scrolling cannot be scripted, so this one is manual. Open the demo on a phone, fling
a list, and press a button. The button triggers a prepend or a picture load two seconds later,
during the glide. Watch whether the glide stops, whether the text jumps, and whether the list snaps
when the glide ends.

## Measured results

These numbers come from the demo's own Play runs: one run each in headless Chromium and WebKit, on a
desktop machine. Drift is in px; up to 1 px is rounding, because text rows have fractional heights
while scroll offsets are whole pixels. Where a cell has one value, Chromium and WebKit agree.

| Step | anchorlist | TanStack Virtual | react-virtuoso | Plain list |
| --- | --- | --- | --- | --- |
| Chat: load older history | 0.2 | 0 | 0 | 0.1 (Chromium), 4742.9 (WebKit) |
| Chat: pictures load late | 0 | 0 | 0 | 0 (Chromium), 1104 (WebKit) |
| Chat: messages arrive while reading | 0 | 0 | 0 | 0 |
| Chat: jump to replied message | 0.5 | 0.3 | 0 | 0.5 |
| Chat: send (gap to the bottom) | 0 | 0 | 1 | 0 |
| Feed: "12 new posts" | 0 | 0 | 0 | 0.5 |
| Feed: media cards resize | 0 | 0 | 0 | 0 (Chromium), 140 (WebKit) |
| Feed: open a post, then back | 0 | 0 | 0 | 0 |
| Log: fast tail (worst gap to the bottom) | 0 | 0 | 1105 | 0 |
| Log: expand rows above | 0 | 0 | 0 | 0 (Chromium), 1192 (WebKit) |
| Log: scroll up pauses follow | 0 | 0 | 0 | 0 |

What the numbers show:

- **Drift**: on most steps, TanStack Virtual and react-virtuoso also keep the row being read still
  (0 to 1 px), as anchorlist does. react-virtuoso falls up to 1105 px behind the bottom during the
  fast tail. The plain list relies on CSS scroll anchoring, which WebKit lacks, so it drifts by
  hundreds to thousands of px there.
- **Row renders per action** (Chromium):

  | Step | anchorlist | TanStack Virtual | react-virtuoso | Plain list |
  | --- | --- | --- | --- | --- |
  | Chat: load older history | 3 | 21 | 10 | 340 |
  | Chat: pictures load late | 2 | 15 | 9 | 1020 |
  | Chat: messages arrive | 0 | 15 | 9 | 1026 |
  | Feed: "12 new posts" | 0 | 12 | 4 | 212 |
  | Log: scroll up pauses follow | 5 | 420 | 360 | 146625 |

- **DOM nodes**: anchorlist renders more nodes than the other two virtual lists, because of its
  default 400 px overscan: about 45 to 55 in the chat against 23 to 30 (TanStack Virtual) and 15 to
  22 (react-virtuoso), and about 98 to 151 in the log against 52 to 66. The plain list has 1416 in
  the chat and about 19,000 to 22,000 in the log.
- **Frame time**: about 17 ms (one frame) for every virtual list. The plain list has frames of 34 to
  117 ms in the log viewer.

Your numbers will differ by browser and device; the demo measures them live. For repeatable
cross-browser numbers with several runs per scenario, see the [chat benchmark](./benchmark), which
uses the same list configurations. For feature differences, see
[anchorlist vs TanStack Virtual](./tanstack-virtual) and
[anchorlist vs react-virtuoso](./react-virtuoso).

## How the comparison is set up

Each competitor is configured as its own docs show. Every pane links to its source, which lists the
options used, the ones left out and why. react-virtuoso's VirtuosoMessageList is a separate,
commercially licensed package, so it is not included. Steps run on one list at a time, so one list's
frame times are not slowed by the others. The source is in
[`examples/compare`](https://github.com/saranbalaji1408/anchorlist/tree/main/examples/compare).
