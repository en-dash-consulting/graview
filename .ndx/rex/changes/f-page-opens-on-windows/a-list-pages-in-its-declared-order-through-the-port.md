---
id: "fa1f734e-06ac-4126-9698-f8844ae82576"
type: "task"
title: "A kind's list pages in the order and groups its app declares through the port, placed only by what its seat sees"
slug: "a-list-pages-in-its-declared-order-through-the-port"
description: "Piece 5 of feature:f-page-opens-on-windows: PortStore.listPage and openWindow take arrangement \"declared\", arranging the records the seat is served as the memory store's list page does (shownList: the horizon, the list item's sort and tiebreaks, its groups in order with the closed ones shut) and cutting a page past the place the last one ended, however its record moved since. A page says its groups and their counts as the seat sees them; a window is told its page's order and groups when a change moves them. windowAskOf reads arrangement, takes only \"declared\", and seals a cursor for the arranged list alone. A declared sort by a computed field is not applied through the port and the page says so; a list past the read's budget is arranged within what it read and says so."
acceptanceCriteria:
  - "Paged one, three or fifty at a time, the declared list through the port holds the records the memory store's list page draws for a seat that sees every task, one kept from a field and one that sees one team, in the same places, its groups counted alike (unit, memory and SQLite ports)"
  - "The closed group is shut and counted last, and the lifecycle's horizon is kept (unit)"
  - "A record the seat may not see, and a field it may not see, move no page boundary, group count or place (unit)"
  - "A window on the list is told when a change moves a record within it, between groups or off it, and nothing of a field its seat may not see (unit)"
  - "A page goes on from where the last one ended however its record moved since, skipping and repeating none that did not move; a declared sort by a computed field is not applied and the page says so; a long list opens as the list page opens it (unit)"
  - "A window on the list is read again when the day turns (unit)"
  - "Through the door the arranged list is paged with cursors sealed for it alone, an arrangement other than declared is refused, and a seat is answered alike whether the records it may not see are there or not (unit)"
priority: "high"
tags:
  - "core"
  - "sight"
  - "hq:feature:f-page-opens-on-windows"
source: "Graview HQ feature:f-page-opens-on-windows"
---
