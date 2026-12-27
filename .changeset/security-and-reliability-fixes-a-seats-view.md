---
"@graview/core": patch
---

Security and reliability fixes for a seat's view of the store. A view held by a page answers what it may do, and does it, as its own seat whether or not anything is kept from it yet, and its subscribers are told each change as that seat is served it.

Compatibility: a host needs no migration. A subscriber of `store.seenBy(seat)` is told a change as the seat is served it, with no record the seat may not see in it, and is handed no `touched` record of what the store's adapter saves once something is kept from that seat.
