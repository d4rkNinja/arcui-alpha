---
name: ui-visual-review
description: Visual verification of @ui-system work with screenshots across themes, densities and widths, plus automated consistency findings. Use as the last step of any visible change. Loaded by ui-system.
---

# Visual review

Code that type-checks can still look wrong. Look at it.

## Run

With the dev server running:

```bash
node scripts/visual.mjs --base http://localhost:5173 --paths /,/settings --densities compact,default,comfortable
```

It writes screenshots and `sheet-*.png` contact sheets to `ui-review/`, and reports console errors, controls of different heights sharing a row, and text clipped without an ellipsis. In the library repository pass `--items button,input` to review preview pages.

## Unstyled markup first

```bash
node scripts/check-classes.mjs src/features          # what you wrote
node scripts/check-classes.mjs src/features --strict # exit 1 on any finding
```

A class name that the stylesheet never defines type-checks and renders, then shows up as rows run together or a list with
bullets. Run it on your own files before taking screenshots. Every finding on markup you wrote is a bug: define the
class or remove it.

## Look

Open every sheet. For states behind interaction (open menu or dialog, hover, focus, selected, loading, empty, error) drive the page with Playwright and screenshot those too.

Judge, worst first:

1. **Hierarchy.** Is the one primary action obvious? Does the eye have an order?
2. **Alignment.** Do edges line up? Do controls in a row share a height and a baseline?
3. **Density.** Compact dense but not cramped, comfortable airy but not empty, nothing overlapping or wrapping badly.
4. **Consistency.** Same radius family, elevation and field style as the library. Anything that looks borrowed from elsewhere?
5. **Dark mode.** Are raised things lighter than what they sit on? Are hairlines still visible?
6. **Waste.** Unused whitespace, repeated cards, decoration that says nothing.
7. **Motion.** Trigger it. Smooth, quick, interruptible, no jump at the start or end?

Fix the weakest, shoot again. Stop when a second look finds nothing you would be embarrassed to show.

## Report

The command you ran, what you saw, what you changed, what remains.
