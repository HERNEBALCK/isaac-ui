---
name: isaac-ui
description: Use local Binding of Isaac Repentance art in framework-independent web components. Use for original Isaac sprites, HUD, map, pickups, or themed paper panels, popups, borders, and color palettes.
---

# Isaac UI

1. Read [README.md](README.md) and start the local server with the user's extracted Repentance directory in ISAAC_GAME_DIR.
2. Look up the component in [references/components.md](references/components.md). Use the local Get Started page to copy its HTML example.
3. Load /catalog.json and resolve assets by category and original ID. Use [references/assets.md](references/assets.md) to interpret frame and source fields. Report missing source paths from the catalog.
4. Use the runtime and CSS with original asset URLs. Use Fusion Pixel for caller text and the native bitmap number function for HUD values. Supply current game or application state from the caller.
5. Keep the game's assets in the user's game installation. Preserve the attribution, code license, and font license in any use of the source package.
