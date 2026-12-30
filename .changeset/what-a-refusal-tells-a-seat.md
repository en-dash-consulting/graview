---
"@graview/core": patch
"@graview/ship": patch
"@graview/tools": patch
"@graview/hub": patch
---

Security and reliability fixes to what a refusal tells a seat.

Compatibility: a seat that does not see every record makes a record only under an id the act mints (`ctx.freshId`) or one ending in its own mark that no record holds or held, as an id asked for beside an act's arguments already was; an act that makes one under an id of its own input (`ctx.addNode({ id: args.id })`), or one it works out itself, is refused for such a seat as `"<act>" makes its own id here`. Mint the id with `ctx.freshId`, and let a caller ask for one beside the act's arguments. A seat that sees every record, an owner among them, and the host's own system are answered as before. What an act emits (`ctx.emit`) is judged as its other changes are. `graview check` warns of an act whose input takes the id it makes, run by such a role (`act-takes-its-records-id`). A refusal over the app's limits is said in one of two fixed sentences, `OVER_THE_APPS_LIMITS` and `LARGER_THAN_ONE_CHANGE` (new on `@graview/core`), by `refusalOf`, `graview serve`'s socket and HTTP, the agent's tools, a visitor's form and a workflow's writes; a host logs the `LimitError` itself for its numbers. New on `@graview/core`: `sentenceToSeat`, the sentence a seat is told of an error.
