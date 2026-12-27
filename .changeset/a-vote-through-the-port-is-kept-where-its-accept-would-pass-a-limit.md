---
"@graview/core": patch
---

A vote through a storage port that reaches the app's `autoAcceptAt` is kept, and the suggestion left waiting, where making it would take the app past its limits, as on a memory store held to the same limits; before, the vote itself was refused with the `LimitError` of the change it would have made. The port judges what the app's own actor would make against the totals it keeps, after what the act made so far. And a change the port refuses part way through is put back whole: what the group keeps in memory of a suggestion's batch goes back with the keys it wrote, and an op that throws as it is written leaves none of the change in the group, with or without limits.

Compatibility: a vote through a port that was refused for a limit at `autoAcceptAt` is now kept, with no change made, as the memory store keeps it. Every other act is allowed and refused as before.
