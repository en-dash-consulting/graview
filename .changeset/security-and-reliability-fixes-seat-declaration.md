---
"@graview/core": patch
"@graview/ship": patch
---

Security and reliability fixes.

Compatibility: breaks nothing. `answerViews` takes an optional fifth argument, `HandlerOptions` an optional `viewsSeenBy` and `HostApi` an optional `frameViewHandedTo`; a host that passes none of them is answered as before.
