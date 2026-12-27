---
"@graview/core": patch
---

Security and reliability fixes for the links a seat makes, takes out and puts back, in memory and through the storage port alike.

Compatibility: a seat that does not see every record links only records it sees, and its own; any other end is answered as one nobody holds. `ctx.removeEdge` returns the link as it was taken out, its own id and data with it, and a link taken out by its ends comes back that way on undo. A link `ctx.emit` adds or takes out for such a seat is judged as `addEdge` and `removeEdge` judge it. "Keep this link" runs through the storage port. `PortStore.applyAll(acts, { author })` is new: several acts as one gesture, one batch, refused whole as `Store.applyAll` refuses them. A seat that sees everything is answered as before, and a host needs no migration.
