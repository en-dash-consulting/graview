---
id: "40db7da3-f833-4876-b3bb-e8c4c7fccecb"
type: "change"
title: "A request thread carries its status, and the host can hold back a message in the owners' room"
slug: "f-talk-request-status-and-moderation"
intent: "From HQ feature:f-talk-request-status-and-moderation (Cloud brief b-cloud-2026-12-02-talk-needs, item 4). Cloud keeps request statuses (open/planned/done) in its own table and says them back as a system reply; the panel has no status on an owners'-room thread to show. Moderation can keep a visitor's post out of owners' notifications but cannot hide it in the thread: the standard owners' room has no moderate roles and the host (system) has no act to hide a message. Ask: a status on an owners'-room thread the host may set, drawn by the panel; a system act to hide a message there."
acceptanceCriteria:
  - "The host (system) can set an owners'-room thread's status to open, planned or done, and the Talk panel draws it to the asker and the owners (unit test)"
  - "The host can hide a message in the owners' room with a system act; a hidden message is not shown to visitors or owners and is not notified (unit test)"
  - "Neither act is offered to a visitor or a member who is not an owner (unit test)"
priority: "medium"
tags:
  - "core"
  - "pages"
  - "talk"
  - "rooms"
  - "hq:feature:f-talk-request-status-and-moderation"
source: "Graview HQ feature:f-talk-request-status-and-moderation"
---
