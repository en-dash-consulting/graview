---
"@graview/core": patch
"@graview/ship": patch
"@graview/tools": patch
"@graview/hub": patch
---

Security and reliability fixes to what a refusal tells a seat.

Compatibility: an act whose own input takes the id of the record it makes (`ctx.addNode({ id: args.id })`, or an `add-node` it emits), run by a seat that does not see every record, makes it only under an id the act mints (`ctx.freshId`) or one ending in the seat's own mark, as an id asked for beside an act's arguments already was; any other is refused as `"<act>" makes its own id here`, in `apply`, `preview` and `mayRun` alike, on the memory store and through a storage port. The app's owners, a seat that sees every record and the host's own system are answered as before. `graview check` warns of such an act run by a role that does not see every record (`act-takes-its-records-id`). A change over the app's limits is said to every seat in one sentence, with none of the app's totals (`OVER_THE_APPS_LIMITS`, new on `@graview/core`): by `refusalOf`, by `graview serve`'s socket and HTTP (`refused`, `limit`, 413), by the agent's tools and by a write another app's workflow makes through the hub; the `LimitError`'s own message, with its numbers, is the host's to log. An act that reads past what an app served through its port holds is said by the act's name alone. New on `@graview/core`: `sentenceToSeat`, the sentence every surface tells a seat of an error.
