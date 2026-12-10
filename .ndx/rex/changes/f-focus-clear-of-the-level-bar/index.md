---
id: "25839bf8-8b63-4f2a-aa41-0ab22088e4b4"
type: "change"
title: "What the keyboard reaches is never left under the level control or the bar"
slug: "f-focus-clear-of-the-level-bar"
intent: "From HQ feature:f-focus-clear-of-the-level-bar (a customer ticket, WCAG 2.4.11 and 2.4.12). The one face's Page / Nearby / Map control stands fixed at the window's bottom left over the page; Tab moved to a link near the bottom edge, the browser scrolled it just into sight, and the control stood over it. Going back up, the app's bar at the top did the same. Ask: whatever scrolls the page (the window, the page held to a box, the panel at Nearby) keeps the room the control and the bar stand in as its scroll padding, measured where they stand, including on pages a worker view draws, and nothing where the control is not drawn."
acceptanceCriteria:
  - "Tabbing forward and back through a long page never leaves the focused link or button under the level control, at 1280 and 375 px, on a derived list and on a record page a worker view draws, in three engines (verify-focus-clear)"
  - "Tabbing back up a long page never leaves the focused link or button under the app's bar (verify-focus-clear)"
  - "At Nearby, tabbing through the panel never leaves the focus under the control (verify-focus-clear)"
  - "The page's last link scrolls clear of the control (verify-focus-clear)"
  - "The room follows the control where it is lifted, as a safe area or a sheet below lifts it (verify-focus-clear, unit test)"
  - "Where no level control is drawn, the page's scroll keeps no room (verify-focus-clear, unit test)"
priority: "high"
tags:
  - "pages"
  - "one-face"
  - "accessibility"
  - "focus"
  - "hq:feature:f-focus-clear-of-the-level-bar"
source: "Graview HQ feature:f-focus-clear-of-the-level-bar"
---
