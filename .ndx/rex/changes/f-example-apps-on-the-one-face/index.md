---
id: "f37f4db6-ca34-4294-a12a-814df0538635"
type: "change"
title: "Seedbed, rota and the discography open on the one face too, and seedbed's chapter 9 stops calling it the other face"
slug: "f-example-apps-on-the-one-face"
intent: "From HQ feature:f-example-apps-on-the-one-face, found building feature:f-one-face-by-default (#724). apps/todo and graview create open on the one face; apps/seedbed, apps/rota and apps/discography keep their two-face routing, and seedbed's chapter 9 is titled \"The other face\" (apps/seedbed/src/domain/chapters.ts, shown on graview.dev's progression page). Move them onto the one face, rewrite the chapter, and move their harnesses with them."
acceptanceCriteria:
  - "Seedbed, rota and the discography open on the one face, as todo does (each app's harness)"
  - "Seedbed's chapter 9 no longer calls the pages the other face, and the progression page shows the rewritten chapter (progression harness)"
  - "Every harness that drove these apps' two faces passes on the one face"
priority: "medium"
tags:
  - "apps"
  - "one-face"
  - "sites"
  - "hq:feature:f-example-apps-on-the-one-face"
source: "Graview HQ feature:f-example-apps-on-the-one-face"
---
