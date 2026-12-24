---
"@graview/core": patch
---

A hosted page carries what the 0.4.4 batch adds up front: one that compiles its document carries 0.6 KB more (896,085 to 896,667 bytes minified, 0.3 KB more gzipped), and one handed a compiled app 0.5 KB more (847,552 to 848,074 bytes minified, 0.3 KB more gzipped): a key held unique within a relation, and security and reliability fixes. Each budget is raised 1.0 KB more up front, with room for gzip's drift.

Compatibility: nothing changes for a host but the bytes a page loads first.
