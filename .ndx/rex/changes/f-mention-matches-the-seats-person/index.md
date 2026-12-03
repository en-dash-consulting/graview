---
id: "5d7ae9f5-3955-477d-a1fe-d7ece016bc3e"
type: "change"
title: "A mention reaches the person a host's account is bound to"
slug: "f-mention-matches-the-seats-person"
intent: "From HQ feature:f-mention-matches-the-seats-person (Cloud brief b-cloud-2026-12-02-mentions). core's mentioned matcher compares subscription.who.id with the record ids mentionsIn returns. Cloud's subscribers are accounts (user:...) bound to person records through $seat, so a mention never matches. Ask: match against the record the subscriber's seat is bound to, and have mentionSubscriptions give who as that seat, so the rest of the subscription's checks run as that seat."
acceptanceCriteria:
  - "A subscription whose who is an account seat bound to a person record matches a message mentioning that record (unit test)"
  - "mentionSubscriptions gives who as the seat, so a person mentioning themselves is not told, and the subscription is judged as that seat (unit test)"
  - "A seat whose id is the person record itself (the framework's own apps) keeps matching as before (unit test)"
priority: "high"
tags:
  - "core"
  - "subscriptions"
  - "chat"
  - "hq:feature:f-mention-matches-the-seats-person"
source: "Graview HQ feature:f-mention-matches-the-seats-person"
---
