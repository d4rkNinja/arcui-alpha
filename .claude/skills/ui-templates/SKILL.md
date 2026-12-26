---
name: ui-templates
description: Compose screens and starter templates from @ui-system blocks without duplicating components. Loaded by ui-system.
---

# Composition

- Start from a template (`saas-app`, `ai-app`, `admin-dashboard`, `developer-platform`, `commerce-platform`, `portfolio-site`, `docs-starter`, `marketing-site`, `analytics-platform`, `crm-app`, `productivity-workspace`, `security-dashboard`) and pass `brand={{ name, accent, theme }}`.
- A screen is `Screen` or `AppShell` plus blocks. Import them; never copy component code into a screen.
- Keep data fetching in the screen and pass data and callbacks into components.
- Provide loading (`skeleton`), empty (`empty-state`), error (`alert` with retry) and success states.
