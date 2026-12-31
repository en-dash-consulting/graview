---
"@graview/core": patch
---

Security and reliability fixes to the Google Calendar sync. A calendar event keeps the privacy it has in Google.

Compatibility: an event the calendar shares as busy only comes in as Busy unless the connection sets `privateEvents: "details"`; only a change to its times is sent back to it, and removing its record here does not delete it in Google. The Google transport's cursor now carries a stamp, so a connection's first pass after this version reads its calendar whole once. `busyPass` is new on `@graview/core/sync`.
