---
id: "0e630edf-82c3-4d32-a14c-1efb7a8bb59a"
type: "change"
title: "A host may say a linked app is closed to the reader"
slug: "f-universe-host-tells-denied"
intent: "From HQ feature:f-universe-host-tells-denied: since 0.2.46 the hub reads an app the reader may not open as an address with no app, so a linked record there reads as none. Cloud reads links through universeLinkedRecords and keeps showing \"no access\" there. A host option, UniverseHost.tellsDenied (default off), carries a Refused from appAt (or seatIn) to the linked answer as { denied: true }, as before 0.2.46; off, the local hub and preview keep reading none."
acceptanceCriteria:
  - "With tellsDenied on, a record, a search, a walk and many records at an app the reader may not open answer { denied: true }, found by appAt or in reach (test)"
  - "With tellsDenied off, they answer as an address with no app, as in 0.2.46 (test)"
  - "An address with no app answers none either way (test)"
  - "@graview/hub/runtime reaches no node: builtin and ./runtime/in-app none of the fan-out (existing tests)"
priority: "high"
tags:
  - "graview"
  - "hub"
  - "linked-records"
  - "hq:feature:f-universe-host-tells-denied"
source: "Graview HQ feature:f-universe-host-tells-denied"
---
