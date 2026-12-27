---
name: ui-verify-tokens
description: Automated token compliance check. Finds literal colours, spacing, sizes, radii, shadows, borders, type, z-index, durations, easings and springs that bypass the design tokens. Use after writing or changing any style. Loaded by ui-system.
---

# Verify tokens

```bash
node scripts/check-tokens.mjs src          # or any files and folders
node scripts/check-tokens.mjs src --allow "my-theme\.ts$"
```

Plain Node, no dependencies. Exit code 1 when something is found.

## Fixing findings

| Finding | Replace with |
| --- | --- |
| `raw-colour`, `named-colour` | a semantic colour, or `color-mix()` of two tokens |
| `raw-spacing` | `--space-*` |
| `raw-dimension` | a component or `--control-height-*` token for anything operated; `calc(var(--unit) * n)` for fixed geometry; `--width-*` for containers |
| `raw-radius` | `--radius-*` |
| `raw-border-width` | `--border-width[-medium|-thick|-heavy]` |
| `raw-opacity` | `--opacity-*` |
| `raw-font-size`, `raw-font-weight`, `raw-line-height`, `raw-letter-spacing` | `--text-*`, `--weight-*`, `--leading-*`, `--tracking-*` |
| `raw-icon-size` | `iconSize.*` |
| `raw-z-index` | `--z-*` |
| `raw-duration`, `raw-css-time`, `raw-easing`, `raw-spring`, `transition-all` | a preset or motion token (`ui-animation`) |

1px hairlines and zero are allowed. Media and container query conditions are ignored, because custom properties do not work there.

A literal that is data or artwork (a chart domain, a colour a person picked, an illustration) is marked on its line with `token-ok: reason`. The reason is required. Do not use it to silence a design value.
