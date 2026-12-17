---
"@graview/primitives": patch
"@graview/embed": patch
---

The one menu is three sections with a rule between each: the app's items; then the workspace's card (`host.card`: Switch, Other apps, Settings) as a section of its own; then the host's part — Graverse, Account settings, Search, and the support chat last. The host's part is headed by its full logo as the host gives it (`mark`: an inline `<svg>`, an image's address or a glyph), drawn whole at its own width rather than in a tile; the tile with the person in it is only the person's indicator. Where `host.label` is unsaid the host's part has no words at its head: the rule and the logo carry it, and the mark's label names it for a reader.

Compatibility: `host.card` is drawn before the host's part, not inside it, and is a part of its own (`data-menu-part="card"`, named by its label); `BarMenuPart` gains `"card"` and `menuParts` lists it between `"app"` and `"host"`. The host's part no longer says the mark's label as a heading when `host.label` is unsaid; a host that wants words there sets `host.label`. `mark.icon` may now be an image's address.
