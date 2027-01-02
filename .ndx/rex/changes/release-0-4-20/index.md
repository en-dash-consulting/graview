---
id: "dea0f934-a21b-426d-9cf0-fa4094e023db"
type: "change"
title: "Release 0.4.20"
slug: "release-0-4-20"
intent: "What the 0.4.20 batch (batch/0-4-20, #1286) carries: #1274 (Graview Cloud's worker wins back about 4.5 KB by loading what it reaches at once), #1277 (a sighted seat's log grows at the cost of the change), #1279 (the keyboard stays where a person puts it), the additions `StoreOptions.knownSeats` and `keptAsWritten`, and #1275, #1276, #1280, #1281, #1283, #1284 and one batch fix (security and reliability fixes)."
acceptanceCriteria:
  - "**A sighted seat's log grows at the cost of the change: at 100,000 ops a change takes about 1.5 ms, not 65 ms.**"
  - "**On a phone the keyboard stays closed when it is closed right after sending, and Escape on Cancel in a place's lens sheet leaves the keyboard somewhere.**"
  - "**Graview Cloud's worker carries about 4.5 KB less before the fixes.**"
  - "**A host may pass `StoreOptions.knownSeats`, and reads `keptAsWritten`; nothing a host used before changes.**"
  - "**Security and reliability fixes.**"
shippedIn: "0.4.20"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.4.20"
---
