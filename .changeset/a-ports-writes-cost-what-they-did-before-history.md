---
"@graview/core": patch
---

A large change through a storage port costs about what it did before the port kept its history. The memory port keeps its keys in runs of at most a thousand, so a write moves one run rather than every key it holds, and a group of changes reads each key of the port once, however many of its parts ask for it. Seeding ten thousand records through the memory port takes a fraction of what it did, and a keystroke into a long text reads the record once.

Compatibility: behavior unchanged; faster. What a port stores, and every answer read from it, is as it was.
