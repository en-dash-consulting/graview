---
id: "499f8989-a179-49c2-be0f-73db9f9a966e"
type: "change"
title: "A view and a computed value read a linked record in another app, and walk on from it, as whoever is looking"
slug: "f-linked-records-in-views"
intent: "From HQ feature:f-linked-records-in-views (Nick, 2026-12-09, building En Dash HR, whose departures link to people in En Dash Org; request a-relation-to-a-kind-in-another-app...). (1) A worker view gets only the linked id; the linked record's fields aren't handed, and reads.edges refuses the cross-app relation. (2) Computed values that walk a linked relation (person.name) come through null in views. (3) out()/in() can't walk on from the linked record, so a departure can't list what that person owns in the other app. The Cloud half (resolving for the owner, workspace assets) is feature:f-linked-records-in-views-cloud. The host supplies the reader (LinkedRecords / linkedRecordsOver on @graview/core/linked)."
acceptanceCriteria:
  - "A view's manifest may read a cross-app relation in reads.edges; graview view check accepts it and the host hands each linked record's fields as the viewer sees them, or a no-access marker (guest unit test)"
  - "A computed value or rule that walks a cross-app relation (person.name) reads the far record through the host's LinkedRecords, in views, pages and graview check alike (core unit test)"
  - "out()/in() continue from a linked record inside its own app, as the viewer, so a departure can list what its person owns there (core unit test)"
  - "graview serve and graview preview, with two local apps, show the far record's name on a view and a page (a harness claim)"
  - "The graview-linked-records skill teaches reading and walking a linked record in a view"
priority: "high"
tags:
  - "core"
  - "guest"
  - "linked"
  - "hq:feature:f-linked-records-in-views"
source: "Graview HQ feature:f-linked-records-in-views"
---
