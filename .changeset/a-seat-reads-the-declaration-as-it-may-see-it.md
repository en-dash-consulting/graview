---
"@graview/core": patch
"@graview/ship": patch
---

Security and reliability fixes. A seat reads the declaration as it may see it.

Compatibility: additive. `@graview/core/declaration-seen` is a new entry, exporting `declarationSeenBy` and `keepsTheDeclaration`. `graview preview`'s `/graview/document` answers each seat with the declaration as it may see it.
