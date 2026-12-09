---
"@graview/core": patch
"@graview/skills": patch
---

A merge keeps the kept record's own one-to-one links. `merge-<kind>` moved every link of the merged record onto the one kept, so a relation of `cardinality: "one"` was overwritten: merging a feature filed under one area into a feature filed under another refiled the kept feature under the merged one's area. The kept record now keeps its own value of each relation of one, and the merged record's moves only where the kept one has none; relations of many move as before, never doubled, and links into the merged record move to the kept one. What a merge drops is said in its sentence ("Merge Sync drafts (Cloud) into Sync drafts (iOS), dropping its part of Cloud (Sync drafts (iOS) keeps iOS)"), and undo puts both records and every link back. It is decided as the seat sees the kept record: a value the seat may not see is replaced, as connecting another replaces one, so what it is told and what is done agree. The `graview-tidying` skill and `graview docs` say so. Held by a unit test of core (`a-merge-keeps-the-kept-records-own-one-links`).

Compatibility: ops and primitives, stored formats, the wire, and the declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged; `merge-<kind>` takes the same `{ id, into }`, and its sentence names each link it drops. A merge into a record that already holds a relation of one leaves that link as it was rather than replacing it, unless the seat may not see it.
