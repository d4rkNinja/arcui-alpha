---
name: ui-animation
description: Apply the shared motion engine of @ui-system (springs, gestures, transitions, reduced motion). Loaded by ui-system for any movement.
---

# Animation rules

Combines Emil Kowalski's `animate` sequence and LottieFiles `motion-design` principles; load those skills for detail.

1. Decide whether it should move at all. Keyboard shortcuts and very frequent actions do not.
2. Name the purpose: feedback, spatial continuity, state, or preventing a jarring change.
3. Use a preset from `design-system/motion/presets.ts`: `press`, `lift`, `enter`, `fade`, `pop`, `collapse`, `list`/`item`, `scrim`, `sheet(side)`, `page(direction)`, `success`, `shake`, `draw`, `gesture`, `transitions.*`.
4. Animate transform and opacity; height only for expand and collapse. Never `transition: all`, `scale(0)` or ease-in entrances.
5. Exits are quicker than entrances and leave the way they came.
6. Keep motion interruptible (springs or CSS transitions, not keyframes, for triggered state).
7. Read `useReducedMotion` from `hooks/use-reduced-motion`; keep the state change, drop the movement.
8. No layout shift: reserve space or use `layout` animations.
