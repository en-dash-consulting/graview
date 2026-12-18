---
"@graview/core": patch
"@graview/primitives": patch
"@graview/graverse": patch
"@graview/embed": patch
"@graview/skills": patch
---

The person's indicator at the bar's top right is the tile alone, and the tile is bigger: the dot under it is gone, and the tile fills the indicator, 26px tall in a control a tool's size, where it stood about 14px tall before. It is the same parallelogram, taller and less tilted than the logo's; the person's picture is cut to it, or both their initials, bold and centered, sit inside it with room, and both grow with it. The control grows wider with the tile, and still answers a press across 44 by 44 around it, in every app's bar and on the Graverse page alike. In the one menu's corner the same tile stands 22px tall, and the Graverse page's head leaves the wider indicator its room.

Compatibility: `personIndicator` draws no dot, and its box is the tile and half its stroke (`INDICATOR_VIEWBOX` is `0 0 52 22`, was `0 0 64 44`); it is 26px tall unless told, was 30, and so about 61px wide at that height. A host that sized the indicator by the old box, or looked for its circle, reads the new box; nothing a host passes changes.
