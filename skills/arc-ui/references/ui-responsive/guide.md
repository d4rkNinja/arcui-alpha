---
name: ui-responsive
description: Responsive and density rules for @ui-system, with an automated check at 320 to 1440 pixels. Use for any layout before finishing. Loaded by ui-system.
---

# Responsive

## Rules

- Start at 320px. Add columns at 768, 1024 and 1440.
- Fluid tracks: `repeat(auto-fit, minmax(min(100%, calc(var(--unit) * 60)), 1fr))`, or the `Grid` and `Row wrap` primitives in the `kit` item.
- Flex and grid children that hold text need `min-width: 0`. Long values truncate with an ellipsis or wrap; never clip.
- Wide content (tables, code, timelines) scrolls inside its own container with a visible edge, never the page.
- Let expandable cards and inline screens grow with their contents. Keep one page scroll path. Reserve `ScrollArea` for intentionally bounded content such as an option list. Test a narrow screen with a long message, the keyboard open and several cards expanded. In a resizable iframe, follow the measured content height without adding another height transition.
- Use container queries for components; media queries only for page frames.
- Phones: sidebars become sheets (`app-shell`, `template-shell`), dialogs become bottom sheets (built into `dialog`), primary actions sit within thumb reach.
- Hover styles only under `@media (hover: hover) and (pointer: fine)`. Everything hover reveals must also be reachable by focus or tap.
- Targets are at least 44px on touch; fields use 16px text on small screens so iOS does not zoom (both are built into the tokens).
- Check every density. A layout that fits at default can wrap badly at comfortable.

## Check

```bash
node scripts/responsive.mjs --base http://localhost:5173 --paths /,/settings
```

Reports horizontal overflow at 320, 375, 768, 1024 and 1440 in all three densities, targets under 24px and text under 10px on phones. Then look at the screenshots from `ui-visual-review` at 375 and 1440: a page can pass and still be badly ordered.
