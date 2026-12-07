---
id: "bd555f5b-416d-4064-a338-fe2f92b3500d"
type: "change"
title: "A reply in Talk updates the way Talk remembers, as a new message does"
slug: "f-talk-reply-remembers-the-way"
intent: "From HQ feature:f-talk-reply-remembers-the-way (Nick decided 2026-12-06): since 0.2.29 only a new message updates the way Talk remembers for a seat; a reply inside a conversation does not. Asked: a reply sent by a way updates the remembered way too, so the next new message opens on the way the person last used."
acceptanceCriteria:
  - "After a reply sent by a way, the composer for the next new message opens on that way (unit test)"
  - "Typing still never moves the pressed way (the 0.2.29 tests still pass)"
priority: "medium"
tags:
  - "primitives"
  - "talk"
  - "hq:feature:f-talk-reply-remembers-the-way"
source: "Graview HQ feature:f-talk-reply-remembers-the-way"
---
