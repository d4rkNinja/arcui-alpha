---
name: ui-design-system
description: Enforce the single token source, themes and visual rules of @ui-system. Loaded by ui-system when styling anything.
---

# Design system rules

- The only source of values is `design-system/tokens/tokens.ts`. `tokens.css` is generated from it (`npm run tokens`). Change a value there, never in a component.
- Use semantic variables: `--background --surface --surface-muted --foreground --text-secondary --text-muted --border --accent --success --warning --danger`, `--radius-*`, `--space-*`, `--text-*`, `--control-height-*`, `--z-*`, `--duration-*`, `--ease-*`, `--series-1..4`.
- Text in the accent colour uses `--link-accent`; fills use `--accent` with `--accent-foreground`.
- Brand work goes in `brands` in tokens.ts and is selected with `data-brand`. Accent: `data-accent`. Density: `data-density`. Dark: `data-theme="dark"`. Reduced motion: `data-motion="reduced"`. All are set by `ThemeProvider`.
- Weights 400 and 500 only. Sentence case. No eyebrow labels, no decorative gradients or glows, no icons in tinted tiles for decoration, no nested cards without a reason.
- Nested corners are concentric: inner radius equals outer radius minus padding.
- Verify with `npm run check:tokens`.
