---
id: "b75ed323-42b9-4430-8415-0bb539a7896b"
type: "change"
title: "A seat reads a log with visitors in it in what is new"
slug: "f-visitor-ops-keep-the-fast-seat-view"
intent: "Once a signed-out visitor has done something, a seat's view of the log costs what is new to it as the log grows, not a read of the whole log on every act; and a seat's view serves each read as the seat may see it."
acceptanceCriteria:
  - "Over a log with a visitor's op in it, five acts read by four seats through log.all(), logSeenBy and log.opsFrom read under 200 of the old ops' fields, where a whole read is thousands (unit)"
  - "What a seat is served of a growing log, read now and then or every act, by a seat new or old, equals what a reading from nothing serves (unit)"
  - "A log cut back and grown again is served again from where it was cut (unit)"
  - "A subscriber to a seat's view is told what that seat is served (unit)"
  - "Every test of #1119 still passes (unit)"
priority: "high"
tags:
  - "core"
  - "performance"
  - "visitors"
  - "hq:feature:f-visitor-ops-keep-the-fast-seat-view"
source: "Graview HQ feature:f-visitor-ops-keep-the-fast-seat-view"
---
