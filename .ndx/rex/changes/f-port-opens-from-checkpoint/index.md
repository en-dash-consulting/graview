---
id: "2a42f0c3-0ac8-4c89-9989-ba84b2d88dcb"
type: "change"
title: "A port is filled from a checkpoint and the ops after it"
slug: "f-port-opens-from-checkpoint"
intent: "An app whose memory store was compacted, its older ops archived and perhaps written under an older declaration, moves onto a storage port from its checkpoint and tail, in bounded resumable steps, and answers every seat as the compacted store does, losing no decline."
acceptanceCriteria:
  - "Over seeded worlds, a port filled from a checkpoint and the tail holds, range by range, what a port that replayed the whole log and was trimmed at the same seq holds, ranks read as their places in order, and the same log from the horizon (unit, memory and SQLite ports)"
  - "Each of five seats (keeper, member, reader, a maker who sees her own, an agent) is listed, counted and served each record as on the replayed port, and sees the records the compacted memory store serves it (unit)"
  - "What a person declined, behind the checkpoint or after it, refuses the app's own actor and an agent in the compacted store's words (unit)"
  - "An undo behind the checkpoint is refused in the compacted store's words, and a catch-up from before it serves every record held again (unit)"
  - "A fill writes in steps of about the rows asked, each one batch, and a step that fails goes on to the same bytes (unit)"
  - "A port that holds anything, a checkpoint of undeclared kinds or links, and one that does not keep each part, named, are refused before anything is written; store.checkpoint marks a checkpoint whole (unit)"
  - "Filled with incomplete, no seat is served more than the store holding the whole log serves it, and the port says what it does not carry, on every open after (unit)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "hq:feature:f-port-opens-from-checkpoint"
source: "Graview HQ feature:f-port-opens-from-checkpoint"
---
