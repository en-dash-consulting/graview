---
"@graview/primitives": patch
"@graview/pages": patch
"@graview/skills": patch
---

Chat stands on the bar, between the search box and the person's indicator, at every width: one press opens the Talk panel beside the page, and Escape puts it away and gives the keyboard back to Chat. It is no longer an item of the one menu. An app with no room, or with chat turned off, draws nothing there, and `pages.nav.omit: ["talk"]` leaves it out as before.

Compatibility: for a host, nothing to change. Chat's button (`data-testid="talk-open"`) is in the bar's end and not in the menu's card, so a host's own test that opens the menu to press it presses it on the bar instead. `AppBar` takes `chat`, and `BarFind` says where a face puts it (`chat`).
