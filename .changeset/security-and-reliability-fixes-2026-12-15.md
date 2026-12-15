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

Compatibility: the suffix on the ids a limited seat's acts mint is now worked out per app, so new ids end differently than before; ids already kept are unchanged and nothing reads the suffix. `seatMark(me, secret)` takes the app's secret, which `openStore` keeps in the store's meta (`idSecret`) where its adapter keeps meta, a host may hand as `StoreOptions.seatMarks`, and a store makes for itself each time it opens otherwise; `Store.seatMarkOf(seat)` says it, and `/graview/state` hands a page its seat's own as `mark`, which a client before it ignores. A view and another app are told who made and touched a record, and a value worked out from them, as a person's record or a word (`valuesSaid` is new). Adds `NO_SEAT`, `MOST_BOUNDS` and `seatKeyOf` on `@graview/core`. The local hub and a preview answer an app the viewer may not open as an address with no app (`null`, a search nothing); `UniverseHost.appAt` answering a Refused is read the same way. Ops, stored formats and the declaration are unchanged.
