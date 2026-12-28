---
"@graview/core": patch
---

A host serving an app through its storage port opens windows for a page through one door, `windowAskOf` (`@graview/core/storage`). Each socket is connected as the seat its host signed in, and every window it opens, page it asks for and window it catches up after a reconnect is answered as that seat is served it: a kind it sees none of, and a record or cursor it may not see, are answered as ones that do not exist, and every count is what the seat sees. Windows are held to six new limits on `AppLimits`, which a host's tier may lower: 48 windows a socket, 128 different windows a seat (counted a socket at a time for the seat signed-out visitors share), 2,000 an app, 500 for every signed-out visitor together, 20 asks a second a socket, and 200 records a page. Over one, the ask is refused in words. Windows one seat asks alike are one window on the store, and a socket whose listener throws keeps no other socket from being told. A host may show a seat a kind no sight names (`heldKinds`, handed to `connect`), served as the seat is served it. `PortStore` gains `limitsHeld`, `isUnsighted`, `shownTo`, `sightInstant`, `onMatched` and `followWindow`, which brings one window to the sight clock's present.

Compatibility: additive. A host that writes a whole `AppLimits` object, rather than a tier, names the six new limits too.
