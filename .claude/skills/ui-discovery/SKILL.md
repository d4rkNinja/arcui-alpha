---
name: ui-discovery
description: Find the right component, chart, block, screen or template in the @ui-system registry before writing UI. Loaded by ui-system.
---

# Discovery

- Search: `npx github:d4rkNinja/arc-ui-templates list <words>`, or read `<registry>/index.json` (name, kind, category, description). Inside this repository also `src/registry/inventory.json`.
- Read the item's source (installed file or `<registry>/<name>.json`) before using it. Use only the props it declares.
- Search by job, not by widget name: "confirm a destructive action" finds `inline-confirm`, `hold-to-confirm`, `confirm-morph`, `drag-confirm`.
- Choose blocks over hand composition when the flow matches (auth, billing, security, team, onboarding, AI).
- If two items fit, pick the one with fewer dependencies.
