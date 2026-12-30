# UI System

An animation first React component ecosystem: one token source, one motion engine, components, charts, blocks and starter templates, installable one at a time through a shadcn compatible registry. The design language is in [DESIGN.md](DESIGN.md).

React 19, TypeScript, Motion, Radix primitives, CSS modules and CSS variables. No Tailwind required.

## Live site

**Open the docs and playground: <https://d4rkninja.github.io/arcui-alpha/>**

Try every item in the browser: switch viewport, light or dark, density and reduced motion, replay animations, and copy the source.

| Page | Link |
| --- | --- |
| Components | <https://d4rkninja.github.io/arcui-alpha/#/components> |
| Animated components | <https://d4rkninja.github.io/arcui-alpha/#/animated> |
| Charts | <https://d4rkninja.github.io/arcui-alpha/#/charts> |
| Blocks | <https://d4rkninja.github.io/arcui-alpha/#/blocks> |
| Templates | <https://d4rkninja.github.io/arcui-alpha/#/templates> |
| Themes | <https://d4rkninja.github.io/arcui-alpha/#/themes> |
| Installation guides | <https://d4rkninja.github.io/arcui-alpha/#/installation> |

## Run it

```bash
npm ci
npm run dev        # docs and playground
```

## Use it in another project

From the hosted registry, inside your project:

```bash
npx github:d4rkNinja/arcui-alpha init
npx shadcn@latest add @ui-system/button @ui-system/budget-variance
```

From a clone, without using the hosted registry:

```bash
node /path/to/arcui-alpha/cli/index.mjs init --cwd /path/to/my-app
node /path/to/arcui-alpha/cli/index.mjs add button line-chart budget-variance --cwd /path/to/my-app
```

`init` registers `@ui-system` in components.json, copies the tokens, motion engine and `ThemeProvider` once, installs the packages and adds the `/ui-system` agent skills. After editing your installed `tokens.ts`, run `ui-system tokens` to regenerate the CSS. Then:

```tsx
import { ThemeProvider } from './components/ui-system/design-system/themes/theme-provider'
import { Button } from './components/ui-system/components/actions/button/button'

export default function App() {
  return (
    <ThemeProvider initial={{ appearance: 'system', accent: 'pine', density: 'default' }}>
      <Button>Save</Button>
    </ThemeProvider>
  )
}
```

Works with Vite and Next.js. In Next.js, use interactive items from `"use client"` files.

## Agent skills

Install the complete [Arc UI skill](skills/arc-ui/SKILL.md) with [skills.sh](https://skills.sh). Run this in a project, or add `-g` to use it across projects.

```sh
npx skills add d4rkNinja/arcui-alpha --skill arc-ui
```

Select your agent when prompted. Restart it and try `$arc-ui Build a searchable multi-select filter toolbar with a calendar` in Codex or `/arc-ui` in Claude Code. The skill includes the catalogues, guides and checks. Install UI components separately as needed. Run `npx skills update arc-ui` to refresh the project skill.

### Separate project skills

Run `npx github:d4rkNinja/arcui-alpha skills` to install missing skill files and list any differences. After reviewing local changes, `npx github:d4rkNinja/arcui-alpha skills --overwrite` refreshes matching files in both skill folders. Both commands leave app code and dependencies untouched.

Use `$ui-navigation` to choose a sidebar, connect a shell to existing routes and check the phone drawer. For example, ask `$ui-system` to build an inset workspace with a collapsible sidebar and a detail inspector.

`init` installs the skills into `.agents/skills` and `.claude/skills`. They are Markdown files and plain Node scripts, so any coding agent or editor can use them. Ask for `/ui-system <what you need>`, or point your agent at `.agents/skills/ui-system/SKILL.md`. The master skill picks the subskills: discovery, the two catalogues with one reference per item, design system, animation, charts, templates, responsive, accessibility, and checks for tokens, reuse, motion and visuals.

## What is inside

`src/registry/inventory.json` lists every item with its source, variants, animation, responsive and accessibility results, tests and dependencies. [documentation/COVERAGE.md](documentation/COVERAGE.md) tracks all 353 entries of the reference catalogue (227 components and 126 blocks, including 15 full application screens). Free Arc items are MIT ports or redesigns. Pro use cases are original work built from public demos and descriptions; no Arc Pro code is included.

Simulated behaviour: AI replies, payments, DNS checks, syncs and similar flows run on local sample data. Connect your own services through the component callbacks or by editing your installed copy. Do not ship the sample data or the demo two factor code.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` / `npm run build` | docs site |
| `npm run tokens` | regenerate tokens.css from tokens.ts |
| `npm run registry` | write `public/r/*.json` |
| `npm run verify` | tokens check, type check, lint, unit tests, build, browser tests |
| `npm run test:interact` | click, type and keyboard run over every item in a browser |
| `npm run test:install` | install into clean Vite (CLI and shadcn) and Next.js projects and build them (needs network) |
| `npm run inventory` | rebuild the inventory from test evidence |
| `npm run audit:licenses` | dependency and licence report |

## Publishing

Every push to `main` runs the `pages` workflow, which publishes the docs and the registry to the live site. Push a version tag matching the package version, such as `v2.0.0`, to create a GitHub release with the registry archive.

To host a fork elsewhere, change `DEFAULT_REGISTRY` in `cli/registry.mjs` and `REGISTRY_URL` in `src/documentation/item-page.tsx`, then set Settings, Pages, Source to GitHub Actions.

## Licence

MIT. Third party attribution in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
