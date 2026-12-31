---
"@graview/core": patch
---

Security and reliability fixes to the Google Calendar sync.

Compatibility: a Google connection takes `privateEvents: "busy" | "details"` (default `"busy"`). The Google transport's cursor now carries a stamp, so a connection's first pass after this version reads its calendar whole once. `busyPass` is new on `@graview/core/sync`.
