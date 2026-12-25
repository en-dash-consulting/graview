---
id: "f9a49ff1-2932-498b-9124-d2fb87a9a9f5"
type: "change"
title: "A key held within a relation costs a bounded number of reads per write through a port"
slug: "f-unique-within-a-relation-read-budget"
intent: "A write of a value held unique within a relation reads, through a storage port, the holders of the value in the writer's own scopes alone, however many other scopes hold it, and answers as the store in memory does."
acceptanceCriteria:
  - "A ticket in no team takes a key ten thousand teams hold, alike in memory and through a port, and the port reads no more than where ten teams hold it (unit)"
  - "A ticket of one team is judged among its own team's tickets alone, with as many reads as where ten teams hold the key (unit)"
  - "F kept by scope follows a move, a leave, a team removed, an archive and a bring-back, alike in memory and through a port (unit)"
  - "A port written before a key was held within a relation builds F by scope again alone, and holds what a port written under the relation from the start holds (unit)"
priority: "medium"
tags:
  - "core"
  - "storage"
  - "unique"
  - "hq:feature:f-unique-within-a-relation-read-budget"
source: "Graview HQ feature:f-unique-within-a-relation-read-budget"
---
