---
"@graview/core": patch
"@graview/ship": patch
---

A member whose role sees records through a linked person now sees them on the page, though their role may not see the people kind itself. Such a sight (`via` or `own`) is judged by the link between a record and the member's own person record. The host served the member the records it shows them and, rightly, no person record, so the page had no link left to read and showed none of them. A page's store made from what its host served one seat (`openRemote`'s) now shows what it was served by those sights when it holds no record of that seat's own, as it already shows a field the host judged. Nothing more is served: the host's judgment is unchanged, another seat judged on the same page reads the links as before, and a store that holds the seat's own record, or every record, judges as it did.

Compatibility: no surface changes shape. A page opened with `openRemote` for a seat that cannot see its own person record now shows the records its host served it by `own` and `via` sights, where it showed none; no other store, and nothing a host serves, changes.
