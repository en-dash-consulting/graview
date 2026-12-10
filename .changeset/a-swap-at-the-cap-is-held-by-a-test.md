---
"@graview/guest": patch
---

A test now holds that a worker view's node cap counts only what stands drawn: one batch that swaps 3,000 keyed rows for 3,000 others under a cap of 5,000 draws them all, and a swap that leaves more than the cap standing is still cut at it. The renderer has counted this way since 0.2.25; until now nothing failed if it stopped.

Compatibility: unchanged for a host; only a test is added.
