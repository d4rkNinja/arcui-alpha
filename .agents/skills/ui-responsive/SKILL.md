---
name: ui-responsive
description: Verify layouts of @ui-system compositions at 320, 375, 768, 1024 and 1440 pixels. Loaded by ui-system before finishing.
---

# Responsive checks

- No horizontal page scroll at 320, 375, 768, 1024, 1440. Wide tables scroll inside their own focusable region (`kit.scroll`).
- Use `kit.grid` (auto-fit) and `kit.split`; give flex children `min-width: 0`.
- Touch targets at least 44px on coarse pointers.
- `AppShell` collapses its sidebar by container width; do not add a second navigation.
- Check long words, long names and zero items.
