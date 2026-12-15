---
"@graview/core": patch
"@graview/ship": patch
"@graview/tools": patch
"@graview/guest": patch
"@graview/react": patch
"@graview/hub": patch
---

A seat can be served bounded by another seat's sight, so an owner can view the app as a member without being shown what is kept from the owner. A host hands the member's principal with `boundBy` set to the owner's, and that seat is served only what both see: a record when both seats see it, a field kept when either seat keeps it, and a field naming a record either may not see cleared, or the record withheld where it cannot be without it. Every surface a seat is served by holds to it as the app moves: the graph and the snapshot, the log, an act's answer, the problems and the findings, Find and a name, who made and touched a record, the seat bindings, what a view is told is kept from it, another app's linked records, the live socket, a poll, the state and the export, and what the hub says of the app's shape. The bounded view is kept apart from the member's own, runs no act, proposes none, keeps or reads none of the member's subscriptions, tellings or views, and is shown to nobody as somebody here. Whether anything the member alone would see was left out is said yes or no and nothing more: `leftOut(store, principal)` on the host, `leftOut: true` on the wire, and `servedLeftOut(store)` on the page.

Compatibility: adds `Principal.boundBy`, which a host sets on the principal its `seatOf` returns; a principal without it is served as before. A host's `seatKey` is not asked for a bounded seat's socket, which keeps the principal itself. Adds `leftOut` on `@graview/core/seat`, `servedLeftOut`, `isBounded`, `seatsOf` and `unbounded` on `@graview/core`, `LinkedViewer.boundBy`, the `x-graview-within` and `x-graview-for-within` seat headers a host that trusts seat headers reads, and an optional `leftOut` on the live protocol's welcome, state and `ops` messages and on a poll's answer, which a client before it ignores. Ops, stored formats and the declaration are unchanged.
