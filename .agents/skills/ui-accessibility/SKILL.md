---
name: ui-accessibility
description: Keyboard, screen reader and contrast rules for @ui-system compositions. Loaded by ui-system before finishing.
---

# Accessibility checks

- Native elements first; Radix for menus, dialogs, popovers, tabs.
- Every gesture (drag, swipe, hold) has a button or key equivalent.
- Accessible name contains the visible label.
- Errors use `role="alert"`, results `role="status"`, progress a named meter or progressbar.
- Focus is visible from the keyboard and returns to the trigger after overlays close.
- Run axe in light and dark; fix every serious and critical finding, including contrast.
