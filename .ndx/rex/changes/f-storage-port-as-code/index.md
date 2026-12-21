---
id: "a179754d-00a8-4ece-9f4d-237e1c409204"
type: "change"
title: "The storage port, its seams and the window types are published as code, with a conformance suite both shipped ports pass"
slug: "f-storage-port-as-code"
intent: "From HQ feature:f-storage-port-as-code, section 7 item 5 of the agreed 0.4 design (docs/larger-apps.md on design/larger-apps-0-4). Contracts land first, as code, before any breadth work: the synchronous ordered-key port (D1, D2), core's key codec and the key layouts of section 2's indexes, the named seams and what a windowed read answers (D3, D5), a conformance suite any host runs against its own port, and a memory port and a SQLite port that pass it. Nothing in the store reads through it yet."
acceptanceCriteria:
  - "@graview/core/storage exports StoragePort (get, scan, batch with expect.head, formats) and its Write (put, delete, deleteRange), on no page"
  - "The key codec orders numbers by value, strings by code point and an indexed text field by the folded order, and decodes every key to the tuple it was written from"
  - "Each of section 2's indexes has a key layout in a range of its own, so one range delete drops one index"
  - "The seams scanKind, countKind, edgesOf and logPage are typed with a reason, with Count, Page, Cursor, a window declaration and NeedRecords"
  - "@graview/core/storage/conformance runs as a host's vitest suite; it fails a port that orders wrongly, applies a batch write by write or ignores expect, on the claims each breaks"
  - "memoryPort and a SQLite port over node:sqlite each pass the whole suite"
  - "docs/storage-port.md says how a host writes and proves a port"
priority: "high"
tags:
  - "core"
  - "storage"
  - "larger-apps"
  - "hq:feature:f-storage-port-as-code"
source: "Graview HQ feature:f-storage-port-as-code"
---
