---
id: "0aa420af-53db-4033-8806-5f663dcdc1fc"
type: "change"
title: "Activity's digest and take-back judge a message act by the act, not its name"
slug: "f-message-acts-judged-by-the-act"
intent: "From HQ feature:f-message-acts-judged-by-the-act, left from feature:f-room-act-is-the-rooms-own (PR #767). packages/core/src/ops/digest.ts leaves a batch made only of post-message/edit-message/remove-message out of Activity's digest by name, so an app's own message acts never reach it; packages/pages/src/take-back.tsx treats any post-message op as a chat post."
acceptanceCriteria:
  - "An app's own message kind's acts appear in Activity's digest (unit test)"
  - "An app's own post-message takes back as an ordinary act (unit test)"
  - "The framework rooms' acts keep their treatment in both (unit test)"
priority: "medium"
tags:
  - "core"
  - "pages"
  - "rooms"
  - "hq:feature:f-message-acts-judged-by-the-act"
source: "Graview HQ feature:f-message-acts-judged-by-the-act"
---
