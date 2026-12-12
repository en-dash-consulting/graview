---
id: "6300f157-3a2c-408f-87bb-a56d80f0568a"
type: "change"
title: "A role's shape and a view's acts list room acts only where a room admits the seat"
slug: "f-acts-listed-only-where-a-seat-may-run-them"
intent: "From HQ feature:f-acts-listed-only-where-a-seat-may-run-them, left from #884 (rooms offered per seat everywhere): two act lists still named post-message, by name, to a seat a grant gave it but no room admits: the hub's per-role shape (shapeOf's sights) and a view's acts (a frame view's pushed acts, workerViewProps). Both leave every room act (isRoomAct) out for a seat roomsOpenToPrincipal gives no room, and keep it for a seat one room admits. shapeOf takes the host's talk so the rooms a host adds count, the hub's route passes its store's, and SHAPE moves to 3 so kept shapes are rebuilt."
acceptanceCriteria:
  - "The hub's per-role shape names no room act to a role no room admits, and names post-message to a role one room admits (unit test)"
  - "With the host's talk, the shape names post-message to a role only the host's rooms admit (unit test)"
  - "A frame view's pushed acts and a worker view's acts leave the room acts out for a seat no room admits, and keep post-message for a seat one room admits (unit tests)"
priority: "medium"
tags:
  - "hub"
  - "guest"
  - "hq:feature:f-acts-listed-only-where-a-seat-may-run-them"
source: "Graview HQ feature:f-acts-listed-only-where-a-seat-may-run-them"
---
