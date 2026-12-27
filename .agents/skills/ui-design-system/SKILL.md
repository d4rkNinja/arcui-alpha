---
name: ui-design-system
description: Enforce the single token source, themes and visual rules of @ui-system. Loaded by ui-system when styling anything, with the token scales and which token to use for which case.
---

# Design system rules

- The only source of values is `design-system/tokens/tokens.ts`. `tokens.css` is generated from it (`npm run tokens`). Change a value there, never in a component.
- Text in the accent colour uses `--link-accent`; fills use `--accent` with `--accent-foreground`.
- Brand work goes in `brands` in tokens.ts and is selected with `data-brand`. Accent: `data-accent`. Density: `data-density`. Dark: `data-theme="dark"`. Reduced motion: `data-motion="reduced"`. All are set by `ThemeProvider`.
- Weights 400 and 500 only. Sentence case. No eyebrow labels, no decorative gradients or glows, no icons in tinted tiles for decoration, no nested cards without a reason.
- Nested corners are concentric: inner radius equals outer radius minus padding.
- Verify with `npm run check:tokens`.

# Which token

| Need | Token | Steps (default pixels) |
| --- | --- | --- |
| Padding, margin, gap | `--space-*` | `px`(1) `0-5`(2) `1`(4) `1-5`(6) `2`(8) `2-5`(10) `3`(12) `3-5`(14) `4`(16) `5`(18) `6`(20) `7`(22) `8`(24) `9`(28) `10`(32) `11`(36) `12`(40) `14`(44) `16`(48) `20`(56) `24`(64) |
| Corner of a control, panel, surface or pill | `--radius-control`, `-panel`, `-surface`, `-pill` | brand themes change these |
| Corner of a detail nested inside them | `--radius-*` | `2xs`(2) `xs`(4) `sm`(6) `md`(8) `lg`(10) `xl`(12) `2xl`(14) `3xl`(16) `4xl`(20), fixed across brands |
| Font size | `--text-*` | `3xs`(10) `2xs`(11) `xs`(12) `sm`(13) `base`(14) `lg`(15) `xl`(18) `2xl`(20) `3xl`(24) `4xl`(32) `5xl`(40) |
| Line height that scales with the text | `--leading-*` | `none` `display` `tight` `snug` `body` `relaxed` `loose` |
| Line height in pixels, for aligned rows | `--line-*` | `xs`(16) `sm`(20) `md`(24) `lg`(28) `xl`(32) |
| Letter spacing | `--tracking-*` | `display` `tight` `snug` `body` `wide` `wider` |
| Font family | `--font-display`, `-body`, `-mono`, `-emoji` | |
| Font weight | `--weight-regular`, `--weight-medium` | |
| Stacking | `--z-*` | `raised`(1) `sticky`(10) `header`(20) `dropdown`(40) `overlay`(50) `modal`(60) `toast`(70) `tooltip`(80); between two, `calc(var(--z-overlay) + 1)` |
| Page and text colour | `--background --surface --surface-raised --surface-muted --foreground --text-secondary --text-muted --border --border-subtle --border-strong` | |
| Meaning | `--accent --success --warning --danger --info`, `--tone-*` | |
| Black or white in every theme (masks, QR codes, edges over media) | `--static-black`, `--static-white` | mix for opacity: `color-mix(in oklab, var(--static-black) 14%, transparent)` |
| Charts | `--series-1..4` | |
| Syntax highlighting | `--syntax-string`, `-number`, `-type`, `-function`, `-property` | |
| Transition time | `--duration-*` | `instant` `exit` `fast` `standard` `spring` `considered` `slow` `deliberate` `ambient`. All become 0ms under reduced motion |
| Period of a looping animation | `--loop-*` | `spin` `pulse` `shimmer` `breathe` `drift`. Never loop on a `--duration-*`; add a reduced motion rule |
| Easing | `--ease-*` | `enter` `standard` `exit` `in-out` `spring` `morph` `landing` |

In TypeScript use `motionTokens` from `design-system/motion/motion-tokens` for durations, easing, springs, stagger and blur.

A literal is allowed only when the value is data or artwork, such as a user-selectable ink colour or a brand mark. Mark that line with `token-ok: <reason>`.
