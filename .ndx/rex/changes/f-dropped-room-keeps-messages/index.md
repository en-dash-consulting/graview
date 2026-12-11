---
id: "319656d0-e033-4d62-bda4-0e95ae6f4a3b"
type: "change"
title: "A change that drops a room says what becomes of its messages, and they still fit"
slug: "f-dropped-room-keeps-messages"
intent: "From HQ feature:f-dropped-room-keeps-messages (Cloud's brief b-cloud-2026-12-10-took-0-2-38): planMigration keeps the framework's message records through a change, but a message said in a room the new declaration no longer has fails the message kind's room field, so a host that validates the result refuses the change. The plan should say what becomes of a dropped room's messages (kept readable under a stated room, or taken out and said in the plan's words, counted like talkTaken), and the records it leaves should fit the new declaration."
acceptanceCriteria:
  - "A change that drops a room holding messages yields a plan that says what becomes of those messages, in words (unit test)"
  - "The records the plan leaves validate against the new declaration: no message fails the room field (unit test)"
  - "The messages are where the plan says they are after the change is applied (unit test)"
priority: "high"
tags:
  - "core"
  - "hq:feature:f-dropped-room-keeps-messages"
source: "Graview HQ feature:f-dropped-room-keeps-messages"
---
