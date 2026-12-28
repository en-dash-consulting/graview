---
id: "3b5d5985-b28b-4a7a-9022-24009ed91696"
type: "change"
title: "A seat's view holds only what it reads"
slug: "f-seat-view-proxies-hold-nothing"
intent: "Security and reliability fixes for a seat's view of the store."
acceptanceCriteria:
  - "A seat's view, its graph and its log, printed or serialized, show no record the seat may not see, no other visitor's key and nothing the store keeps for itself (unit)"
  - "A seat's view, its graph and its log hold no key of their own and say no property's descriptor, and `in` answers only what they read (unit)"
  - "A seat's view reads as nothing a part of the store, its graph or its log that no list names, and refuses what reads the whole store (unit)"
  - "A seat's view answers of a record it may not see as of one the store does not hold (unit)"
  - "What a seat's view hands on of the store's settings is a copy, and changing it changes nothing in the store (unit)"
  - "A seat's view hands its own seat's mark and no other's (unit)"
  - "The key a seat's view answers with whose view it is is never among what the view lists (unit)"
priority: "high"
tags:
  - "core"
  - "sight"
  - "hq:feature:f-seat-view-proxies-hold-nothing"
source: "Graview HQ feature:f-seat-view-proxies-hold-nothing"
---

Security and reliability fixes.
