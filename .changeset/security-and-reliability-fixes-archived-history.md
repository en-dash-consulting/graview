---
"@graview/core": patch
---

Security and reliability fixes for archived history.

Compatibility: `archivedSeenBy` and `archiveFrom` on `@graview/core/seat` ask for `@graview/core/publishing` to be loaded when the app publishes, as a reader's view of it does; a host that loads `@graview/ship` already has it.
