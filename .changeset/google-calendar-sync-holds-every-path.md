---
"@graview/core": patch
"@graview/ship": patch
"@graview/tools": patch
---

Security and reliability fixes to the Google Calendar sync.

Compatibility: new on `@graview/core/sync`, `busyGuard`; new on `@graview/ship`, `holdKeptBusy`, which a host that opens a store outside `runConnections` calls with the connections' saved state. New fields: `RemoteLink.removedHere`, `Operation.keptBusy` and `ApplyOptions.keptBusy`.
