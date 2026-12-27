---
"@graview/core": patch
---

A brand's serif named alone, as `"Lora"`, now falls back to the reader's serif while it loads, as a document's stack already did, where `typographyOf` gave it `sans-serif`. A face the framework knows falls back to its own kind (a serif's `serif`, a face of even width `monospace`), whichever role names it; a face it does not know falls back as before. The two paths read one list of faces, so they pick the same family for the same stack.

Compatibility: additive. `typographyOf`'s `body`, `display` and `mono` end in `serif` or `monospace` where the brand's stack named a known face of that kind and no generic family.
