---
id: "9ca7bd76-f77f-4d26-8873-6af2b0f2f1f9"
type: "change"
title: "An app's limits are data the framework declares and a host tiers by plan"
slug: "f-limits-as-data"
intent: "From HQ feature:f-limits-as-data, 0.3.x priming for larger apps (docs/larger-apps.md, D6 and section 7 item 9; feature:f-large-apps-framework, phase 3). How much an app may hold, how much one change may carry and how far a read pages become one shape, AppLimits on @graview/core/limits, with DEFAULT_LIMITS: records, graphBytes, tailOps, tailBytes, perOp { primitives, bytes }, seatWindow, historyPage, copyReach, fieldsPage. The scattered constants that are an app's limits read from it at their old values: HOST_WINDOW_MOST (500, a host kind's seat window), COPY_REACH (300) and FIELDS_MOST (200); the hub's fan-out budget (MOST), the agent's read bounds and a document's own caps are not an app's limits and stay where they are. A host hands its tier, any part of the shape, to the store (StoreOptions.limits, holdToLimits) or to ship (limits on liveProtocol, createStoreHandler, serveStore); a store held to limits refuses whole, with LimitError { code, limit, at } in a sentence, one op over perOp or a write that would take the app past records or graphBytes; tailOps and tailBytes are said, not refused. limitsUsage(store) measures what the app holds (graph bytes measured once, then moved by each change that lands) and describeApp says it. The store carries only the shape, DEFAULT_LIMITS and hooks (limits-hook.ts) that the entry fills when loaded, so a page carries none of the judging; historyPage is declared for a host and read by nothing yet; receive is not held (its ops were judged where they were made). No port, no index, no new memory per record; per-plan numbers are Nick's (feature:f-large-apps-cloud). Code: packages/core/src/limits.ts, packages/core/src/store.ts (heldTo, limitsUsage), packages/ship/src/live-protocol.ts."
acceptanceCriteria:
  - "An op over perOp (primitives or bytes) is refused whole with a LimitError that names the limit, the graph and the log as they stood and no subscriber told (core unit test, red without the store's check)"
  - "A write that would take the app past records or graphBytes is refused whole, a batch with it; taking records out under a lowered tier is kept (core unit test, red without the store's check)"
  - "A host's own ops (append) and applyPrimitives are held to the limits as acts are (core unit test)"
  - "A host's tier stands over every default it names and keeps the rest, perOp by its parts (core unit test)"
  - "Every moved constant keeps its old default: HOST_WINDOW_MOST 500, COPY_REACH 300, FIELDS_MOST 200 (core and ship unit tests)"
  - "describeApp says what the store holds against its limits when handed limitsUsage(store) (core unit test)"
  - "Over the wire a change past a tier is refused limit on the socket and 413 over HTTP, and the long-text ask is paged by the tier (ship unit test, red without the hold)"
  - "The hosted page's up-front bytes stay flat and no mistake guard fails (budget tests, hosted harness)"
priority: "high"
tags:
  - "core"
  - "ship"
  - "larger-apps"
  - "hq:feature:f-limits-as-data"
source: "Graview HQ feature:f-limits-as-data; docs/larger-apps.md (PR #1040), D6 and section 7 item 9"
---
