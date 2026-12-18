---
"@graview/core": patch
"@graview/primitives": patch
"@graview/graverse": patch
---

The person's indicator at the bar's top right is a tile and a dot under it, and nothing else: the stem and the lower tile of the Graview symbol are gone, and the tile is taller and less tilted. The tile holds the person's picture, cut to its shape, or both their initials, bold, on a faint fill of the ink, and it reads the same in light and dark. It is drawn 30px tall in a control at least 44 by 44, in every app's bar and on the Graverse page alike, which draw the one `personIndicator`. The menu's own part keeps the full Graview logo.

Compatibility: `personIndicator` draws in a 64 by 44 box (`INDICATOR_VIEWBOX` is `0 0 64 44`), 30px tall unless told, and holds two initials at every size. A host that sized the indicator by the old box, or read one initial from it, reads the new ones; nothing a host passes changes.
