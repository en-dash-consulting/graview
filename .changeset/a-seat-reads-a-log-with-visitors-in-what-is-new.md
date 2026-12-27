---
"@graview/core": patch
---

A seat's view of a log a signed-out visitor has written to is read only for what is new as the log grows: over 100,000 ops, `log.all()` through a member's view took 1.4 ms after each act and now takes 0.17 ms (the copy it hands), and `log.opsFrom` the tail 1.5 ms and now 0.005 ms. `visitorsApart` keeps where a visitor is named in a list and serves only the ops new to it, and the view's `log.opsFrom` cuts at the seq rather than reading the whole log. Also security and reliability fixes for a seat's view.

Compatibility: nothing a host calls changes.
