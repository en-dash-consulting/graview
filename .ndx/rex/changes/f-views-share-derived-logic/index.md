---
id: "c3c1f75b-6052-46e5-85a0-59fd91bff74d"
type: "change"
title: "An app's views share one copy of derived logic, so every page reads the same data the same way"
slug: "f-views-share-derived-logic"
intent: "From HQ feature:f-views-share-derived-logic (Nick, 2026-12-08, Homeflow via Graview Public). Nick: \"this should be linked up to the data so that it's automatically live and up to date... we want all the UIs coming in to have as little hardcoded as possible.\" In Homeflow a one-off cover was in the records but Home, Kids, Nanny and Family each disagreed: five views (today, week, kids, nanny, family) each carry a pasted ~25 KB copy of the same helpers (who has a kid when, a caregiver's hours, covers, skips, adjusts), the copies drifted, and only one understood covers. Ask: define derived data once per app and have every view read it, e.g. a shared script every view of the app loads, or computed values declared in the document (per-date occurrences with skip/cover/adjust applied) handed to views, so a view only draws and a new kind of change shows everywhere at once."
acceptanceCriteria:
  - "An app declares shared view code once (one script, no imports, like a view) and every worker view of the app runs it before its own script, in the same sandbox, with the same graview global (guest unit test and a harness view)"
  - "graview view check checks the shared script like a view and names it in a problem; a view's size budget counts its own script, and the shared script has its own"
  - "The template format and graview create carry the shared script; Cloud can store and hand it the same way (the host API takes it)"
  - "A change to the shared script redraws every view that uses it"
  - "The graview-worker-view skill teaches when to put code in the shared script"
priority: "high"
tags:
  - "guest"
  - "views"
  - "hq:feature:f-views-share-derived-logic"
source: "Graview HQ feature:f-views-share-derived-logic"
---
