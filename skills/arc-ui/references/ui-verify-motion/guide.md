---
name: ui-verify-motion
description: Automated animation quality check. Finds transition-all, scale from zero, ease-in, layout-property transitions, literal springs, loops without a reduced motion branch, and movement that survives reduced motion. Use after adding or changing any animation. Loaded by ui-system.
---

# Verify motion

```bash
node scripts/check-motion.mjs src
node scripts/check-motion.mjs src --base http://localhost:5173 --paths /,/settings   # adds a reduced motion browser pass
```

Static rules need only Node. The browser pass needs Playwright. Mark a deliberate exception on its line with `motion-ok: reason`.

A script cannot tell whether motion is good. Trigger each animation and check:

- It starts the moment the person acts, and nothing they want to do waits for it.
- Reversing halfway (close while opening) continues from where it is.
- Nothing around it jumps: no layout shift, no scrollbar flash.
- The exit is quicker and quieter than the entrance.
- Press, hover and selection feel the same as in the library's own components.
