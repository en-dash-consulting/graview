---
id: "f57ddae2-2fb6-43f8-8f46-0a40856d1ce3"
type: "change"
title: "Every tool surface and describeApp offer a seat only the rooms it may use"
slug: "f-rooms-offered-per-seat-everywhere"
intent: "From HQ feature:f-rooms-offered-per-seat-everywhere: describeApp with a seat, the hub's in-app route, a workflow's model step and another app's shape as a run reaches it offer post-message's room from the one rule the agent tool surface uses, and leave the act out for a seat that may use no room. Surfaces that know no seat (generated docs, conformance schemas) name no room."
acceptanceCriteria:
  - "describeApp(app, { as }) names only the rooms that seat may use; without as, every room (unit test)"
  - "The hub's in-app route, a workflow model step and farAppShapeOf offer room from roomsOfferedIn and leave post-message out for a seat with no room (unit tests)"
  - "Generated docs and conformance tool schemas name no room (unit test)"
priority: "high"
tags:
  - "core"
  - "tools"
  - "hub"
  - "hq:feature:f-rooms-offered-per-seat-everywhere"
source: "Graview HQ feature:f-rooms-offered-per-seat-everywhere"
---
