---
"@graview/core": patch
"@graview/ship": patch
"@graview/tools": patch
---

Security and reliability fixes to the Google Calendar sync. A calendar event keeps the privacy it has in Google.

Compatibility: what a Google connection keeps as Busy is held while the connection is paused or not started, and where `graview apply` and `graview mcp` open the store, from the state the connection saved (`busyGuard`, new on `@graview/core/sync`; `holdKeptBusy`, new on `@graview/ship`). Removing a record kept as Busy removes it from the app only: no delete is sent, the history says so once, and the connection keeps its link (`RemoteLink.removedHere`). The op that keeps a record as Busy says so (`Operation.keptBusy`, `ApplyOptions.keptBusy`, recorded for a system author only).
