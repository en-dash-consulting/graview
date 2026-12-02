---
id: "7280f537-f46e-44d9-9958-b8f2a1b3a79f"
type: "change"
title: "With chat off, an app's own message acts stay: isRoomAct asks whether the act is the rooms' own"
slug: "f-room-act-is-the-rooms-own"
intent: "From HQ feature:f-room-act-is-the-rooms-own (Cloud brief b-cloud-2026-12-01-took-0-2-21). core's isRoomAct matches post-message, edit-message and remove-message by name, so a store opened with chat: false refuses and hides them for an app that declares its own `message` kind (its derived edit-message/remove-message and its own post-message), which Graview allows with the ai-room-kind-taken warning. isRoomAct should ask whether the act is the rooms' own (isRoomsOwn), so chat: false takes only the framework's room acts. Cloud then drops its interim gate on the framework's message kind."
acceptanceCriteria:
  - "A store opened with chat: false keeps post-message, edit-message and remove-message for an app that declares its own message kind, offering and applying them (unit test)"
  - "A store opened with chat: false still refuses and hides the framework's own room acts (unit test)"
  - "Tools and the actions strip agree with the store on both (unit test)"
priority: "high"
tags:
  - "core"
  - "rooms"
  - "chat"
  - "hq:feature:f-room-act-is-the-rooms-own"
source: "Graview HQ feature:f-room-act-is-the-rooms-own"
---
