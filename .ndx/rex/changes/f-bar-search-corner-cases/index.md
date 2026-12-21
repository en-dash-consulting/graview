---
id: "44158703-09ef-4e5a-9939-8e4fe4d5e3c4"
type: "change"
title: "The bar's search keeps to what was typed in its corner cases"
slug: "f-bar-search-corner-cases"
intent: "Left over from the second review of #1008, none blocking: letters typed faster than a host hands the path back are kept, an old word never comes back on the next visit to a list, the narrow box folds when the place or the embed's face changes, an embed whose design has no Find gives no room to one while the pages chunk loads, and the inputs name only the shortcut they hold. An iPhone check of a half-folded box is left to a person."
acceptanceCriteria:
  - "A host that hands each onNavigate path back through setPath slower than a person types loses no letter (unit test)"
  - "Several keys before the address renders leave no old word in the box on the next visit to the same list (unit test)"
  - "The narrow box folds when the place changes on the same path, and when the embed changes face (unit test)"
  - "An embed whose design goes without Find keeps no room for one before the pages chunk arrives (unit test)"
  - "The search inputs name no Command-K in aria-keyshortcuts where the quick ask holds it (unit test)"
priority: "medium"
tags:
  - "primitives"
  - "pages"
  - "embed"
  - "hq:feature:f-bar-search-corner-cases"
source: "Second review of #1008, 2026-12-19"
---
