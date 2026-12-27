---
"@graview/core": patch
"@graview/ship": patch
---

Security and reliability fixes for signed-out visitors, in Talk and through a seat's view.

Compatibility: breaking for a host that mints visitor keys. `visitorKeyOf(secret, scope)` on `@graview/ship` takes `scope`, the app's own address, as a required argument. `visitorAskerOf` on `@graview/core`, a message's `asker` and `MutationContext.by.visitorAsker` name a visitor by a name of its own. A conversation a visitor kept before this version stays the owners', and is no longer that visitor's.
