---
id: "81e1de71-753e-4b64-944d-3a95109f86fa"
type: "change"
title: "Posting in a room names only the rooms the seat may use"
slug: "f-room-refusal-names-only-seat-rooms"
intent: "From HQ feature:f-room-refusal-names-only-seat-rooms: what post-message tells a seat about an app's rooms, in its refusal and in its tool, should be only the rooms that seat may read or post in. One rule (roomsOpenTo) says which, and both read it."
acceptanceCriteria:
  - "A post to a room the app does not have, by a seat a declared room excludes, is refused without naming that room, and names the rooms the seat may use (unit test)"
  - "An agent's post-message tool offers the same rooms, from the declaration and from a store, and is not offered to a seat that may use none (unit test)"
priority: "high"
tags:
  - "core"
  - "tools"
  - "hq:feature:f-room-refusal-names-only-seat-rooms"
source: "Graview HQ feature:f-room-refusal-names-only-seat-rooms"
---
