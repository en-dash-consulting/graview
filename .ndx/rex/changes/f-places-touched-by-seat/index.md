---
id: "07087270-b35d-4b89-b3a8-1cbc7c233e99"
type: "change"
title: "placesTouched says only the places a seat is drawn"
slug: "f-places-touched-by-seat"
intent: "From HQ feature:f-places-touched-by-seat (Cloud, 2026-12-06, on taking 0.2.31): placesTouched (revisions/touched) calls placesOf without a principal and its TouchedView has no roles, so an act's answer names a lens or view kept to roles to any seat (\"These appear on Crew board\"). Cloud filters meanwhile. Asked: PlacesTouchedOptions.principal and TouchedView.roles, honored in the places and the sentence."
acceptanceCriteria:
  - "placesTouched handed a principal leaves out a lens or a view whose roles the seat holds none of, in its places and in its sentence (unit test)"
  - "Without a principal it answers as 0.2.31 did"
priority: "medium"
tags:
  - "core"
  - "roles"
  - "cloud"
  - "hq:feature:f-places-touched-by-seat"
source: "Graview HQ feature:f-places-touched-by-seat"
---
