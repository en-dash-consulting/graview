---
id: "66f9d160-fc80-4835-a30b-be5cd5b153f7"
type: "change"
title: "A host answers a frame view's acts: hostActs and visitorActs"
slug: "f-frame-host-acts-hook"
intent: "A host can send a frame view's acts through its own door and tell the frame what it answered, and a frame runs for somebody who has not joined only the acts its manifest lists, granted them by name, from their press."
acceptanceCriteria:
  - "An act the host takes is handed to hostActs.run, not the store, and the frame is told the host's answer (unit)"
  - "A reason the protocol does not know is said as refused, and a host that throws as failed, naming nothing it threw (unit)"
  - "At most MOST_HOST_ACTS_WAITING wait at once; once the view is gone the host's signal is aborted and its answer told nobody (unit)"
  - "A signed-out visitor's act not in visitorActs is refused undeclared, and one with no press press-only, the host never asked (unit)"
  - "A visitor is told of the listed acts alone in props.acts (unit)"
  - "checkFrameView refuses a visitorAct that is no act, or is granted visitor only through a grant to everybody (unit)"
priority: "high"
tags:
  - "guest"
  - "hq:feature:f-frame-host-acts-hook"
source: "Graview HQ feature:f-frame-host-acts-hook"
---
