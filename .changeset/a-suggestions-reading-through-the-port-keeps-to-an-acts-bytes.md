---
"@graview/core": patch
---

A vote, an accept or a decline through a storage port reads what a suggestion's reading needs within the bytes one act may read (`actBytes`), as it reads records and links. Security and reliability fixes.

Compatibility: an answer to a suggestion that would read more than `actBytes` through a port is refused with `ReadsPastItsWorkingSet`, which names the `actBytes` it needed more than. Every answer that reads less is allowed and refused as before.
