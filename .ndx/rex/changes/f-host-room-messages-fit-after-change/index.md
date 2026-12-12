---
id: "718b7f91-bcc9-497e-bf67-18fbee0a89e6"
type: "change"
title: "A change that adds the app's own whole-app room says what becomes of the host's everyone messages, and they still fit"
slug: "f-host-room-messages-fit-after-change"
intent: "From HQ feature:f-host-room-messages-fit-after-change (found building #887): with host talk on, messages sit in the host's standard everyone room. A change that adds the app's own whole-app room makes talkRooms leave everyone out, so those messages no longer fit the message kind's room field, and planMigration says nothing because it does not know the host's rooms. Hand the plan the host's talk options (optional), judge messages against talkRooms of the new declaration, and move them into the app's new whole-app room, said per room and counted (talkMoved), or take them out and say so where no room stands in."
acceptanceCriteria:
  - "A change that adds a whole-app room to an app whose messages are in the host's everyone room yields a plan that says what becomes of them, and the result validates against withTalk(after, true) (unit test)"
  - "A change that adds no whole-app room leaves the everyone messages alone (unit test)"
  - "Without the host's talk options the plan is as it was (unit test)"
priority: "high"
tags:
  - "core"
  - "hq:feature:f-host-room-messages-fit-after-change"
source: "Graview HQ feature:f-host-room-messages-fit-after-change"
---
