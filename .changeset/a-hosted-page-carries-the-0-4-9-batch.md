---
"@graview/core": patch
---

A hosted page carries what the 0.4.9 batch adds up front: one that compiles its document carries 3.4 KB more than its 0.4.8 budget (921,609 to 925,051 bytes minified, 1.1 KB more gzipped), and one handed a compiled app 3.5 KB more (872,976 to 876,456 bytes minified, 1.0 KB more gzipped): security and reliability fixes. The budget of each is raised 3.7 KB up front, with room for gzip's drift.

Compatibility: nothing changes for a host but the bytes a page loads first.
