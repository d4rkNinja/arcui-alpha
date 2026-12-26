# UI System

An animation first React component ecosystem: one token source, one motion engine, components, charts, blocks, screens and starter templates, installable one at a time through a shadcn compatible registry.

React 19, TypeScript, Motion, Radix primitives, CSS modules and CSS variables. No Tailwind required.

## Run it

```bash
npm ci
npm run dev        # docs and playground
```

## Use it in another project

From a clone (works today, no hosting needed):

```bash
node /path/to/arc-ui-templates/cli/index.mjs init --cwd /path/to/my-app
node /path/to/arc-ui-templates/cli/index.mjs add button line-chart analytics-dashboard --cwd /path/to/my-app
```

Once this repository is pushed to GitHub with Pages enabled (see Publishing):

```bash
npx github:d4rkNinja/arc-ui-templates init
npx shadcn@latest add @ui-system/button @ui-system/analytics-dashboard
```

`init` registers `@ui-system` in components.json, copies the tokens, motion engine and `ThemeProvider` once, installs the packages and adds the `/ui-system` agent skills. After editing your installed `tokens.ts`, run `ui-system tokens` to regenerate the CSS. Then:

```tsx
import { ThemeProvider } from './components/ui-system/design-system/themes/theme-provider'
import { Button } from './components/ui-system/components/actions/button/button'

export default function App() {
  return (
    <ThemeProvider initial={{ appearance: 'system', accent: 'violet', density: 'comfortable' }}>
      <Button>Save</Button>
    </ThemeProvider>
  )
}
```

Works with Vite and Next.js. In Next.js, use interactive items from `"use client"` files.

## What is inside

`src/registry/inventory.json` lists every item with its source, variants, animation, responsive and accessibility results, tests and dependencies. It covers all 349 entries of the reference catalogue: 138 free Arc items (MIT, vendored) and original alternatives for the 211 Pro use cases, plus extra charts and components. No Arc Pro code is included.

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

1. Create the GitHub repository `d4rkNinja/arc-ui-templates` (or change `DEFAULT_REGISTRY` in `cli/registry.mjs` and `REGISTRY_URL` in `src/documentation/item-page.tsx`).
2. Push, then set Settings, Pages, Source to GitHub Actions.
3. The `pages` workflow publishes the docs and the registry. Tag `v1.0.0` to create a release through the `release` workflow.

## Licence

MIT. Third party attribution in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
