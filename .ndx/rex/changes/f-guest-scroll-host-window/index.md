---
id: "8cb59db7-2a6e-4679-bc8f-2390d6cd481e"
type: "change"
title: "A frame view may ask the page to scroll to one of its own parts, on a person's press"
slug: "f-guest-scroll-host-window"
intent: "An in-page link or a tour's step in a frame view moves the page around it to that part of the frame, from a press, and nothing moves without one."
acceptanceCriteria:
  - "guest.scrollTo with nothing pressed is refused no-press, scrolls nothing and asks nobody (unit, guest-sandbox asks)"
  - "From a press, the part of the frame is brought to the top of what is seen, held to the frame's own box (unit)"
  - "A frame as tall as the window scrolls itself, and nothing more is done (unit)"
  - "A pressed jump brings that part into sight embedded in a box, at Nearby and on a page against the window (guest-sandbox asks)"
  - "An older host answers unsupported at once (unit)"
priority: "high"
tags:
  - "guest"
  - "hq:feature:f-guest-scroll-host-window"
source: "Graview HQ feature:f-guest-scroll-host-window"
---
