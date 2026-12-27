# Changelog

This project follows [Semantic Versioning](https://semver.org).

## Unreleased

- Removed the screens layer: every application screen, `screen-kit` and the Screens docs section. Use a template or compose blocks. 15 Arc Pro use cases that only a screen covered now have no alternative here.
- Every component and block, vendored Arc files included, now takes spacing, radius, type, line height, layering, colour and timing from the tokens. `check:tokens` rejects literals in all of `src`; a value that is data or artwork is marked `token-ok: <reason>`. Line heights snap to a scale, so some cards are a few pixels taller or shorter. Spacing and type now follow the density setting.
- New tokens: more space, radius and type steps, line heights, `--line-*`, `--loop-*`, `--static-black`, `--static-white`, `--syntax-*`, `--font-emoji`, and the `morph`, `landing`, `tether` and `jelly` motion values.
- New skills `ui-catalog-components` and `ui-catalog-blocks` say when to use each item and what to pick instead. `npm run skills` generates them.
- Fixed the browser sweep in 26 items: contrast, accessible names that did not match the visible text, a keyboard-unreachable scroll area, a mixed tab list and 320px overflow. Ranking race ticks and period label no longer fade through low contrast.
- Added an action system: `action-system` (declare actions once, with shortcuts, confirm and undo), `action-toolbar`, `action-menu` and `shortcut-sheet`.
- Added `unsaved-bar`, `save-status`, `connection-banner`, `undo-history`, `upload-queue`, `filter-builder` and `step-rail`.
- Added `promo-code` and the free Arc `input-group`.
- The `ui-discovery` skill now has a choose-by-job guide that maps a need to item ids.
- Rebuilt the original components and blocks against the public previews and notes, with their animations and reduced motion branches. No Pro source was used. Some still differ from the previews.
- Motion now has both Arc scales: `motionTokens` for first scale items and `motionTokensV2` for the second. Chart series colours follow the accent.
- Fixed: accessible names, contrast, narrow screen overflow, refused clipboard writes, and a confirm popover that stayed open after Escape.
- Previews sit on a centred stage instead of the top left corner.
- All 138 vendored Arc items have new interactive demos, with sample data and controls that trigger each item's motion.
- Original items: cards enter with motion, list rows cascade in, avatars are glossy orbs, and colour block placeholders are now generated artwork.
- Fixed: integration ring centre overlapping its ring, avatar group widening narrow pages, low contrast in the JSON viewer (dark) and treemap (light).
## 1.0.0

First release of the ecosystem.

- One token source (`src/design-system/tokens/tokens.ts`) with light, dark, system, eight accents, three densities, brand themes and reduced motion.
- Shared motion engine with presets for press, entrance, exit, layout, collapse, stagger, overlays, gestures, numbers, pages, charts and feedback.
- 138 free Arc items (MIT) vendored into category folders and wired to the central tokens and motion preference.
- Original components, charts, blocks, screens and starter templates covering every functional category of the reference catalog.
- shadcn compatible registry, an `init`/`add`/`list`/`tokens` CLI, a documentation site with live previews and variant views, and project skills for AI agents.
- Verified with unit and behaviour tests, a browser sweep and interaction run over every item, visual baselines, and clean installs into Vite and Next.js.
