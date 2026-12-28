# Demo composition standard

Every item preview on the docs site is a *designed scene*, not a control floating in a void. This file is the standard. Two reference exemplars already merged:

- `ButtonDemo` in `src/examples/arc-demos.tsx` — an action in context: a `Window` titled "Weekly revenue report" with a meta line, placeholder `Lines`, and a `Foot` row where the primary button (with its loading/success status morph), a soft secondary, a ghost link and an icon button play their natural hierarchy.
- `DialogDemo` in `src/examples/demo-overlays.tsx` — an overlay on a `MockPage`: the trigger sits where the page action would live; opening it layers the dialog over the app fragment.

## The bar

1. **A scene, not a specimen.** The component appears inside a believable fragment of a product: a report card, a settings panel, a toolbar, an inbox row, a checkout summary. Surrounding furniture (titles, meta rows, placeholder lines, realistic sample data) is what makes the component read as designed.
2. **The component stays the star.** Furniture is quiet. One focal composition per demo. No decorative gradients, glows, or emoji.
3. **Signature motion is reachable.** If the component morphs, swaps, lifts or springs, the demo makes that happen through real interaction (click, type, toggle) — not through an auto-playing loop. Never auto-open overlays on mount (they portal and would escape the cropped live thumbnails on listing pages).
4. **Honest sample data.** Labels say "Sample …" when behaviour is simulated. Never invent success claims.
5. **Controls for variants.** When an item has meaningful modes, a small `SegmentedControl` or control row switches them, like `ConfirmMorphDemo` does.
6. **Responsive.** Check 320 px and wide. Scenes shrink gracefully; nothing clips or overflows.

## Helpers available (`src/examples/stage.tsx`)

`Center` (centred column, children keep own width), `Column` (children fill width), `Surface` (white card), `Row`, `Title` (with detail), `Muted` (sample-data note), `Lines` (placeholder text lines), `Photo`, `Foot` (card footer action row; children with `data-push` sit at the far end), `Meta` (small caption line with icon), `Window` (app-fragment frame with title bar). Widths: `sm`/`md`/`lg`/`xl`. Overlay demos also have `MockPage` in `demo-overlays.tsx`.

If you need new scene furniture, add it to *your own* css module — never edit `stage.tsx`, `stage.module.css` or any file you do not own.

## Hard rules (verified by automation — do not violate)

- **Tokens only.** No literal colours, px/rem spacing, radii, shadows, font sizes, durations or easings in css. Use `var(--…)` tokens. `calc()` with tokens is fine. `npm run check:tokens` must pass with 0 violations.
- **Motion:** use presets from `src/design-system/motion/presets.ts` and token durations. No `transition: all`, no `scale(0)`, transform+opacity only.
- **Typescript strict.** `npm run typecheck` must pass.
- Semantic HTML, keyboard reachable, visible focus. Icons from lucide with `size={iconSize.sm|md}` and `aria-hidden`.
- First render deterministic: no `Math.random()` in markup.

## Verification loop (do this, in order, before finishing)

1. `npm run typecheck` — must pass.
2. `npm run check:tokens` — must pass with 0 violations.
3. Screenshot your demos: `node scripts/survey.mjs <name1> <name2> …` writes `evidence/shots/survey/<name>-light-default.png` (uses the dev server on port 5173, already running). Also capture `--theme dark` for a few representative ones and `--width 375` for narrowness.
4. **Open the PNG files with the read tool and look at them.** Judge each scene against the bar above. Iterate until every demo reads as a designed fragment. This self-review step is not optional.

## Wave 2 addition — original components

Original items (not vendored from Arc) render their own exports. The docs look for `<Name>Demo` in the item module and fall back to the bare component with default props. You may define the demo in a sibling `<item>-demo.tsx` file (automatically excluded from the catalog) and re-export it from the item file: `export { KanbanDemo } from './kanban-demo'`.

Internals polish bar for the component itself:
- Hover, press, focus-visible, disabled and loading states all present and deliberate.
- Spacing aligned to the token scale; icons optically aligned with text; radii nested correctly (inner radius smaller than outer).
- Motion uses presets/tokens: transform+opacity, interruptible, with a reduced-motion branch.
- No dead visual weight: no unexplained empty areas inside the component, no clipped text, no overflow at 320 px or in compact density.
- Dark mode is a first-class rendering, not an inverted afterthought.
