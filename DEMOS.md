# Demo composition standard

Every item preview on the docs site shows the component itself, large and interactive, with the least context that makes it
believable. Sample data is plain, realistic product data (projects, invoices, API keys, members), never copied from a
reference catalogue and never whimsical.

## The bar

1. **The component is the star.** Show it at a comfortable size with the least context that makes it believable. No mock app pages, no grey placeholder lines as filler, no card nested around a single control.
2. **Context only when it explains.** An overlay needs a trigger; a chart needs a title and value. Blocks and screens are already complete, so they get no extra furniture.
3. **Signature motion is reachable** through real interaction (click, type, toggle), not an auto-playing loop. Never auto-open overlays on mount.
4. **States and variants are one click away.** Use a small `SegmentedControl` or control row for loading, error, empty and other modes.
5. **Honest sample data.** Say "Sample" when behaviour is simulated. Never invent success claims.
6. **Responsive.** Check 320 px and wide. Nothing clips or overflows.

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
