# Solid example (core only)

A Solid list on `@anchorlist/core` alone, with no adapter package. `src/createAnchorList.ts` is the
binding, written against the [headless guide](../../docs/guide/headless.md). `src/driver.ts`
exposes the scenario driver, so the shared prepend, resize and `scrollToKey` scenarios run against
it as the `*-solid` Playwright projects (served at `/solid/`).

It covers vertical lists in a scroll container: no window, horizontal, lanes, sticky or server
rendering.

```sh
pnpm -C examples/solid dev
```
