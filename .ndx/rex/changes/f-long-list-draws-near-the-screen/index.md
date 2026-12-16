---
id: "cbd0e493-498c-433e-8f99-ebb85e127e97"
type: "change"
title: "A long list draws only the rows near the screen, and a worker view's long list can do the same"
slug: "f-long-list-draws-near-the-screen"
intent: "From HQ feature:f-long-list-draws-near-the-screen: on HQ, Briefs (about 300 long briefs) and Changelog (a worker view of every release) lagged, because every row was drawn and kept however far the page had scrolled past it. A kind's list of more than 150 records draws only the blocks of rows within a screen of the window (NearRows, packages/primitives/src/near-rows.tsx), each other block an empty place as tall as it was last measured; a worker view marks the element that holds its rows with data-window and the host fills only the rows near the screen. The keyboard, choosing, the index, Find and printing still reach every row."
acceptanceCriteria:
  - "A kind's list of more than 150 records draws only the rows near the screen, and the scroll height is still the whole list's (unit tests, harness long-text)"
  - "Each row says its place in the whole list to a screen reader (aria-posinset, aria-setsize)"
  - "The keyboard, choose all and Shift ranges, the index, Find and printing reach every row (unit tests, harness long-text)"
  - "A worker view's rows under data-window are filled only near the screen, and the view is asked and told nothing (unit tests, harness long-text)"
  - "300 and 1,200 long briefs and releases are measured at a desk and on a phone with the CPU slowed 4x (harness long-text)"
priority: "high"
tags:
  - "primitives"
  - "pages"
  - "guest"
  - "performance"
  - "hq:feature:f-long-list-draws-near-the-screen"
source: "Graview HQ feature:f-long-list-draws-near-the-screen"
---
