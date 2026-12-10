---
id: "17eaf2f5-dca5-4c4e-970a-f71dd0d3cd97"
type: "change"
title: "Every surface that knows its seat offers it the rooms it may use"
slug: "f-rooms-offered-per-seat-everywhere"
intent: "From HQ feature:f-rooms-offered-per-seat-everywhere: after post-message's own tool and refusal, every other surface that knows its seat (describeApp asked as a seat, the hub's in-app route, a workflow's model step and another app's shape as a run reaches it) says the rooms that seat may use, through the same rule (roomsOpenTo, roomsOfferedIn); surfaces that know no seat (docs, the conformance snapshot) offer the room as plain words."
acceptanceCriteria:
  - "describeApp asked as a seat names only the rooms it may use, and every room asked as nobody (unit test)"
  - "The hub's route offers post-message only to a seat a room is open to (unit test)"
  - "Another app's shape, as a workflow run reaches it, and a model step offered its post-message, list only the rooms the run's actor may use, and leave the act out where it may use none (unit test)"
  - "The generated docs and the conformance tool schemas name no room (unit test)"
priority: "high"
tags:
  - "core"
  - "tools"
  - "hub"
  - "hq:feature:f-rooms-offered-per-seat-everywhere"
source: "Graview HQ feature:f-rooms-offered-per-seat-everywhere"
---
