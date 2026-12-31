---
"@graview/core": patch
"@graview/ship": patch
"@graview/hub": patch
"@graview/pages": patch
"@graview/guest": patch
---

What only a server serves a seat through loads where it serves: how a seat served the app as it is now (a person on the app's link, the seat signed-out visitors share, a seat a host says `seesPast: false` of) is served, and how a log that keeps a record as Busy is served, moved from `@graview/core` into a new side-effect entry, `@graview/core/serving`. Every page that draws what its host served it (the hosted page, the embed, a visitor's form) loads about 14 KB less up front.

Compatibility: new entry `@graview/core/serving`, and new on `@graview/core`, `ServingPartNotLoaded`. `@graview/ship` (`openStore`, the store handler, the live protocol, so `@graview/ship/runtime` too), every store `@graview/core/storage` opens, `@graview/hub/runtime`, `@graview/pages/found`, `@graview/pages/static`, `@graview/pages/device` and `graview view check` load it. A host that opens its own `Store` and serves seats from it adds one line where the store is opened, `import "@graview/core/serving";`, and so does a page that holds its whole store and seats such a seat in it. Without it, such a store refuses to serve those seats, and any seat but the owner and the host once its log keeps a record as Busy: it throws `ServingPartNotLoaded` rather than serve them otherwise. A store `openRemote` made serves what its host served it, with or without it.
