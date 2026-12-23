---
"@graview/core": patch
---

An app served through its storage port matches a commit against a hundred windows of different asks — page sizes, cursors and seats — about as cheaply as against a hundred alike. A window read from a kind whole, or from the field index where a `where` sight leads, is no longer read again when a commit moves a record inside its page: the record is served again where it is when its value moves between values the seat sees, leaves the page when it moves out (the next record past the end comes in), and comes in at its place when it moves in. Windows of one seat and list read on from one cursor are the first records of the longest of them, so a commit works one of them out and the rest follow. Where the app's sights read the clock, a window is read again only once the sight clock passes the first instant at which something it holds can change, not each time the clock moves. Every window is still served as a fresh read serves it.

Compatibility: additive. `PortStore` and `WindowUpdate` keep their shapes, windows are told the same, and the port's on-disk format does not change.
