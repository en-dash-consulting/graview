---
"@graview/core": patch
---

A hosted page carries what the 0.4.15 batch adds up front: one that compiles its document carries 1.6 KB more than in 0.4.14 (948,514 bytes minified, 330,145 gzipped), and one handed a compiled app 1.6 KB more (897,457 minified, 312,494 gzipped): Better UI's outline drawn only while hovered, a record page that leads with what it asks, a view's records named from what it reads, and security and reliability fixes. The budget of each is raised 1.5 KB up front, with room for gzip's drift.

Compatibility: nothing changes for a host; a hosted page's first load is 1.6 KB larger at most.
