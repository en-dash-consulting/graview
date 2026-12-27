---
"@graview/core": patch
---

A brand's face named alone, as `"Montserrat"`, now has a face to fall back to while it loads, where the page was drawn in the browser's default serif. Where a stack names no generic family, `typographyOf` adds one: the body takes `sans-serif`, the display the body's generic family (else `sans-serif`), the mono `monospace`. A stack that already names one is unchanged (a `ui-` family, which only Safari draws, is not one), and the brand as stored is never rewritten: only the stacks the theme's sheet and a static page write.

Compatibility: additive. `typographyOf`'s `body`, `display` and `mono` end in a generic family where the brand's stack named none.
