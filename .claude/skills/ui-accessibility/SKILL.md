---
name: ui-accessibility
description: Keyboard, screen reader, focus and contrast rules for @ui-system, with an automated axe and focus check. Use for any interactive control, form or overlay before finishing. Loaded by ui-system.
---

# Accessibility

## Rules

- Native elements and Radix primitives first. The library components already carry the roles; do not wrap them in clickable divs.
- Every control has a name. Icon-only buttons take `aria-label`. Visible text is part of the name.
- Every pointer gesture (drag, swipe, hold) has a keyboard or button equivalent.
- Focus is visible (`:focus-visible`; fields show it with their border and focus edge), is not moved without reason, and returns to the trigger when an overlay closes.
- Keep controls out of the `ExpandableCard` header button. Put actions in its children. Verify Enter and Space open the disclosure, Tab skips closed details, and Escape returns focus to the trigger after an inner dropdown closes.
- In `FilterToolbar`, check keyboard editing from a chip, searching to zero matches, applying multiple choices and removing the final chip. Escape can clear the search before it closes the panel.
- Meaning is never colour alone: add text, an icon or a pattern.
- Errors are linked with `aria-describedby` and announced; async outcomes use `role="status"` (or `Button status`, which announces itself).
- Decorative marks (indicators, highlights, drawn ticks beside text) are `aria-hidden`.
- Text contrast at least 4.5:1 in light and dark. `--text-muted` is the lightest text colour allowed.
- Honour reduced motion (see `ui-animation`).

## Check

```bash
node scripts/accessibility.mjs --base http://localhost:5173 --paths /,/settings
```

Runs axe (WCAG 2.1 AA, serious and critical) in light and dark when `@axe-core/playwright` is installed, then tabs through each page and reports stops that look no different when focused. It cannot judge whether names make sense or the order is logical: tab through the main flow yourself.
