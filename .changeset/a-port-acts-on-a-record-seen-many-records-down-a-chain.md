---
"@graview/core": patch
---

Through a storage port, a seat acts on a record it sees by `follows` or `reachedFrom` as in memory, up to sixty links down a chain from one the seat sees by itself: an act that reads past its working set runs again with what it read, a run for each link further, up to 64 runs, where it stopped after three, so a record four or more links down was refused as if nobody held it. A record further than that is still refused in those words. A record the seat may not see is refused at every distance in the words an id nobody holds is. The storage conformance suite runs these over a host's own port. Security and reliability fixes.

Compatibility: additive. `conformanceSuite` and `checkStoragePort` run two more claims, core's acts over the port; a port that applies a batch write by write fails them as it fails atomicity. Stored formats are unchanged.
