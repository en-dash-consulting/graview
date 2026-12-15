---
"@graview/core": patch
"@graview/ship": patch
"@graview/guest": patch
"@graview/primitives": patch
"@graview/pages": patch
"@graview/hub": patch
"@graview/tools": patch
---

Security and reliability fixes.

Compatibility: what breaks for a host — `seatMark` now takes the app's secret, `seatMark(me, secret)`; pass `StoreOptions.seatMarks: (me) => seatMark(me, secret)` with a secret the host keeps. Called without one, it throws. `openStore` keeps the secret in the store's meta (`idSecret`) where its adapter keeps meta; a store given no `seatMarks` draws one of its own each time it opens, and in development (`NODE_ENV` neither `production` nor `test`) says so once. The suffix on the ids a limited seat's acts mint is now worked out per app, so new ids end differently than before; ids already kept are unchanged and nothing reads the suffix. An id minted before the upgrade and sent afterwards, from a page left open across it or an offline queue, is refused and must be sent again without an id. `Store.seatMarkOf(seat)` says it, and `/graview/state` hands a page its seat's own as `mark`, which a client before it ignores. A view and another app are told who made and touched a record, and a value worked out from them, as a person's record or a word (`valuesSaid` is new). Adds `NO_SEAT`, `MOST_BOUNDS` and `seatKeyOf` on `@graview/core`. The local hub and a preview answer an app the viewer may not open as an address with no app (`null`, a search nothing); `UniverseHost.appAt` answering a Refused is read the same way. Ops, stored formats and the declaration are unchanged.
