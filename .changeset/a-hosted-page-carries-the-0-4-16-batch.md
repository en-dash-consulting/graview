---
"@graview/core": patch
---

A hosted page carries what the 0.4.16 batch adds up front: one that compiles its document carries 11.0 KB more than in 0.4.15 (961,925 bytes minified, 334,658 gzipped), and one handed a compiled app 11.0 KB more (910,747 minified, 317,059 gzipped): security and reliability fixes. The budget of each is raised 11.7 KB up front, with room for gzip's drift.

Compatibility: nothing changes for a host; a hosted page's first load is 11.0 KB larger at most.
