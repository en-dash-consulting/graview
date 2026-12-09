---
id: "ac49e3a9-200b-4ec6-9539-8dc8e6c74213"
type: "change"
title: "Merging a record keeps the target's own one-to-one links"
slug: "f-merge-keeps-target-links"
intent: "From HQ feature:f-merge-keeps-target-links (the iOS agent, 2026-12-09): merge-<kind> moves the merged record's partOf (cardinality one) onto the target, so merging a Cloud feature into an iOS one refiles the iOS feature under area-cloud. A merge keeps the target's own value for a one-to-one relation and moves only many-relations and links the target lacks; what it drops is said."
acceptanceCriteria:
  - "merge-<kind> keeps the target's value of a cardinality-one relation and moves the merged record's only when the target has none (core unit test)"
  - "Many-relations move as today, without duplicates"
  - "The merge's sentence names each link it dropped"
  - "Undo restores both records and every link"
priority: "medium"
tags:
  - "core"
  - "tidying"
  - "hq:feature:f-merge-keeps-target-links"
source: "Graview HQ feature:f-merge-keeps-target-links"
---
