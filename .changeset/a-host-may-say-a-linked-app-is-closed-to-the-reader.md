---
"@graview/hub": patch
---

A host may say a linked app is closed to the reader. `UniverseHost` takes `tellsDenied?: boolean`: when true, a linked record, search or walk read through `universeLinkedRecords` at an app that is there but that the reader may not open (`appAt` or `seatIn` answers a Refused) answers `{ denied: true }`, as it did before 0.2.46, so the pages, pictures and tools that read links say "no access" there. Off, which is the default and what the local hub and `graview preview` use, nothing changes: such an app reads as an address with no app. An address with no app answers none either way.

Compatibility: new and optional; a host that does not set `tellsDenied` sees no change.
