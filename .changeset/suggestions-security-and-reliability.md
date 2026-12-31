---
"@graview/core": patch
"@graview/ship": patch
---

Security and reliability fixes to suggestions.

Compatibility: a suggestion that reaches `tidying.autoAcceptAt` is made only as whoever suggested it may make it at that moment; one that may not is declined by the app's own actor in one sentence (`NOT_MADE_BY_VOTES`), and the owner reads why with `whyNotMadeByVotes` (new on `@graview/core/tidying`, with `NOT_MADE_BY_VOTES`). That decline holds nobody to it as a person's would. New on `Store`: the `workflows` option (the app's workflows as declared), which `@graview/ship`'s handler passes; a host that opens its own store passes it too. A suggestion a person accepts is judged as that person, as before.
