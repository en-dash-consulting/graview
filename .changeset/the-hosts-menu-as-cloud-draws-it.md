---
"@graview/primitives": patch
"@graview/embed": patch
"@graview/core": patch
---

The one menu takes the host's whole sketch. An item may hold `items` — Rename and Move under App settings — drawn under it as a small group it opens and closes, the keyboard walking into them once open. Search stands last in the host's part, after its items and buttons and above the support row, unless `search.index` places it among the host's items. A host places the framework's own items of the app's part among its own with `{ builtIn: "display" }` in `app` (`"share"`, `"conversations"`, `"tools"`, `"faces"`, `"history"`, `"search"`, `"buttons"`, `"display"`, `"keeping"`), and leaves them out with `omit`; those it names nowhere keep their places (`appOrder`). The person's indicator draws their initials under their picture, so a picture the page refuses leaves the person said rather than an empty tile.

Compatibility: Search in the host's part moves from its first row to its last, before the support row (`search.index: 0` puts it back first). `BarMenu.app` takes `BarMenuItem | BarMenuBuiltIn` entries, so code that reads it as items alone narrows with `isBuiltIn`; `BarMenu` gains `omit`, `BarMenuItem` gains `items`, `BarMenuSearch` gains `index`, and `@graview/primitives` exports `appOrder`, `isBuiltIn`, `BarBuiltIn`, `BarMenuBuiltIn` and `BarAppSegment`. `personIndicator` draws the initials beneath a picture.
