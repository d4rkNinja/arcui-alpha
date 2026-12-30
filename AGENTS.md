# Agent rules for this repository

This repository is a UI ecosystem: one token source, one motion engine, a component library, blocks, templates, a shadcn compatible registry, a CLI and a docs site. Read [ARCHITECTURE.md](ARCHITECTURE.md) first.

## Installed design skills

| Skill | Source | Use it for |
| --- | --- | --- |
| `design-taste-frontend`, `taste-copywriting` | github.com/Leonxlnx/taste-skill | Layout, typography, spacing, copy, browser check |
| `motion-design` | github.com/lottiefiles/motion-design-skill | Choreography, timing, feedback |
| `animate` | github.com/emilkowalski/skills | Whether to animate, springs, gestures, interruption |
| `arc` | uiarc.dev/r/arc-skill.json | Component choice, composition, accessibility, tokens |
| `design-system-boss`, `build-design-system`, `migrate-design-system`, `token-mapping`, `component-docs`, `ui-review`, `make-font`, `make-logo`, `make-motion` | design.how | Design system audits and migration, screen reviews, fonts, logos, motion video |

`design-taste-frontend` carries about 110 MB of examples, so it is not committed. Restore it with `npx skills add https://github.com/Leonxlnx/taste-skill --skill design-taste-frontend -a claude-code -a codex -y`.

The design.how skills publish no redistribution licence, so they are not committed either; `skills-lock.json` records their digests. Restore them with `npx skills add https://design.how --skill '*' -a codex -y`.

Project skills: `ui-system` (orchestrator), the generated catalogues `ui-catalog-components` and `ui-catalog-blocks`, and `ui-discovery`, `ui-navigation`, `ui-design-system`, `ui-animation`, `ui-charts`, `ui-responsive`, `ui-accessibility`, `ui-templates`, `ui-visual-review`, `ui-verify-tokens`, `ui-verify-reuse`, `ui-verify-motion`. Edit them in `.agents/skills`; `npm run skills` mirrors them to `.claude/skills` and writes the per-item references. The visual language is described in [DESIGN.md](DESIGN.md).

## Rules taken from those skills

Design (Taste, Arc)
- Reuse an existing item before writing a new one. Compose; do not fork vendored internals without a comment saying why.
- One page container, one `h1`, one primary action per surface.
- Semantic tokens only. Weights 400 and 500; 600 for page titles and display type only. Sentence case. No eyebrow labels, no em dashes in product copy, no decorative gradients or glows.
- Label sample data. Never invent claims, success states or integrations; simulated behaviour says so.
- Judge your own work in a real browser at phone and desktop widths before calling it done.

Motion (Motion Design, Animate)
- Gate first: no animation on keyboard shortcuts or very frequent actions. Name the purpose.
- Use the presets and token durations. Transform and opacity; height only to expand or collapse.
- No `transition: all`, no `scale(0)`, no ease-in entrances. Under 300ms except sheets, dialogs and explanatory motion.
- Interruptible springs for gestures. Exit the way it entered. Every animation has a reduced motion branch.

Architecture and accessibility (Arc)
- Semantic HTML and Radix primitives. Keyboard path for every pointer gesture. Visible `:focus-visible`, no rings on pointer focus.
- Loading, empty, error and success states for data regions.
- First render is deterministic: no `Math.random()` or unstable `Date.now()` output in markup.

## Working rules

- Values come from `src/design-system/tokens/tokens.ts`. Run `npm run tokens` after editing it. `npm run check:tokens` rejects literals.
- Moving selection uses `ElasticIndicator`; row hover and keyboard highlight use `GlideHighlight` (`design-system/motion/indicator`).
- Imports inside `src/` are relative, so installed copies keep working in any project.
- New item: add `src/<layer>/<category>/<name>` with an export named in PascalCase after the file, give every prop a sample default and a doc comment. It is then picked up by the docs, registry, tests and inventory. Say when to use it in `src/registry/use-cases.json`, then run `npm run skills`.
- Never add Arc Pro source. Pro use cases are covered by original work.
- Before finishing: `npm run verify`.
- On Windows PowerShell 5.1, do not rewrite files with `Get-Content | Set-Content`; it corrupts UTF-8.
