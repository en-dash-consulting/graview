---
"@graview/core": patch
"@graview/primitives": patch
"@graview/graverse": patch
---

The person's indicator is the logo's own plane. Its tile was an even parallelogram; now it is the upper plane of the Graview symbol, drawn 1.8 times as tall so a face or two initials have room. It is 28px tall on the bar and about 16px narrower than before. The unread badge stands at its bottom right, where it stood at the top right, and its ring is the color it stands on in every nav style.

With the two small fixes beside it, it costs a hosted page 0.3 KB more up front, and a page handed a compiled app the same 0.3 KB.

Compatibility: `INDICATOR_VIEWBOX` is `0 0 52 32`, was `0 0 52 22`, and `personIndicator` draws 28px tall unless told, was 26, so at one height it is about a third narrower than it was. A host that sized or placed anything by the old box reads the new one. Nothing a host passes changes. The declaration, ops, stored formats and the wire are unchanged.
