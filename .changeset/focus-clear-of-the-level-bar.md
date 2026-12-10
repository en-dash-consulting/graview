---
"@graview/pages": patch
---

What the keyboard reaches is never left under the one face's level control or its bar. Tab to a link near the window's bottom edge scrolled it just into sight, and the Page · Nearby · Map control (with the timeline beside it) stood over it; going back up, the app's bar at the top did the same. Whatever scrolls the page — the window, the page held to a box, the panel at Nearby — now keeps the bar's height as its top scroll padding, and what the keyboard lands on is moved clear of the control wherever the control stands over it, measured where the control stands now, so it follows the control where a phone's safe area or a conversation's sheet lifts it, and reaches the links a worker view draws. What stands beside the control does not move, and where the control is not drawn nothing is added. A room's held message keeps 16 pixels of air below the bar, as before.

Compatibility: additive. While the one face is drawn it sets `scroll-padding-top` on the document (or on the page's own element, held to a box or at Nearby), keeping a host's own value where it is larger, and puts it back when the face goes; an element a host scrolls into view on that page lands below the bar.
