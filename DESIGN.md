# Design language

The system is calm when idle and delightful when used: a near-monochrome ground, one quiet accent, surfaces that are raised or
sunken on purpose, satin glass on the things that float, and marks that travel instead of blinking from place to place. Every
rule below is backed by a token in `src/design-system/tokens/tokens.ts`.

## Tokens: three tiers

| Tier | Where | Examples | Who may use it |
| --- | --- | --- | --- |
| Primitive | `neutral`, raw scales | `--neutral-500`, `--unit` | token file only (`--unit` for fixed geometry) |
| Semantic | `color`, `aliases`, `accentDerived` | `--surface`, `--surface-muted`, `--surface-selected`, `--text-muted`, `--ring`, `--highlight`, `--accent`, `--accent-soft`, `--accent-line`, `--danger`, `--shadow-*` | everything |
| Component | `component` | `--field-height`, `--menu-item-height`, `--table-row-height`, `--card-pad`, `--dialog-pad`, `--tab-height`, `--indicator-radius` | components and blocks |

- Anything a person operates takes its height from a component or `--control-height-*` token, never from `--unit`.
- Fixed geometry (artwork, plot areas, column widths) is `calc(var(--unit) * n)`.
- Lines: `--border-width` with `--ring`, `--border`, `--border-subtle`, `--border-strong` and `--field-border`. All are see-through
  inks, so they hold on any surface. Never use one as an opaque fill or a cutout ring; use a surface token.
- Chips, tags and badges take `--chip-radius`. Full pills are for things that are round by nature.
- Weights are 400 and 500. `--weight-semibold` is for page titles and display type only.
- Inter carries both interface and display text. Set `--font-inter` for a project face. An explicit `--font-geist` still overrides the display face. Use `--font-mono` for code and tabular figures for changing values.
- For short status labels, use `--success-text`, `--warning-text` or `--danger-text`. Reserve the unmodified semantic colour for marks and feedback.
- Icon sizes: `iconSize.xs|sm|md|lg|xl` in TSX, `--icon-*` in CSS.
- `npm run check:tokens` rejects literals. `token-ok: reason` marks data or artwork.

## Surfaces and elevation

| Role | Treatment |
| --- | --- |
| Raised control (button, chip, stepper key) | `--surface`, 1px `--ring`, `--shadow-control`; hover `--shadow-control-hover`; pressed `--shadow-pressed` |
| Accent control | `--accent`, `--shadow-accent`; hover `--accent-hover`; pressed `--accent-strong` |
| Field (anything you type or pick into) | the field recipe below |
| Sunken track (tabs, segments, toolbar groups) | `--surface-muted` with `--track-shadow`. The moving selection uses `--surface-selected` with `--selection-shadow` |
| Card | `--surface`, `--card-edge`, `--card-shadow`, `--radius-panel`, `--card-pad` |
| Menu, popover | floating glass, `--shadow-floating`, `--radius-panel`, `--menu-pad` |
| Dialog, sheet | frosted glass, `--shadow-modal`, `--radius-surface`, actions in the padding with no tinted footer |

Nested radii are concentric: inner = outer minus the padding between them.

## Glass

Permanent content is solid. Glass is for what floats over it, and it should be noticed late.

| Level | Tokens | Used by |
| --- | --- | --- |
| Frosted | `--material-frosted`, `--material-frosted-filter` | dialogs, sheets, drawers, sticky headers |
| Floating | `--material-floating`, `--material-floating-filter` | menus, popovers, hover cards, palettes, toasts, floating toolbars, chart tooltips |

Always set the pair, with `-webkit-backdrop-filter`. Both resolve to a solid surface where backdrop filtering is missing or
the person asks for reduced transparency. An ancestor with a `filter` or an opacity below 1 stops a child's glass from seeing
the page, so clear filters once an entrance has settled.

Use `--material-scrim-filter` on the backdrop behind a modal. Reduced transparency turns off diffusion on both the backdrop
and the panel. Test that preference independently of reduced motion. A floating panel must remain readable in either setting.

### Field recipe

```css
border: var(--border-width) solid var(--field-border);
border-radius: var(--radius-control);
background: var(--focus-edge) / 0% var(--border-width-thick), var(--field-bg);
box-shadow: var(--field-shadow);
transition: border-color var(--duration-fast) var(--ease-standard), background-size var(--duration-considered) var(--ease-enter);
/* hover */ border-color: var(--field-border-hover);
/* focus */ border-color: var(--accent-line); background-size: 100% var(--border-width-thick);
/* invalid */ border-color: var(--danger); background: linear-gradient(var(--danger), var(--danger)) no-repeat center bottom / 100% var(--border-width-thick), var(--field-bg);
```

## Density

`compact`, `default`, `comfortable`, set with `data-density` on `<html>` or any subtree. Compact shortens controls and rows and
tightens large gaps; type size and small gaps stay, so nothing gets cramped. Touch screens get 44px targets in every density.

## Motion

| Change | Use |
| --- | --- |
| Press | `--press-scale` or `press` preset |
| Selection moves (tabs, segments, nav, pagination, steps) | `<ElasticIndicator selector="…" />` |
| Attention moves (menu, listbox, command list, nav rows) | `<GlideHighlight />` (with `hover="…"` for plain lists) |
| A value replaces another | `swap(direction)`; numbers use `AnimatedCounter` |
| A surface opens | `popover(side)`, `dialog`, `sheet(side)` |
| A Radix menu changes state | `--transition-popover` and `--transition-popover-exit` with the trigger origin. Match the presence animation to `--duration-exit` so the menu can reverse mid-transition |
| Content appears | `enter`, `reveal`, `list` + `item`, `cascade(index)` |
| A custom focus pull | `defocus(px)` with `transitionEnd: { filter: 'none' }`; CSS `--blur-enter`, `--blur-exit` |
| Outcome | `success`, `shake`, a drawn check (`draw`) |
| CSS only | `--transition-colors`, `--transition-control`, `--transition-surface`, `--duration-*`, `--ease-*`, `--delay-*`, `--distance-*` |

The signature is a focus pull: things arrive soft, a few pixels low and barely small, sharpen as they settle, and leave by
losing focus. Very frequent actions, long lists and large moving areas get no blur.

Rules: every animation has a purpose; transform, opacity and `translate`/`scale` (height only to expand or collapse); springs for
anything that can be interrupted; nothing on keyboard shortcuts; exit faster than entrance; no `transition: all`; no `scale(0)`;
reduced motion has a branch; never delay the person's next action.

## Signatures that make it this system

1. Lit edges on raised controls, shallow wells on fields.
2. The focus edge that draws from the centre of a field.
3. The elastic pill and the gliding highlight.
4. Drawn ticks, rolling digits, buttons that report their own outcome.
5. One calm surface per thing: a title with a quiet description, space to group, one primary action. No tinted head or
   footer bands, no hairline grids that cut a card into cells, no decorative icon tiles.

No decorative glows or eyebrow labels. Atmosphere is limited to `--atmosphere-dots` and `--atmosphere-light`, on empty ground,
faded at the edges. Sentence case.
