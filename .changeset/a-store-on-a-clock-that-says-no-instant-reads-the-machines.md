---
"@graview/core": patch
---

A memory store opened on a sight clock that says no finite instant (`sightClock` answering `NaN`) judges its sights on the machine's clock from the start, as `wallClock()` reads it, where it judged them on no instant until the clock first moved.

Compatibility: nothing changes for a host whose sight clock answers a number; one whose clock answers no finite instant is judged on the machine's clock from when its store opens.
