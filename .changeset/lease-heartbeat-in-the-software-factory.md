---
"@graview/core": patch
---

The Software Factory's workers add-on keeps a heartbeat on each lease: `take-lease` and `renew-lease` set `heardAt`, and take a holder's `runsOn` (where it runs) and `doing` (the step it is on), so a watcher can tell a worker that is still working from one that stopped while its hold runs on. `release-lease` keeps what the hold was for and says when it finished.

Compatibility: an app that took the add-on before keeps its own lease acts until it takes the add-on again; the new arguments are optional, so a caller that passes none sees no change.
