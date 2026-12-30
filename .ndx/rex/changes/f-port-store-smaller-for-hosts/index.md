---
id: "494324ef-014f-43f6-bfa5-73dcabf65de1"
type: "change"
title: "A host serving through its storage port loads only what it calls"
slug: "f-port-store-smaller-for-hosts"
intent: "A host that opens an app through its storage port and pages, counts and acts on it loads the store alone; the windows, finds and history, offers and previews, suggestions answered, a fill, a trim, a migration and the rebuilds are each an entry of their own, and the store alone refuses what it no longer carries the means to serve."
acceptanceCriteria:
  - "@graview/core/storage bundled for a host carries none of the port's parts (STORAGE_PARTS), and keeps to the budget 'a host serving through its storage port' (unit, tests/a-host-serving-through-its-storage-port-loads-none-of-its-parts.test.ts)"
  - "A host that is @graview/core/storage alone, run in a process of its own, opens, pages, counts and acts as the whole framework does (unit)"
  - "That host refuses to read or change a port a change to the app applies on (PortNotReady), refuses a port half filled from a checkpoint, and refuses to open a port an earlier version wrote without its declaration or a later one wrote in a format it does not read, in the whole framework's words (unit)"
  - "The port's conformance suite passes through the new entries (find, historyPage and trimLog on /storage/history and /storage/trim) (unit)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "budgets"
  - "hq:feature:f-port-store-smaller-for-hosts"
source: "Graview HQ feature:f-port-store-smaller-for-hosts"
---
