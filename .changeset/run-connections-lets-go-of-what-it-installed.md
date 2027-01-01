---
"@graview/ship": patch
---

`runConnections` lets go of what it installed. When a declaration throws partway through (a mapping the engine cannot make, a host's callback that fails), the holds it had already put on the store for the connections before it are let go of before the throw goes on, and a hold from before the call stands. A new `RunningConnections.dispose()` stops the connections and lets go of every hold they put on the store, for a host closing the store or replacing the connections: stop the old, start the new `runConnections`, then dispose the old, and nothing kept as Busy is unheld in between. `stop()` still keeps every hold while the store is open.

Compatibility: new on @graview/ship, RunningConnections.dispose().
