---
name: ui-system
description: Build any interface with this repository's UI ecosystem. Use for "/ui-system <request>", or whenever asked to build, extend or restyle a page, feature, dashboard, chart, form or app in a project that uses the @ui-system registry. Orchestrates the supporting ui-* skills automatically.
---

# UI system orchestrator

The person only invokes this skill. You load the supporting skills yourself when a step needs them. Do not ask the person to run them.

## Steps

1. **Analyse** the request: the user's job, the data, the actions, every state (loading, empty, error, success) and the target devices.
2. **Inspect** the project: framework, `components.json`, existing `components/ui-system/`, routing, data layer. If the registry is not set up, run `npx github:d4rkNinja/arcui-alpha init`.
3. **Discover** items with `ui-discovery`. Prefer, in order: template, block, component. Write a new component only when nothing fits, and say why. Start with the "Choose by job" guide in `ui-discovery`, which maps each need to item ids. Then confirm each pick against its entry in `ui-catalog-components` or `ui-catalog-blocks`.
4. **Select** the smallest set that covers the request.
5. **Install** missing items: `npx shadcn@latest add @ui-system/<name>` (or `ui-system add <name>`). Dependencies, tokens and motion come with them, each once.
6. **Apply tokens** with `ui-design-system`. No raw colours, radii, durations or font sizes.
7. **Apply motion** with `ui-animation` (and `ui-charts` for data).
8. **Compose** with `ui-templates`. One page container, one `h1`, one primary action per surface.
9. **Verify** layout with `ui-responsive` and behaviour with `ui-accessibility`.
10. **Check** with `ui-visual-review`: type check, build, tests, then look at screenshots at 375 and 1440 in light and dark.

Report what you installed, what you wrote, what you verified and what remains sample data.
