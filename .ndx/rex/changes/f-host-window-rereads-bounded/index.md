---
id: "dc05bff4-6cab-4553-8cde-b8b0215df65a"
type: "change"
title: "A seat's window past the cut re-reads its linked host records within a bound"
slug: "f-host-window-rereads-bounded"
intent: "Each socket with a cut window re-reads every host record its served records link past the cut on every reread, with no upper bound, and after a publish a reader's link past the cut can read as not read until the next reread. Bound the reread with a named cap, reread only what changed or grew old, keep the rest from the last read, and read a reader's newly published links right after a publish, keeping sight exactly as before: only links on records the seat is served, read as the seat."
acceptanceCriteria:
  - "A reread reads at most the named cap of host records, rereading what changed or grew old first, and keeps the rest from the last read (unit test)"
  - "A link past the cut reads by name right after a publish, before the next reread (unit test)"
  - "No host record is read for a link on a record the seat is not served (unit test)"
priority: "high"
tags:
  - "ship"
  - "sight"
  - "hq:feature:f-host-window-rereads-bounded"
source: "#1037, 0.3.13"
---
