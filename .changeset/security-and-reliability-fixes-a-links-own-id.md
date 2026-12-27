---
"@graview/core": patch
---

Security and reliability fixes for an act that names a link by its own id, in memory and through the storage port alike.

Compatibility: a seat that does not see every record asks for a link id of its own, as it does for a record's id: one ending `.<its mark>` (`seatMark`), as the ids minted for it do. Any other link id it asks for is refused as `invalid`, in one sentence. A link it may not see is not there for its acts to take away, by its id or by its ends. A seat that sees everything is answered as before, and a host needs no migration.
