---
"@graview/core": patch
"@graview/ship": patch
---

Security and reliability fixes to the Google Calendar sync. A calendar event keeps the privacy it has in Google.

Compatibility: a Google connection that is paused or not started still holds what it kept as Busy, from the state it saved (`busyGuard`, new on `@graview/core/sync`; `runConnections` installs it). Removing a record kept as Busy removes it from the app only: no delete is sent, the history says so once, and the connection keeps its link (`RemoteLink.removedHere`). The op that keeps a record as Busy says so (`Operation.keptBusy`, `ApplyOptions.keptBusy`).
