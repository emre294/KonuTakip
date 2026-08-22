---
name: KonuTakip Expo Route Backups
description: Expo Router route discovery behavior and the safe location for backup files.
---

Expo Router can include files under `app/` in its route context even when their names look like backups, including `.bak.tsx` files.

**Why:** Stale backup routes may import removed or uninstalled packages, causing Metro bundling and the preview to fail before the real app loads.

**How to apply:** Store source backups under the workspace `code-backups/` directory, never under an Expo Router `app/` directory. After moving backups, restart the Expo workflow and confirm the bundle succeeds.