---
name: ui-animation
description: Apply @ui-system motion tokens, presets, elastic indicators, gliding highlights, gestures and reduced motion. Use for any movement, hover or press feedback, selection, loading, expansion, navigation or overlay. Loaded by ui-system.
---

# Motion

## Decide first

1. Should it move at all? Not for keyboard shortcuts or things done hundreds of times a day.
2. What is it for? Feedback, orientation, continuity, or the outcome of an action. "Because it is nice" is not one.
3. Can the person interrupt it? If yes, use a spring.
4. Does it delay the next action? Then it is wrong.

## Tokens

All in `design-system/tokens/tokens.ts`: `duration`, `delay`, `distance`, `scale`, `easing`, `spring`, `stagger`, `blur`, `loop`. CSS gets `--duration-*`, `--delay-*`, `--distance-*`, `--scale-*`, `--ease-*`, `--loop-*` and the shorthands `--transition-colors`, `--transition-control`, `--transition-surface`, `--transition-transform`.

## Pick the preset

Import from `design-system/motion/presets`.

| Change | Preset |
| --- | --- |
| Press | `press`, `pressIcon`, `lift` |
| Mount and unmount | `enter`, `fade`, `pop` inside `AnimatePresence` |
| A custom focus pull | `defocus(px)` with `transitionEnd: { filter: 'none' }`; CSS `--blur-enter`, `--blur-exit` |
| A result worth noticing | `reveal` |
| One value replaces another | `swap(direction)` with `mode="popLayout"` |
| Numbers | `animated-counter` |
| Expand and collapse | `collapse` (height is allowed here) |
| Lists | `staggered` + `item`, or `cascade(index)` |
| Menu or popover | `popover(side)`, with `transformOrigin` at the trigger |
| Dialog | `dialog` and `scrim` |
| Drawer, sheet | `sheet(side)` |
| Page or step | `page(direction)` |
| Success, error | `success`, `draw`, `shake` |
| Drag | `gesture`, `dragging` |

```tsx
import { AnimatePresence, motion } from 'motion/react'
import { enter, press } from '../design-system/motion/presets'

<motion.button {...press}>Save</motion.button>
<AnimatePresence initial={false}>{open && <motion.div key="panel" {...enter} />}</AnimatePresence>
```

## Signature motion

The presets pull focus: content arrives soft and sharpens as it settles. Do not add blur to long lists, very frequent actions or large moving areas.

Both live in `design-system/motion/indicator`. Put one as a child of a positioned container; the items need no changes.

```tsx
import { ElasticIndicator, GlideHighlight } from '../design-system/motion/indicator'

// The selected item. The leading edge arrives first and the trailing edge catches up.
<div style={{ position: 'relative', isolation: 'isolate' }}>
  <ElasticIndicator selector='[aria-pressed="true"]' className={styles.pill} />  {/* z-index: -1 */}
  {options.map(…)}
</div>

// The row under the pointer or keyboard. `selector` follows menu focus, `hover` follows the pointer in plain lists.
<ul style={{ position: 'relative', isolation: 'isolate' }}>
  <GlideHighlight hover="li" className={styles.highlight} />
  {rows}
</ul>
```

- Selection moves (tabs, segments, nav, pagination, steps, date selection): `ElasticIndicator`. Pass `instant` for keyboard changes.
- Attention moves (menu, listbox, command list, nav rows, tables): `GlideHighlight`.
- `ExpandableCard` already coordinates its width caps and natural panel height. `ExpandableScreen` morphs the action into an inline panel. Let each own the size transition. For custom content, stagger only the details and check that a second activation reverses the motion.
- Do not build your own `layoutId` pill for these.

## Micro-interactions that carry meaning

- `<Button status={status} successLabel="Saved" />` reports its own outcome: spinner, drawn tick or shake.
- A field draws its focus edge from the centre and shakes once when it becomes invalid.
- A chevron rotates when its panel opens; a tick draws when something is chosen.
- Menu rows enter a few milliseconds apart; long lists cap the cascade at 8.
- Plain CSS lists that need an entrance use `@starting-style` with a `--delay-follow` step, so no script is involved:

```css
.rows > li { transition: opacity var(--duration-considered) var(--ease-enter), translate var(--duration-considered) var(--ease-enter); }
.rows > li:nth-child(2) { transition-delay: var(--delay-follow); }
@starting-style { .rows > li { opacity: 0; translate: 0 var(--distance-sm); } }
```

  An entrance animation on a wrapper you do not own uses `animation-fill-mode: backwards`, so nothing of it outlives the
  entrance and overrides the child's own transform.

## Reduced motion

`ThemeProvider` honours the OS setting and its own switch: Motion components drop movement and CSS duration tokens become zero. You still need:

- `useReducedMotion()` from `hooks/use-reduced-motion` (not from `motion/react`) for imperative `animate()` calls and canvas.
- A `@media (prefers-reduced-motion: reduce)` branch for every infinite CSS animation.
- The same states reachable: reduced motion changes how, never what.

## Rules

- Transform, `translate`, `scale`, opacity. Layout properties only to expand or collapse.
- Ease out to enter, faster to exit. Never ease in. Under 300ms except sheets, dialogs and explanatory motion.
- No `transition: all`, no `scale(0)`, no literal durations, easings or spring numbers.
- No layout shift: reserve space or animate the container.

Check with `ui-verify-motion`.
