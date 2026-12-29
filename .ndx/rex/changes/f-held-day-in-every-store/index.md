---
id: "e8e991c8-1f1a-4243-ab86-c01d3b4441a6"
type: "change"
title: "One act reads one instant in every store, and a workflow's acts read the run's"
slug: "f-held-day-in-every-store"
intent: "Every act reads one instant, not only one run on a port's working set: a plain store holds the instant its apply, preview or host change began at for that change alone, a change can be handed the instant it is made at (ApplyOptions.at), and a workflow's act steps are made at the run's own instant, so $today, $now, now() and a following kind's values never stamp two days."
acceptanceCriteria:
  - "A plain store's act begun before midnight and stamped after it stamps $today, $now and now(), and the following kind's today() and now(), at the instant apply began (unit)"
  - "The next act in that store reads the clock again (unit)"
  - "A plain store's preview of an act stamps what the apply would, at the instant the preview began (unit)"
  - "applyAll, previewAll and applyPrimitives handed `at` stamp the act and what follows it at that instant, whatever the clock says (unit)"
  - "A workflow run asked to run as if at a moment stamps its act steps' $today and $now, and the following kind's values, at that moment (unit)"
  - "A workflow run whose day turns while it runs stamps the instant it began at (unit)"
priority: "medium"
tags:
  - "core"
  - "workflows"
  - "hq:feature:f-held-day-everywhere"
source: "Graview HQ feature:f-held-day-everywhere"
---
