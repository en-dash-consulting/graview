---
"@graview/core": patch
"@graview/react": patch
"@graview/guest": patch
---

Security and reliability fixes.

Compatibility: a store holds the declaration it is handed (its schema, each kind's definition, its acts and its rules) as it was, so a host changes a declaration before it makes a store from it, never after. `rereadLinked(store)` tells every reader of a store, or of the store behind a seat's view, that something read beside its graph was answered.
