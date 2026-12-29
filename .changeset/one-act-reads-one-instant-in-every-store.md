---
"@graview/core": patch
"@graview/tools": patch
---

Every act reads one instant, wherever it runs. A plain store now holds the instant an `apply`, `applyAll`, `preview`, `previewAll` or `applyPrimitives` began at for that change alone, as a port's working set already did: its acts' `$today`, `$now` and `now()`, the values a kind that follows what it changed works out, and the day its rules are judged on are read once, so a change that crosses midnight no longer stamps two days. `ApplyOptions.at` (and `PortStore.applyAll`'s `at`) hands a change the instant it is made at, and a workflow's act steps are made at the run's own instant (the moment it was asked to run as if at, or the one it began at), so what they stamp is the day the run's `$today` says.

Compatibility: `ApplyOptions` and `PortStore.applyAll` take an optional `at` (milliseconds since the epoch). It moves what a change stamps and the day an act's own condition reads; the app's invariants are still judged on the store's own day, and each op's time is still the store's clock. Inside one change in a plain store, `$now` and `now()` are the instant the change began rather than the clock as each value was stamped, and a workflow's acts on its own app stamp the run's instant rather than the wall clock's; an act a step asks of another app, and a suggestion accepted later, stamp when that app makes it. A change a page sends to a server is still made at the server's clock.
