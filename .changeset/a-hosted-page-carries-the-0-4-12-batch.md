---
"@graview/core": patch
---

A hosted page carries what the 0.4.12 batch adds up front: one that compiles its document carries 0.1 KB more than its 0.4.11 budget (941,809 to 941,930 bytes minified, the same gzipped), and one handed a compiled app 0.1 KB more (891,676 to 891,761 bytes minified, 31 bytes more gzipped): a record that keeps its last touch across a refold, and security and reliability fixes. The budget of each is raised 0.5 KB up front, with room for gzip's drift.

Compatibility: nothing changes for a host but the bytes a page loads first.
