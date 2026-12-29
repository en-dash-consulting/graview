---
"@graview/guest": patch
---

A frame view in Nearby's side panel is told the panel's height, so one that sizes itself to the window it is told of (`guest.size(viewport.height)`) fills the panel and holds still, where it shrank to about a third of it with the panel empty below. What the host counted as held over the frame's top took in what is drawn beneath the panel, the city, as well as the one bar; now only what stays put and is drawn above the frame counts. And what scrolls a frame is found as it would be were the frame taller than it, for every frame, so a frame that fits the panel is still told the panel's, and found again when the page goes beside the city and back, or the window is resized. The frame-views guide says what `onViewport` reports on a page, at Nearby and embedded.

Compatibility: no shape changes. A frame at Nearby, or in a box of the page's it fits, is told a taller, and right, `height`; a worker view's in-page jump lands under the bar there too.
