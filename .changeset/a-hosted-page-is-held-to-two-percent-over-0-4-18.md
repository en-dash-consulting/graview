---
"@graview/core": patch
---

A hosted page's first load is held to 2% over what it measured at 0.4.18, in `scripts/sizes.json`, where every byte limit now is, counted once and kept there: the limit of `a hosted page` rises 18.0 KB (6.0 KB gzipped), from 962,921 to 981,317 bytes minified, and that of `a hosted page handed a compiled app` 16.9 KB (5.5 KB gzipped), from 911,788 to 929,112. The composer's door, `the composer a hosted page fetches`, is held to 5% over its 0.4.18 size, 9.5 KB more (2.4 KB gzipped), from 464,700 to 474,456. What a page loads did not grow with this: at 0.4.20 a hosted page measures 946,317 bytes up front and one handed a compiled app 891,661, each under the limit it had.

Compatibility: nothing changes for a host but the room a page's first load is held to.
