---
id: "afa8f7ca-658f-4dd3-9ce1-30c91e0a2e9d"
type: "change"
title: "A count says how many records a seat sees, whether that is exact, and as of which seq, led by the seat's sight and kept to a budget"
slug: "f-sighted-count"
intent: "Priming for 0.4's larger apps (docs/larger-apps.md section 7 item 7; D3, D5, D8): one sighted count, countSeen(store, seat, { kind, where?, linkedTo? }) answering { count, exact, asOf } over today's memory graph, so the hub's facts, the pages' counts and the city's districts stop depending on where records live. It leads with the seat's sight: a kind seen whole from the kind's count (N), a via sight from the seat's own record's links (E), any other sight from the kind (K) with each record judged as the seat is served it; today's graph has no index by maker or field, so own and where read the kind. Every count reads at most COUNT_BUDGET records at every size, and one cut there says exact: false, said as 'at least n'. No index, no counter, no new memory."
acceptanceCriteria:
  - "countSeen counts exactly what each seat of every sight variant is served of each kind, as of the store's served seq, and a count that bypassed sight would differ (tests/a-count-says-what-a-seat-sees.test.ts)"
  - "A filter is held to the record as the seat is served it: a field kept from the seat matches nothing; a count around a record the seat may not see is 0 (tests/a-count-says-what-a-seat-sees.test.ts)"
  - "A count past its budget says exact: false and a number no greater than the seat sees; a kind seen whole is counted with no record read, and a via sight within the seat's own links (tests/a-count-says-what-a-seat-sees.test.ts)"
  - "The differential oracle holds countSeen to one answer over a store rebuilt from its log, and to the whole-graph count for every sight variant at 400 and 1,000 records (tests/every-surface-answers-the-same-over-a-store-rebuilt-from-its-log.test.ts)"
  - "The hub's facts count through it and name the kinds cut in atLeast; the Graverse says such a count as 'at least n' (tests/a-count-says-what-a-seat-sees.test.ts, packages/graverse/tests/unit/the-graverse-says-a-cut-count-is-at-least.test.ts)"
  - "The census of whole-app reads goes down: hub 6 to 5, pages 30 to 28, core unchanged (docs/larger-apps-census.json)"
priority: "high"
tags:
  - "larger-apps"
  - "0.4"
  - "performance"
  - "hq:feature:f-sighted-count"
source: "Graview HQ feature:f-sighted-count; docs/larger-apps.md (design/larger-apps-0-4, third cut) section 7 item 7"
---

## What moved onto it

- The hub's facts (`packages/hub/src/runtime/facts.ts`): each kind's count and the records its sketch reads come from `readSeen`; a count cut at its budget is named in `AppFacts.atLeast`. A cloud's kinds count through `countSeen`.
- The Graverse page says a cut count, and every total it is part of, as "at least n".
- The routed face: the district names on the city (`one-place-city.tsx`), the boards (`one-place.tsx`), the Connections page's kinds (`kindMap`) and "See all" (`router.tsx`).
- `describePlace` asks whether a seat sees anything besides its own record through `readSeen`.

Nearby has no "+n via" chip yet (0.4.3 draws it); `countSeen`'s `linkedTo` ask is what it will read. A list's header counts the members the list already holds, on this side of the horizon, so it stays as it is.

## Follow-ups from review (#1056)

- A host-backed kind's window says `exact: true` even where the host cut it; it should say what the host's count says.
- `kindMap` counts every kind even for a caller that reads only the relations; a relation-only caller should not pay for the counts.
- The hub's time budget is not charged for count reads; a count should spend from the same budget as the reads around it.
