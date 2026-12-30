---
"@graview/core": patch
---

Security and reliability fixes to acts asked through the port with `ifUnchangedSince`. An answer more than a thousand changes old is asked to look again. `@graview/core/storage`'s declarations are whole again for a host that checks them (`skipLibCheck: false`).

Compatibility: an act asked with `ifUnchangedSince` more than a thousand changes back is refused `ChangedSince`; ask `may` or `preview` again for a fresh answer.
