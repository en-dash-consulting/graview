---
"@graview/core": patch
"@graview/ship": patch
"@graview/tools": patch
"@graview/primitives": patch
"@graview/skills": patch
---

Security and reliability fixes. A role held in a record is honored wherever a grant is judged: a page that is served no memberships draws and offers what its host allows, because the host now says which roles the seat holds in the records it is served; the agent's tools offer an act derived from a kind to a seat that holds its role in the record; `graview check` no longer says a field has no writer when a role held in a record writes it; and the reach lens marks a role that may act where it holds a role (◑). The sight checks name exactly the acts that let a seat widen what it sees, and say an act reads only some records of a kind where a role sees only some.

Compatibility: new checker code `membership-kept-by-host` (a warning), so a declaration that passed before may now warn, and `reached-from-self-granted`, `membership-self-granted` and `act-reads-hidden-kind` may name other acts than before. The live wire's welcome, `ops` message and poll answer may carry `heldRoles` (`ServedHeld[]`), read by `markServed`'s new fifth argument; a server before it says none. `heldServedTo` and the `ServedHeld` type are on `@graview/core/seat`, `OFFERED` and the `ServedHeld` type on the main entry. `ReachCell.may` gains `"held"`.
