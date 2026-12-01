---
"@graview/pages": patch
---

Talk loads when it opens (Graview HQ feature:f-talk-to-the-app). The pages face draws only Talk's door — the button on the bar, the badges on rows and what they count, and the room the panel takes, read by the faces beside it — and fetches the rest with the first press: the panel, the room it takes from the window and the light it casts on the Map are one chunk, and the light stays once Talk is put away, so the buildings fade back as they went. The pages face alone loads about 2.1 KB less minified (0.6 KB gzipped) up front than Talk's first cut.

Compatibility: the declaration, check finding codes, ops, primitives, stored formats, the wire and derived tool names and input schemas — unchanged. The face: Talk looks and behaves as before; the panel and the Map's light arrive with the first press of Talk instead of with the page. What breaks for a host: nothing.
