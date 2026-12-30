---
name: ui-templates
description: Compose app views and starter templates from @ui-system blocks without duplicating components. Loaded by ui-system.
---

# Composition

## Start from the closest template

`saas-app`, `ai-app`, `admin-dashboard`, `developer-platform`, `commerce-platform`, `portfolio-site`, `docs-starter`, `marketing-site`, `analytics-platform`, `crm-app`, `productivity-workspace`, `security-dashboard`. Pass `brand={{ name, accent, theme }}` and replace pages with your own blocks. The shell already handles the sidebar, the phone sheet, appearance and the loading, empty and error states.

## Page anatomy

1. Use `ui-navigation` to choose navigation (`sidebar-shell`, `app-shell`, `sidebar`, `sidebar-rail`, `workspace-sidebar`, `docs-sidebar`). One per screen.
2. `page-header`: breadcrumb, the `h1`, one primary action.
3. Content in one container: a summary row, then the working area (table, board, chart), then secondary panels.
4. Overlays for detail and editing (`drawer` beside the work, `dialog` for a decision).

```tsx
import { AppShell } from './components/ui-system/blocks/navigation/app-shell'

<AppShell brand="Acme" items={[{ id: 'home', label: 'Home', content: <Overview data={data} /> }]} />
```

Read `ui-catalog-blocks/references/<id>.md` for the exact props of any shell or block.

## Rules

- Import blocks; never copy their code into a view. Keep data fetching in the view and pass data and callbacks down.
- Provide loading (`skeleton`), empty (`empty-state`), error (`alert` with retry) and success states for every data region.
- Vary the composition by the job: a wide table with a narrow detail column reads better than a grid of equal cards.
- Dense work areas may set `data-density="compact"` on their container while the rest of the page stays at default.
