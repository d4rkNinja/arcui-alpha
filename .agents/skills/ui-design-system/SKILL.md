---
name: ui-design-system
description: The token system, surfaces, density and visual rules of @ui-system. Use when styling anything, choosing a colour, size, radius, shadow or spacing, theming, changing density, or reviewing whether something looks like part of the system. Loaded by ui-system.
---

# Design system

The system is calm when idle and delightful when used: a near-monochrome ground, one quiet accent, surfaces that are raised or sunken on purpose, satin glass on what floats, and marks that travel instead of blinking from place to place.

## One source, three tiers

`design-system/tokens/tokens.ts` is the only place values live. `tokens.css` is generated from it (`ui-system tokens`, or `npm run tokens` in the library repository). Never edit the CSS.

| Tier | Purpose | Examples | Use it |
| --- | --- | --- | --- |
| Primitive | raw ramps and scales | `neutral`, `--unit` | in the token file; `--unit` also for fixed geometry |
| Semantic | meaning per theme | `--surface`, `--text-muted`, `--ring`, `--accent`, `--shadow-floating` | everywhere |
| Component | what a part is made of | `--field-height`, `--menu-item-height`, `--card-pad` | components and blocks |

## Which token

| Need | Token |
| --- | --- |
| Page, card, floating layer | `--background`, `--surface`, `--surface-raised` |
| Sunken track, tinted band | `--surface-muted`, `--surface-sunken`, `--frame-head` |
| Selected pill inside a track | `--surface-selected` |
| Text | `--foreground`, `--text-secondary`, `--text-muted` |
| Edges | `--ring` (see-through, any background), `--ring-strong`, `--border`, `--border-strong`, `--field-border` |
| Hover and press washes | `--highlight`, `--highlight-strong` |
| Accent | `--accent`, `--accent-hover`, `--accent-strong`, `--accent-soft`, `--accent-line`, `--accent-foreground`, `--link-accent` |
| Status | `--success`, `--warning`, `--danger`, `--info`; tinted with `color-mix(in oklab, var(--danger) var(--v2-tint), var(--surface))` |
| Elevation | `--shadow-control`, `--shadow-control-hover`, `--shadow-pressed`, `--shadow-accent`, `--shadow-resting`, `--shadow-raised`, `--shadow-floating`, `--shadow-modal` |
| Glass | `--material-floating` + `--material-floating-filter` (menus, popovers, toolbars, tooltips of charts), `--material-frosted` + `--material-frosted-filter` (dialogs, sheets, sticky bars) |
| Radius | `--radius-control`, `--radius-panel`, `--radius-surface`, `--chip-radius`, `--radius-pill`, `--indicator-radius`, `--menu-item-radius`; `--radius-xs…4xl` for details |
| Space | `--space-0-5` (2px) to `--space-24` (64px at default) |
| Control heights | `--control-height-xs|sm|md|lg|xl`, or the component token |
| Component sizes | `--button-height`, `--field-height`, `--tab-height`, `--menu-item-height`, `--nav-item-height`, `--row-height`, `--table-row-height`, `--table-head-height`, `--card-pad`, `--dialog-pad`, `--chip-height`, `--avatar-size`, `--check-size`, `--switch-width/height`, `--slider-track/thumb` |
| Lines | `--border-width`, `--border-width-medium|thick|heavy` |
| Type | `--text-3xs…5xl`, `--weight-regular|medium|semibold` (semibold for page titles and display only), `--leading-*`, `--tracking-*`, `--font-body|display|mono`, or the `.v2-*` classes |
| Icons | `--icon-xs…xl` in CSS, `iconSize.xs…xl` in TSX |
| Layers | `--z-raised, sticky, header, dropdown, overlay, modal, toast, tooltip` |
| Fixed geometry | `calc(var(--unit) * n)` for artwork, plots and column widths only |

## Surfaces

| Role | Recipe |
| --- | --- |
| Raised control | `--surface`, 1px `--ring`, `--shadow-control`; hover `--shadow-control-hover`; pressed `--shadow-pressed` |
| Accent control | `--accent`, `--shadow-accent`; hover `--accent-hover` |
| Sunken track | `--surface-muted`, `box-shadow: inset 0 0 0 var(--border-width) var(--ring)` |
| Card | `--surface`, `--shadow-resting` or `--border`, `--radius-panel`, `--card-pad` |
| Menu, popover | floating glass, `--shadow-floating`, `--radius-panel`, `--menu-pad` |
| Dialog | frosted glass, `--shadow-modal`, `--radius-surface`, actions in the padding with no tinted footer |

Permanent content stays solid. Glass is only for surfaces that float over it.

Nested radii are concentric: the inner radius is the outer radius minus the padding between them.

### Field recipe

Everything a person types or picks into wears this, so fields are recognisable at a glance. Prefer the components (`input`, `textarea`, `select`, `combobox`) over copying it.

```css
border: var(--border-width) solid var(--field-border);
border-radius: var(--radius-control);
background: var(--focus-edge) / 0% var(--border-width-thick), var(--field-bg);
box-shadow: var(--field-shadow);
transition: border-color var(--duration-fast) var(--ease-standard), background-size var(--duration-considered) var(--ease-enter);
/* :hover */  border-color: var(--field-border-hover);
/* :focus */  border-color: var(--accent-line); background-size: 100% var(--border-width-thick);
/* invalid */ border-color: var(--danger); background: linear-gradient(var(--danger), var(--danger)) no-repeat center bottom / 100% var(--border-width-thick), var(--field-bg);
```

## Density

`compact`, `default` and `comfortable`. Set it on the app (`<ThemeProvider initial={{ density: 'compact' }}>`, or `data-density` on `<html>`) or on any subtree, such as a data panel inside a roomy page.

| | compact | default | comfortable |
| --- | --- | --- | --- |
| Controls xs / sm / md / lg | 24 / 28 / 32 / 36 | 28 / 32 / 36 / 44 | 32 / 36 / 44 / 48 |
| Table row | 32 | 40 | 48 |
| Card padding | 16 | 24 | 24 |

- Compact shortens controls and rows and tightens large gaps. Type and small gaps stay, so it is dense without being cramped.
- Never hard-code a height to "fix" compact. Use the component token and it follows.
- Touch screens get 44px targets in every density automatically.

## Themes and brands

`accent`: `pine` (default), `blue`, `neutral`, `violet`, `green`, `amber`, `orange`, `coral`, `rose`. `brand`: `default`, `sharp`, `soft`, `editorial`. Add a brand by adding token overrides to `brands` in `tokens.ts`; do not override component CSS.

## Composition

- One page container, one `h1`, one primary action per surface. Secondary actions use `soft`, `secondary` or `ghost`.
- Group with space first, hairlines second, cards last. No card inside a card inside a card.
- Align numbers right with tabular figures. Keep labels in sentence case.

## Anti-patterns

- Literal values, or a new CSS variable that only renames a literal.
- `--unit` for the height of something a person clicks.
- A second accent colour, decorative gradients or glows, coloured shadows.
- Eyebrow labels above headings, icons in circles as decoration, three identical feature cards.
- Restyling a component's internals from outside. Change a token or add a variant.
- Weights other than 400 and 500 outside page titles, or em dashes in product copy.

Check with `ui-verify-tokens`, then look at the result (`ui-visual-review`).
