---
id: "8f6bcc9f-450d-45c3-81cb-1bcc152f3d01"
type: "change"
title: "The universe host reads a link's far changes as its writer, says \"can't walk there\", and keeps a far act from landing after it was reported refused"
slug: "f-universe-host-per-writer-links"
intent: "From HQ feature:f-universe-host-per-writer-links (Cloud's move onto UniverseHost on 0.2.45): security and reliability fixes for links between apps. A far change is read as whoever wrote the link; a store reports the far apps its values link, @* included, and who wrote each link; a host's link check is handed the writing seat and may answer later; a walk that can't be made is told apart from one that reached nothing; a far act that does not answer in time is unknown, not refused, and carries a key so it is made once."
acceptanceCriteria:
  - "A far change is said in the linking app as its link's writer sees it, and only on the records whose link that writer wrote (test)"
  - "A store says which apps its values link, @* values included, with kinds and writers, kept as values change and across a compaction (test)"
  - "A host's link check is handed the writing seat and awaited before the change applies; a served change waits for it (test)"
  - "A walk that can't be made answers walkable: false and the universe's reader null, apart from a walk that reached nothing (test)"
  - "A far act past its deadline is unknown, never refused, and one key is made once at the far door (test)"
priority: "high"
tags:
  - "graview"
  - "hub"
  - "core"
  - "linked"
  - "hq:feature:f-universe-host-per-writer-links"
source: "Graview HQ feature:f-universe-host-per-writer-links"
---
