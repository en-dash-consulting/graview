---
"@graview/core": patch
---

A storage port tells its host when it starts its history afresh. A change that finds the history the port keeps not whole at the head, as a port is left when an older Graview opens one a later version wrote, begins that history again from itself, and the history before it is no longer paged from the port. The port store now says so: `onHistoryReset` on its options is told where the history began before and where it begins now, and without it the port warns once a reset. Nothing else changes: the change is written as before, and a callback that throws is passed over. A fresh port, a fill from a checkpoint, a trim and an ordinary change say nothing.

Compatibility: new optional `PortStoreOptions.onHistoryReset`, called with `{ fromSeq, toSeq, reason }` (the type `HistoryReset`, from `@graview/core/storage`); a host that leaves it unset sees a `console.warn` where a port begins its history afresh, and needs no other change. From 0.4.17 a port no longer keeps the mark this version reads, so a port 0.4.17 or later has written and this version then opens begins its history afresh at its next change: its records, log and backups are kept, and the history before that point is no longer paged from the port. This version says so through `onHistoryReset`; 0.4.15 and earlier do the same without saying so.
