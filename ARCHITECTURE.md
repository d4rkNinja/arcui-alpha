# Architecture

## Layers

```text
design-system/tokens  ->  design-system/motion  ->  components  ->  blocks  ->  templates
        |                        |                      ^
        +-> themes (ThemeProvider)                      +-- components/kit, components/charts/core
```

Dependencies only point left. `scripts/build-registry.mjs` fails on a circular registry dependency or an unresolved import.

| Path | Contents |
| --- | --- |
| `src/design-system/tokens` | `tokens.ts` (the source), `build-css.ts`, generated `tokens.css` |
| `src/design-system/typography` | text style classes and status badges |
| `src/design-system/motion` | motion constants derived from tokens, and named presets |
| `src/design-system/themes` | `ThemeProvider`: appearance, accent, density, brand, reduced motion |
| `src/components/<category>/<name>` | atomic and composed components |
| `src/components/kit` | layout and status primitives shared by original items |
| `src/components/charts/core` | scales, legend, tooltip, sync, the cartesian engine |
| `src/blocks/<domain>` | working feature sections; `src/blocks/screens` holds complete application views built on `AppShell` |
| `src/templates` | application starters |
| `src/hooks`, `src/utilities` | shared hooks and helpers |
| `src/examples` | demos and the discovered catalogue |
| `src/registry` | vendored manifest, Pro use case mapping, guidance, use cases, inventory |
| `src/documentation` | the docs and playground site |
| `cli` | `init`, `add`, `list` and the registry builder |

## Decisions

- **One token file in TypeScript.** CSS variables are generated from it and motion imports it, so there is no second copy. A test fails if `tokens.css` is stale.
- **Vendored Arc items keep their API.** Props were only added, never renamed. Their styling, motion and several compositions have since been redesigned here, so `scripts/vendor-arc.mjs` refuses to run without `--overwrite-local-design`.
- **Three token tiers.** Primitive ramps, semantic meaning per theme, and component tokens that density overrides. See [DESIGN.md](DESIGN.md).
- **Two travelling marks.** `ElasticIndicator` follows selection and `GlideHighlight` follows attention. Both are single positioned children, so lists need no restructuring.
- **Agent skills are plain files.** Markdown and Node scripts under `.agents/skills`, mirrored to `.claude/skills`. One reference per item is generated from source by `npm run skills`.
- **Registry files mirror `src/`.** Everything installs under `components/ui-system/`, so relative imports need no path aliases.
- **Inline styles for one off layout in original items.** They reference token variables; `npm run check:tokens` rejects raw values.
- **Hash routing** keeps the docs deployable to any static host.

## Verification

| Command | What it proves |
| --- | --- |
| `npm run typecheck` | strict TypeScript |
| `npm test` | every item renders without console errors; behaviour, registry and CLI tests |
| `npm run test:e2e` | browser sweep (five widths, axe light and dark, reduced motion), interaction run, variant views, behaviour, visual regression |
| `npm run test:install` | install into clean Vite projects with this CLI and with shadcn |
| `npm run check:tokens`, `npm run audit:licenses`, `npm run inventory` | compliance and coverage |
| `npm run skills` | regenerates the catalogue skills from `src/registry/use-cases.json`; a test fails if they are stale |
