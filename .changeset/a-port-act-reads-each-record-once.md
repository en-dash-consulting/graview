---
"@graview/core": patch
---

An act through a storage port reads what it needs of the port once, however many times it runs again with what it read, and reads a record's links one relation and one way at a time, a relation of many links only once a run walks it, so an act on a record linked to many others reads none of the links it never walks. `PortStoreOptions.actBytes` is the most bytes one act reads into its working set (16 MB unless the host says); past them the act runs no further and is answered only where what it read settles it. Security and reliability fixes.

Compatibility: an act that would read more than `actBytes` through a port is refused where it was run before, and `ReadsPastItsWorkingSet` gains `actBytes`, the most one act may read, where that is why it was refused. Every act that reads less is allowed and refused as before.
