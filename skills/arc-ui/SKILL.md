---
name: arc-ui
description: Build accessible React interfaces with the Arc UI @ui-system registry. Use for component selection, animated cards, filter toolbars, dashboards, forms, navigation, responsive layouts and UI verification.
---

# Arc UI

The person invokes only this skill, or none at all. You choose and read the supporting skills yourself. Never ask the person to run one.

## How to load a subskill

Read each matching guide at `references/<name>/guide.md` relative to this file. Resolve links inside guides from their own folders. The registry is https://d4rkninja.github.io/arcui-alpha/r.

## Pick subskills from the request

Read every row that matches. Do not read the others.

| The request involves | Read |
| --- | --- |
| anything new | `ui-discovery`, then the matching catalogue: `ui-catalog-components` or `ui-catalog-blocks` |
| filters, searchable choices or a calendar in a toolbar | `ui-discovery` under Forms and inputs, then the matching toolbar or builder reference |
| an expandable card, inline form or waitlist | `ui-discovery` under Overlays and disclosure, then the matching disclosure reference |
| colour, spacing, type, radius, shadow, theme, brand, density, "make it look right" | `ui-design-system` |
| animation, transition, hover, press, selection, loading, overlay, gesture | `ui-animation` |
| data display as a chart or metric | `ui-charts` |
| sidebar, navigation rail, workspace routes, phone menu or app shell | `ui-navigation` and the catalogue reference it identifies |
| a page, app shell, dashboard or multi-section layout | `ui-templates` |
| any layout | `ui-responsive` |
| any interactive control, form or overlay | `ui-accessibility` |
| critiquing a screen or flow before shipping | `ui-review`, if it is installed |
| finishing any change | the verification skills below |

## Steps

1. **Understand.** The person's job, the data, the actions, every state (loading, empty, error, success) and the target devices. State your assumptions in one line each.
2. **Inspect.** Framework, `components.json`, the installed `components/ui-system/` folder, routing, data layer. Inside the library use the source and `node cli/index.mjs list`. In a consuming app, use `npx github:d4rkNinja/arcui-alpha init --no-skills` when setup is needed. This installation already includes all guides.
3. **Discover before you write.** Prefer, in order: template, block, component, composition of components. Search `ui-discovery` by job, then confirm each pick in the catalogue entry, which lists props, variants and anti-patterns.
4. **Write a new component only when nothing fits.** Say in one sentence what you searched and why each candidate failed. Build it from tokens, the motion presets and the existing primitives.
5. **Install.** `npx shadcn@latest add @ui-system/<name>` or `npx github:d4rkNinja/arcui-alpha add <name>`. Dependencies, tokens and motion come with each, once.
6. **Compose.** One page container, one `h1`, one primary action per surface. Every data region has loading, empty, error and success states.
7. **Style** with tokens only (`ui-design-system`) and **animate** with the presets (`ui-animation`).
8. **Verify** (below). Fix what it finds and run it again.
9. **Document.** Every new prop gets a doc comment. Every new item gets a when-to-use entry in the registry use-cases file and a demo that shows the item itself, large and interactive, with the least context that makes it believable, plain realistic sample data (labelled where behaviour is simulated), its signature motion reachable by interaction, correct at 320px and in dark mode. In the library repository DEMOS.md is the composition standard.
10. **Report** what you installed, what you wrote and why, what you verified with which command, and what is still sample data.

## Verification

Run applicable checks from the consuming project's root. Resolve each script path below against the `references/` directory of this skill, including when installed globally. Keep the source path and Playwright dependencies relative to the consuming project.

| Check | Skill | Command (paths relative to references/) |
| --- | --- | --- |
| Token compliance | `ui-verify-tokens` | `node ui-verify-tokens/scripts/check-tokens.mjs src` |
| Component reuse | `ui-verify-reuse` | `node ui-verify-reuse/scripts/check-reuse.mjs src` |
| Animation quality | `ui-verify-motion` | `node ui-verify-motion/scripts/check-motion.mjs src` |
| Unstyled markup | `ui-visual-review` | `node ui-visual-review/scripts/check-classes.mjs src --strict` |
| Visual consistency | `ui-visual-review` | `node ui-visual-review/scripts/visual.mjs --base <url> --paths /` |
| Responsiveness | `ui-responsive` | `node ui-responsive/scripts/responsive.mjs --base <url> --paths /` |
| Accessibility | `ui-accessibility` | `node ui-accessibility/scripts/accessibility.mjs --base <url> --paths /` |

The browser checks need a running dev server and Playwright in the project. If you cannot run a check, say so; never report a check you did not run.

## Definition of done

- Every visual value is a token. No literal colours, sizes, radii, shadows, durations or easings.
- Works in light and dark, in compact, default and comfortable density, from 320px up.
- Keyboard path for every pointer gesture; visible focus; reduced motion keeps the same states.
- The main action was exercised with the mouse and the keyboard, and someone (you) looked at the screenshots.
- The component is the star of its demo: no mock page, placeholder lines or nested cards around it, and at most one compact row of state controls.
- One calm surface per thing: no tinted head or footer bands, no hairline grids cutting a card into cells, one primary action.
