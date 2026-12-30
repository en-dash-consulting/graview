---
"@graview/core": patch
"@graview/guest": patch
"@graview/ship": patch
"@graview/hub": patch
"@graview/tools": patch
---

Security and reliability fixes to how a seat that acts through agents is read and counted, and to what a view is handed and told.

Compatibility: additive. New on `@graview/core`: `chainMade`, which makes a chain of agents again seat by seat, and `personKeyOf`, the person at the end of a chain as a key. A view that lists the fields it reads (`reads.fields`) may be told an act's title where it was told its sentence, and handed fewer computed values. A view is told a refusal, and a change over the app's limits, in the sentence the wire tells the seat (`sentenceToSeat`). `pressedHere` (`@graview/guest/headless/pressed-here`) takes an optional `run`.
