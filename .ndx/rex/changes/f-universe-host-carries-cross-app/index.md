---
id: "3b09c62d-28cf-4035-b41f-6f98fa991265"
type: "change"
title: "The hub's host interface carries Cloud's cross-app work: readers outside a seat, reach by address, linked search, batch reads, change notices and far writes; route never hints at a hidden field"
slug: "f-universe-host-carries-cross-app"
intent: "From HQ feature:f-universe-host-carries-cross-app (Cloud's brief b-cloud-2026-12-14-universe-host-step-3; Graverse step 3). On @graview/hub 0.2.42 Graview Cloud moved route behind its UniverseHost, but its linked records, far changes and far workflows could not move: the interface admitted only a person's listable reach, had no write and no host-to-host notice. Route keeps preferring an act that would change something (Nick 2026-12-14), judged only on fields the seat is served. Readers outside a universe (a visitor, an app-domain session, a linking app's owner as the host's own process) are seats admitted to `linked` and `far`; `appAt` finds an app by its address; the `linked` question searches with core's search and drops archived records, and reads many records at once (`refs`); `tellLinkers` and `readForLinks` carry far changes to the apps that link them; `universeFarApps` answers a workflow's `FarApps` over any host, with `act`, `mayChange` and the `acts` question. Done when Cloud can move linked.ts, far-changes.ts and far-workflows.ts behind its host with their suites unchanged."
acceptanceCriteria:
  - "Route's preference for an act that would change something holds where the seat sees the field, and gives no hint where the field is kept from the seat (route-prefers-a-change-judged-only-on-what-the-seat-is-served.test.ts)"
  - "A reader outside a universe reads a public app no reach lists, found by its address, as a visitor is served it, and is refused describe, find and route while admitted to linked (a-reader-outside-a-universe-reads-a-far-app-found-by-its-address.test.ts)"
  - "A link's search across apps finds by any field the seat may read, ranked as the far app's own search, never an archived record, and matches nothing by a field kept from the seat (a-link-search-across-apps-is-the-far-apps-own-search.test.ts; core a-link-is-found-by-the-far-apps-own-search-and-never-archived.test.ts)"
  - "Many linked records are read in one question per app, each answered in the order asked as the seat sees it, denied for an app the seat may not open (many-linked-records-are-read-in-one-question-per-app.test.ts)"
  - "A far change is told to each app that links it, naming only the fields its reader may see; a reader who may no longer open the app makes the linking app forget; a link just set is read the same way (a-far-change-is-told-to-each-app-that-links-it-as-its-reader-sees-it.test.ts)"
  - "A workflow step acts in another app through the universe: applied where the seat consents, suggested for an editor, denied in the host's words, not reached where it may not open, each act a step of the plan (a-workflow-step-acts-in-another-app-through-the-universe.test.ts)"
  - "Every new answer crosses a Workers RPC call as plain data, and the in-app end still reaches none of the fan-out (what-the-hub-hands-out-crosses-a-workers-rpc-call.test.ts, hub-runtime-reaches-no-node-builtin.test.ts)"
priority: "high"
tags:
  - "hub"
  - "core"
  - "hq:feature:f-universe-host-carries-cross-app"
source: "Graview HQ feature:f-universe-host-carries-cross-app"
---
