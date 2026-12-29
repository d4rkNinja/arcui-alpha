# Design language

The system reads like a well-made instrument: cool neutrals, one accent, surfaces that are raised or sunken on purpose, and
marks that travel instead of blinking from place to place. Every rule below is backed by a token in
`src/design-system/tokens/tokens.ts`.

## Tokens: three tiers

| Tier | Where | Examples | Who may use it |
| --- | --- | --- | --- |
| Primitive | `neutral`, raw scales | `--neutral-500`, `--unit` | token file only (`--unit` for fixed geometry) |
| Semantic | `color`, `aliases`, `accentDerived` | `--surface`, `--surface-muted`, `--surface-selected`, `--text-muted`, `--ring`, `--highlight`, `--accent`, `--accent-soft`, `--accent-line`, `--danger`, `--shadow-*` | everything |
| Component | `component` | `--field-height`, `--menu-item-height`, `--table-row-height`, `--card-pad`, `--dialog-pad`, `--tab-height`, `--indicator-radius` | components and blocks |

- Anything a person operates takes its height from a component or `--control-height-*` token, never from `--unit`.
- Fixed geometry (artwork, plot areas, column widths) is `calc(var(--unit) * n)`.
- Lines: `--border-width` with `--ring` (see-through, for edges on any background), `--border` (solid dividers), `--field-border`.
- Icon sizes: `iconSize.xs|sm|md|lg|xl` in TSX, `--icon-*` in CSS.
- `npm run check:tokens` rejects literals. `token-ok: reason` marks data or artwork.

## Surfaces and elevation

| Role | Treatment |
| --- | --- |
| Raised control (button, chip, stepper key) | `--surface`, 1px `--ring`, `--shadow-control`; hover `--shadow-control-hover`; pressed `--shadow-pressed` |
| Accent control | `--accent`, `--shadow-accent`; hover `--accent-hover`; pressed `--accent-strong` |
| Field (anything you type or pick into) | the field recipe below |
| Sunken track (tabs, segments, toolbar groups) | `--surface-muted`, inset `--ring`; selected item is `--surface-selected` |
| Card | `--surface`, `--shadow-resting` or 1px `--border`, `--radius-panel`, `--card-pad` |
| Menu, popover | `--surface-raised`, `--shadow-floating`, `--radius-panel`, `--menu-pad` |
| Dialog, sheet | `--surface-raised`, `--shadow-modal`, `--radius-surface`, actions in the padding with no tinted footer |

Nested radii are concentric: inner = outer minus the padding between them.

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
| Content appears | `enter`, `reveal`, `list` + `item`, `cascade(index)` |
| Outcome | `success`, `shake`, a drawn check (`draw`) |
| CSS only | `--transition-colors`, `--transition-control`, `--transition-surface`, `--duration-*`, `--ease-*`, `--delay-*`, `--distance-*` |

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

No decorative gradients, glows or eyebrow labels. Sentence case. Weights 400 and 500.
