---
"@graview/core": patch
---

The test that holds a host act's line of history to its maker no longer fails now and then: it named the host's record `a1`, which a batch id minted at random can also hold, and now names it with letters no minted id or time can carry.

Compatibility: no surface changes.
