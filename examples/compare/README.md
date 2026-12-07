# anchorlist side-by-side demo

The same items, row content and scripted actions in four lists: anchorlist, @tanstack/react-virtual
3.14.14, react-virtuoso 4.18.16 and a plain DOM list. Chat, feed and log viewer scenarios, each with a
**Play** button and single steps, plus a manual mobile momentum check. Every pane shows anchor drift,
DOM nodes, row renders and the worst frame of the last action, measured in the browser.

Published with the docs at `/anchorlist/demo/` (page: `docs/compare/demo.md`).

```sh
pnpm install
pnpm build                       # the demo imports the built packages
pnpm -C examples/compare dev     # http://localhost:5173/
pnpm docs:build                  # also writes the demo to docs/.vitepress/dist/demo/
```

## Layout

- `src/panes/*.tsx`: one file per library. Each file's comment lists the options used, the ones left
  out and why. These are the "config" links in the demo.
- `src/lists/`: the benchmark's chat lists and seeded data. `bench/` imports them from here
  (`@anchorlist/compare/lists`, `@anchorlist/compare/data`), so the demo and the benchmark share them.
- `src/scenarios.ts`: the scenarios and their steps. Every step builds its data once and applies it to
  every pane.
- `src/measure.ts`: how a step is scored. The drift sampler reads once per painted frame, after every
  list's ResizeObserver corrections, like the benchmark's sampler.

The smoke test is `scenarios/tests/compare.spec.ts` (Playwright projects `*-compare`).

## StackBlitz

The demo links to
`https://stackblitz.com/github/saranbalaji1408/anchorlist/tree/main/examples/compare`. That does not
run yet:

- `"anchorlist": "workspace:*"` is a pnpm workspace protocol; StackBlitz installs the folder with npm,
  which rejects it. `anchorlist` is not on npm yet either.
- `tsconfig.json` extends `../../tsconfig.base.json`, outside this folder.

Once `anchorlist@0.1.0` is published, StackBlitz needs:

1. `"anchorlist": "^0.1.0"` in `package.json`. To keep linking the local package in this workspace,
   also set `linkWorkspacePackages: true` in `pnpm-workspace.yaml`. Checked with pnpm 10.17.1: with
   the default (false), a semver range is fetched from the registry even when the workspace package
   matches it; with `true`, the matching workspace package is linked.
2. A self-contained `tsconfig.json` (copy the compiler options of `tsconfig.base.json`).
3. Nothing else: the other dependencies are on npm, and the dev server (which StackBlitz runs)
   serves at `/`.
