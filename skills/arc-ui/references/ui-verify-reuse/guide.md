---
name: ui-verify-reuse
description: Automated component reuse check. Finds hand-rolled buttons, inputs, dialogs, menus, tabs, tables and pills that an existing @ui-system item should replace. Use after writing UI, and when reviewing a codebase for duplication. Loaded by ui-system.
---

# Verify reuse

```bash
node scripts/check-reuse.mjs src            # advisory
node scripts/check-reuse.mjs src --strict   # exit 1 on any finding
```

The installed library (`components/ui-system`) is skipped. Each finding names the item to use instead; read its catalogue entry before swapping.

For every finding, do one of:

1. Replace the hand-rolled part with the item.
2. Extend the item with a prop or variant, if the difference is something others would want.
3. Keep it and mark the line, or the line above, `reuse-ok: reason`. Good reasons: a whole card that is one click target, a canvas-like editor, a semantic data table with no interaction.

Also look for what a text search cannot see: a second card style, a private empty state, a bespoke date formatter beside an item that already formats dates.
