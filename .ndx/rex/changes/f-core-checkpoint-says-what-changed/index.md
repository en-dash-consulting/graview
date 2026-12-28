---
id: "efb3cc9e-7217-485c-a16c-499e02f35541"
type: "change"
title: "A checkpoint says which records it changed, in core"
slug: "f-core-checkpoint-says-what-changed"
intent: "A host that compacts with core alone writes only the checkpoint rows that changed, told by core as ship's compact() told it, and ship takes core's answer."
acceptanceCriteria:
  - "store.changedBy(checkpoint) and store.compact(checkpoint).changed name what a full diff of the snapshots before and after names: records edited, archived and brought back, removed and made, and each end of a link made or taken out (unit)"
  - "Links count by record, never by an id of their own, and the old rows with those written are the new checkpoint (unit)"
  - "A first checkpoint names every record; a checkpoint with nothing new, and one read back from storage, names none (unit)"
  - "Ship's Compaction.changed is core's answer, and its own test still holds (unit)"
priority: "medium"
tags:
  - "core"
  - "ship"
  - "storage"
  - "hq:feature:f-core-checkpoint-says-what-changed"
source: "Graview HQ feature:f-core-checkpoint-says-what-changed"
---
