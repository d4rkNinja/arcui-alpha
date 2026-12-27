---
name: ui-templates
description: Compose app views and starter templates from @ui-system blocks without duplicating components. Loaded by ui-system.
---

# Composition

- Start from a template (`saas-app`, `ai-app`, `admin-dashboard`, `developer-platform`, `commerce-platform`, `portfolio-site`, `docs-starter`, `marketing-site`, `analytics-platform`, `crm-app`, `productivity-workspace`, `security-dashboard`) and pass `brand={{ name, accent, theme }}`.
- An app view is `AppShell` plus blocks. Import them; never copy component code into a view.
- Keep data fetching in the view and pass data and callbacks into components.
- Provide loading (`skeleton`), empty (`empty-state`), error (`alert` with retry) and success states.
