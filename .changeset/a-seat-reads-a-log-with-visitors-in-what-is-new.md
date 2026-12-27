---
"@graview/core": patch
---

A seat's view of a log a signed-out visitor has written to is read only for what is new as the log grows: over 100,000 ops, `log.all()` through a member's view took 1.4 ms after each act and now takes 0.03 ms, and `log.opsFrom` the tail 1.5 ms and now 0.003 ms. `visitorsApart` keeps where a visitor is named in a list and serves only the ops new to it, and the view's `log.all()` hands its ops as the log's own does, without a copy. Also security and reliability fixes for a seat's view.

Compatibility: nothing a host calls changes; a seat view's `log.all()` returns its list of ops, which grows as the log does, rather than a copy made on each call, as the store's own `log.all()` does.
