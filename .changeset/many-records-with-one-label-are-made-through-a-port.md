---
"@graview/core": patch
---

Many records with one label are made through a storage port as in memory. Four tasks titled "x" were made as `task:x`, `task:x-2` and `task:x-3`, and the fourth was refused with `ReadsPastItsWorkingSet`: each id a mint stepped past was a read past the act's working set, and the act ran again once for each, three times at most. The port now reads the ids a mint steps to together, sixty-four in one read, so the hundredth "x" is made as `task:x-100` in a read of the port more than the second at most, and an id taken out or archived is stepped past as in memory.

Compatibility: nothing changes for a host but that an act a port refused now runs, and takes the id the memory store gives it.
