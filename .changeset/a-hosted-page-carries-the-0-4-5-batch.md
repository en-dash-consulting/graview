---
"@graview/core": patch
---

A hosted page carries what the 0.4.5 batch adds up front: one that compiles its document carries 6.2 KB more than 0.4.4 measured (896,667 to 903,031 bytes minified, 2.2 KB more gzipped), and one handed a compiled app 6.2 KB more (848,074 to 854,445 bytes minified, 2.1 KB more gzipped): a date plus a number adding days in a rule, and security and reliability fixes. The budget of a page that compiles its document is raised 6.8 KB more up front, and that of one handed a compiled app 6.7 KB more, with room for gzip's drift.

Compatibility: nothing changes for a host but the bytes a page loads first.
