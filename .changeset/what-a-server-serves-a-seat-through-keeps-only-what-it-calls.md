---
"@graview/core": patch
---

What a server serves a seat through keeps only what it calls: `@graview/core/serving` is now two pieces, each an entry of its own a host may import alone, so a bundle keeps only the pieces it loads. `@graview/core/serving/present` serves a seat the app as it is now (a person on the app's link, the seat signed-out visitors share, a seat a host says `seesPast: false` of); `@graview/core/serving/busy` serves a log that keeps a record as Busy. A server that loads only the present piece carries about 7.5 KB less, minified, and one that loads only the busy piece about 10 KB less; `@graview/core/serving` loads both, as before.

Compatibility: new entries `@graview/core/serving/present` and `@graview/core/serving/busy`; `@graview/core/serving` and every entry that loads it (`@graview/ship`, `@graview/ship/runtime`, `@graview/core/storage`, `@graview/hub/runtime`, `@graview/pages/static`, `@graview/pages/device`, `@graview/pages/found`, `@graview/guest/headless`) load both pieces and serve as before. `ServingPartNotLoaded` now carries `piece` (`"present"` or `"busy"`), and its message names the entry that loads the piece; a store missing either piece refuses what needs that piece and serves everything else.
