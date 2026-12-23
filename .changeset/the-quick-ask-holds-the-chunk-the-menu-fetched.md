---
"@graview/primitives": patch
---

A suggestion pressed in the menu reaches the model with the tellings that worked as its examples, on a slow page too. The quick ask waits no more than 50 ms for the telling's chunk, so a cold ask is never held up by it; but it fetched that chunk through a handle of its own, so a suggestion, which the menu offers only once it has fetched the chunk, still found it missing on a loaded page, and the words went to the model with no examples while the telling they made named one. The menu, the quick ask, "Make this better" and the Studio's panel of what was told now fetch it through one handle (`told-chunk.ts`), so once any of them has it every one holds it at once. Nothing more loads up front, and the menu's fetch of the chunk now asks again after a failed fetch as the other doors did.

Compatibility: no surface changes; a host sees the examples its told store holds given to the Fast slot and the light model on the first ask from a suggestion, where on a slow page they were left out.
