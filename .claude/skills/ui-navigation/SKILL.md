---
name: ui-navigation
description: Choose and connect @ui-system navigation for responsive app shells, sidebars, compact rails, phone drawers, mobile tabs and route changes. Use when building or modifying a workspace or adapting an existing layout to phones.
---

# Navigation

Inspect the existing route tree and identify which component owns the frame. Keep that frame if it already handles the requested navigation. Read the matching catalogue reference before installation.

| Need | Pick | Integration |
| --- | --- | --- |
| A panel inside an existing frame | [Sidebar](../ui-catalog-components/references/sidebar.md) | Supply `items`, `value` and `onNavigate={item => navigate(item.id)}`. Control folding with `collapsed` and `onCollapsedChange`. |
| A complete workspace with flat destinations | [SidebarShell](../ui-catalog-blocks/references/sidebar-shell.md) | Supply `pages` with page content. The frame owns the sidebar, theme control, drawer and optional detail panel. |
| Grouped destinations, nested pages, workspace switching or page tabs | [AppShell](../ui-catalog-blocks/references/app-shell.md) | Pass `items`. Its icons are rendered elements such as `<House />`. |
| Documentation, mail or editable project navigation | `docs-sidebar`, `mail-sidebar`, `workspace-sidebar` | Check the matching block reference for the domain controls. |

## Connect the workspace

Choose `layout="docked"` for a flush split, `inset` for a framed canvas, `floating` for separated panels or `rail` for compact icons. The independent `variant` selects research, voice, automation, hiring, evaluation, sales, commerce or architecture styling. Set the real brand and provide destinations to replace sample content.

Adapt the import to the installed path. Pass the router's active destination id and a callback that maps ids to routes. For local navigation omit both controlled props.

```tsx
import { House, Inbox } from 'lucide-react'
import { SidebarShell, type ShellPage } from './components/ui-system/blocks/navigation/sidebar-shell'

const pages: ShellPage[] = [
  { id: 'home', label: 'Home', icon: House, content: <Overview /> },
  { id: 'inbox', label: 'Inbox', icon: Inbox, content: <Messages /> },
]

function Workspace({ activeId, navigateById }: { activeId: string; navigateById: (id: string) => void }) {
  return <SidebarShell brand="Studio" layout="rail" pages={pages}
    page={activeId} onPageChange={navigateById} />
}
```

- Use stable, unique ids and Lucide component references in `Sidebar` and `SidebarShell`. Keep the shell mounted across route and layout changes. Lift state that must survive page unmounts.
- Pass `sidebarContent`, `footer` and `actions` for extra controls. Pair `panel={{ title, content }}` with `onPanelClose` for a detail inspector that becomes a drawer on phones.
- For a custom `AppShell.renderSidebar`, pass `inDrawer={inSheet}`, `collapsed={rail}`, `onCollapsedChange={setRail}` and `onNavigate={item => go(item.id)}` to Sidebar. The drawer already provides its own title and close button.

## Verify the result

1. Resize the shell container across 700px. At 320px check menu search, navigation, Escape, focus return and the detail drawer. A narrow Rail shell shows bottom tabs for two through five pages. Verify tap, drag and arrow keys. Other page counts use the menu.
2. On desktop collapse and expand the sidebar, change routes and dismiss a detail panel. For controlled routing check browser Back and Forward.
3. Follow [ui-animation](../ui-animation/SKILL.md) for selection and hover motion. Reuse the built-in transitions. Test rapid changes and reduced motion. Run [responsive](../ui-responsive/SKILL.md) and [accessibility](../ui-accessibility/SKILL.md) checks against the actual page.
