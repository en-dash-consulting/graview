---
"@graview/pages": patch
"@graview/embed": patch
"graview": patch
---

A host can make room above the one face's bar. A strip a host keeps at the window's top, as Graview Cloud keeps its staff announcements, covered the bar, since the one face laid itself out from the whole window. A host now says how tall its strip stands, as `hostTop` in pixels on `mount`, `<Embed>` and `@graview/embed/pages`, or as the custom property `--graview-host-top` on the document or around the face, in any length and changed as the strip comes and goes. The bar stands at the strip's foot; the page keeps room for both above its first words; the page as a panel, the boards, the level control and the Map are laid out under the bar in the height that is left; and nothing of the city is drawn under the strip. `graview preview` takes `?graview-host-top=48` to try it. With the 0.2.22 batch's other builds, a hosted page carries 0.1 KB more up front (75 / 40 bytes, measured against main), and 0.1 KB more handed a compiled app (87 / 39); the pages face alone 477 / 200 bytes, every face 1,873 / 601, the embed with the studio handed in 765 / 327, and Cloud's worker 867 bytes.

Compatibility: additive — `FrameOptions.hostTop` and `--graview-host-top` are new; unset, the one face is as it was, and a face held to a box keeps no strip. The declaration, check finding codes, ops, primitives, stored formats, the wire and derived tool names and input schemas — unchanged. What breaks for a host: nothing.
