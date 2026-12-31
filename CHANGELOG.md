# Changelog

This project follows [Semantic Versioning](https://semver.org).

## 2.3.0

A second pass over every item's design, motion and behaviour. No prop was removed or renamed; some defaults behave differently.

- New agent components: communication network, dependency graph, execution replay, memory explorer, workflow builder, workspace activity, approval workflow, context compaction, multi-agent task board, parallel execution timeline, recovery and retry flow, token budget forecast and tool call inspector. The agent blocks gained working stop, resume, retry, compare and approve controls. All of them are simulated in the browser.
- Filter Toolbar is rebuilt: reorder chips by dragging or with Alt and the arrow keys (`onReorder`), animated menus and count, and a bottom drawer on phones.
- Charts morph between data sets, keep bars and points in place across range changes and can show an error state with retry.
- Many inputs gained `disabled`, `readOnly` or `error`. `SearchField` gained `hideLabel`, `ModelPicker` gained `showSample`, and `AgentRunState.status` gained `paused`.
- New landing page at the root of the docs site. The library overview moved to `#/overview`.
- Text fields have a darker edge for 3:1 contrast.
- Fixed: old and new text overlapping during transitions, menus showing the page through while opening, lost keyboard focus, clipped focus rings and small touch targets.

Behaviour changes to check when updating:

- `Slider` shows the drag bubble by default only when `showValue` is false.
- `UploadQueue` rejects dropped files that do not match `accept`.
- `FilterToolbar` shows each chip's operator, applies `maxVisible` on phones, wraps chips instead of scrolling them, and aligns the add filter panel to the start.
- `FormField` over `maxLength` replaces the hint with how far to shorten the value.
- `AnimatedCounter` shows the real number at rest and skips the roll when it is only partly in view on load.

## 2.2.0

A calmer visual identity. Props and behaviour are unchanged; sizes and tokens are not.

- Near-monochrome surfaces, see-through hairline borders, softer layered shadows and a quieter pine accent, tuned separately for light and dark.
- Frosted glass on things that float: menus, popovers, palettes, toasts, chart tooltips, dialogs and sheets. Surfaces stay solid where backdrop filtering is missing or reduced transparency is on.
- Content now comes into focus as it enters and softens as it leaves. Reduced motion drops the blur. Changing appearance or accent crossfades the page.
- Controls are more compact: the default height is 36px (was 40px) and large is 44px (was 48px). Comfortable density is 44px (was 48px). Touch screens keep 44px targets.
- Radius steps `lg` to `4xl` are larger. Chips, tags and badges use the new `--chip-radius`; `Badge` is a softened rectangle unless `pill` is set.
- New tokens: `--material-frosted`, `--material-floating` and their filters, `--atmosphere-dots`, `--control-height-xl`, `--weight-semibold` for titles, `spring.precise` and `spring.soft`.
- Fixed: `streaming-chart` threw when switched to its empty state, the date picker wrapped its header, the live presence name tag ran off narrow screens, and record table bulk actions lost their names on phones.
- Fixed: narrowing a window could leave a horizontal scrollbar, from a status chip whose label was changing or from a list highlight that had faded out.

## 2.1.1

- The docs AI section now lists every agent and AI item, including those filed under data display, charts, inputs and special.
- Docs search accepts Arc's names. "Agent status" finds Agent Pill and "Tool call" finds Tool Step.

## 2.1.0

- Design Sync Card, Product Showcase Card and Weather Forecast Card expand in place. Try a calendar download, sample cart or temperature switch from the expanded views.
- Expandable Screen turns a call to action into a full-width inline panel. Its sample waitlist checks entries locally and preserves the draft when closed.
- Expandable Card accepts summary artwork and extra details. The docs preview grows with the cards so the page handles scrolling.

## 2.0.0

- Filter Toolbar supports searchable single and multiple choices, text search and calendar dates. Select a chip to edit it. Use `FilterChip.values` for option keys and `FilterChip.date` for a local calendar day.
- Filter Builder supports any-of and none-of conditions, searchable choices and calendar dates. Record Table and Model Spec use the shared dropdown.
- Sidebar and Sidebar Shell include eight sample workspaces. The library reader keeps search visible while navigating long sections.
- Selection indicators stretch vertically in stacked navigation. Menus, drawers and sidebars share animated scrollbars and respect reduced motion.

UI and UX overhaul.

- Every catalogue item was reviewed and most were redesigned: one calm surface per item instead of tinted head and footer bands and hairline grids, larger type and headline values, designed loading, success, error and empty states, and layouts that hold at 320px. Several were rebuilt in a different form to match their job (`ModelPicker` is one pill with a menu, `TimezonePlanner` a dial, `AccountClusters` a zoomable map).
- New: 15 application screens in `src/blocks/screens` (team directory, project board, invoice studio, metrics dashboard, support conversation, inbox triage, week and month calendar, Gantt timeline, kanban board, CRM contacts, product listing, help center, market terminal, docs site), the `AlertRules` block and the `AgentHandoffs` component.
- `AppShell` gained a workspace switcher, search, tabs, a detail panel, full height and flush layouts, nested pages and breadcrumbs. Templates were recomposed on the new blocks, with a `site` layout for marketing, docs and portfolio starters.
- Sample data is plain product data throughout. Sample defaults, some ids and some default titles changed; pass your own values if you relied on them.
- Behaviour changes: `autoPlay` now defaults to `false` on `CallInsights`, `LeadScoring`, `SeatManager` and `InlineTranslate`; `SiteMenu` is a top header by default (`placement="bottom"` restores the dock); `ReadingOutline` is vertical; `ZoomLens` hides its controls by default.
- A section with its own `data-theme` now takes the right shade of the accent. Card head bands are lighter and the preview background has no dot grid.

Preview polish.

- `CandlestickChart`, `StackedBarChart`, `TimelineChart` and `WaterfallChart` ship a demo of their own, so their previews sit in a named report panel. The empty state and filter toolbar previews sit in a panel with sample content.
- Fixed phone-width layouts in `DiffReview` (one column), `DeliveryTracker`, `WalletOverview`, `CustomerLogos`, `ActivityHeatmap`, the `RecordTable` search field and the `WorkspaceSwitcher` shortcut column. Templates show their own contact, user and product data.
- Thirty-odd component previews are composed scenes with real sample content instead of a control on an empty canvas or grey placeholder blocks, and previews arrive with a short settle (none under reduced motion). `Kanban` and `VirtualList` ship a demo of their own.
- Fixed rows that ran together with bullets in the alert, progress, popover and context menu previews, keys overlapping on the phone-width virtual keyboard, loader dots overlapping their labels in compact density, clipped text in `SaveStatus` after web fonts load, tab labels that no longer hid in a narrow `Quickstart`, and low contrast or missing visible text in accessible names in five previews.
- `ScrollStatement` words rise 4px as they light instead of rising 10px and tilting.
- `ui-visual-review` has `scripts/check-classes.mjs`, which finds CSS module classes written on markup but never defined.

Consistent layout.

- Spacing follows one 4-point scale (2, 4, 8, 12, 16, 24, 32, 48, 64). Default and large control heights are 40px and 48px, buttons have 24px side padding, and card and dialog padding goes from 16px on phones to 24px on wide screens.
- Blocks and the docs site use the library's own buttons, fields, tabs, tables and other controls in place of native elements. Some blocks now show visible field labels, and some radio groups are now segmented controls or cards.
- Fixed clipped, wrapping and overflowing layouts, and surfaces with two filled primary buttons.

Design system overhaul.

- Tokens are now three tiers: primitive ramps, semantic meaning per theme, and component tokens. New cool neutral ramp, layered elevation (`--shadow-control`, `--shadow-pressed`, `--shadow-accent`, `--shadow-modal`), `--ring`, `--highlight`, `--surface-selected` and motion tokens for delay, distance and scale. See `DESIGN.md`.
- Density modes are `compact`, `default` and `comfortable`. `default` is the new default and `spacious` is renamed to `comfortable` (a saved preference is migrated). Each density block can be nested.
- The default accent is now `pine`, shared by vendored and original items.
- Motion: `ElasticIndicator` and `GlideHighlight`, and new presets `reveal`, `swap`, `dialog`, `popover` and `cascade`.
- Components and blocks are redesigned: a shared field recipe, lit and pressed control surfaces, richer menus and dialogs, one chart family, and new micro-features. Existing props still work; new ones are optional.
- Behaviour changes: `ActionButton` shows "Try again" after a failure, `GooeyMenu` unmounts its menu when closed, clicking a point on a core chart pins it, `DataGrid` row height follows page density, and new controls show by default on `Kanban`, `VirtualList` and `TreeView`.
- Agent skills: the `ui-system` master picks subskills, every item has a generated reference, and new skills verify tokens, reuse and motion. Visual, responsive and accessibility skills ship runnable scripts. The CLI and registry install all skill files.
- `scripts/vendor-arc.mjs` now needs `--overwrite-local-design`.

Earlier unreleased changes:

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
