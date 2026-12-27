---
id: "58f1dfc7-9088-489f-aa23-f353e246b482"
type: "change"
title: "An app's act may not take a name the store or a room answers"
slug: "f-refuse-shadowing-store-acts"
intent: "An app's own act under keep-link, vote-suggestion, propose-changes, or a room's post, edit and remove where the app declares no rooms, is refused with another name to take, while a document that already holds one still loads, warned."
acceptanceCriteria:
  - "graview check of an app in code refuses its own act under each of those names (store-act-taken), with another name to take (unit)"
  - "An app that declares rooms is told of a room's acts once, by room-act-taken (unit)"
  - "An edit that adds such an act is refused, and an act renamed with its kind never becomes one (unit)"
  - "The checked compile refuses a document that gains one over the version it follows, and compiles one that already holds it, warned (unit)"
  - "A store opened over such an app keeps the app's own act; chat-off-takes-only-the-frameworks-room-acts and activity-judges-a-message-act-by-the-act still pass (unit)"
priority: "medium"
tags:
  - "core"
  - "check"
  - "hq:feature:f-refuse-shadowing-store-acts"
source: "Graview HQ feature:f-refuse-shadowing-store-acts"
---
