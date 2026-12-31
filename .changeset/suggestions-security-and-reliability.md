---
"@graview/core": patch
"@graview/ship": patch
---

Security and reliability fixes to suggestions.

Compatibility: new on `Store`, the `workflows` option (the app's workflows as declared), which `@graview/ship`'s handler passes; a host that opens its own store passes it too. New on `@graview/core/tidying`: `whyNotMadeByVotes` and `NOT_MADE_BY_VOTES`.
