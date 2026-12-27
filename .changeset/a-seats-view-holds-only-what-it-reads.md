---
"@graview/core": patch
---

Security and reliability fixes.

Compatibility: a seat's view (`store.seenBy(principal)`), its graph and its log answer only the reads named for them and hold no property of their own, and what a view hands on of the store's settings is its own copy. A host that reads anything else of the store, or changes its settings, does so on the store itself.
