---
"@graview/core": patch
"@graview/ship": patch
"@graview/embed": patch
---

A member who sees records through a linked person, though their role may not see the people kind itself, now sees them in history too: the app as it stood (`pastOf`, `pastAt`) on a page `openRemote` opened shows what the present on that page shows. A sight that names the member through a relation (`mine`) now shows its records on such a page as the host serves them, as `own` and `via` already did, and so does a sight that follows one of them (`follows`). A write the host takes on such a record is no longer refused by the page first; the host judges it, as it always has. Nothing more is served. `openRemote`'s `principal` and the embed's README now say to open the store as the seat the host serves, which is what lets the page show these records.

Compatibility: no surface changes shape. A page opened with `openRemote` for a seat that cannot see its own person record now shows, in its past and through `mine` sights, the records its host served it, where it showed none; a write such a page could not tell was the seat's goes to the host rather than being refused on the page. No other store, and nothing a host serves, changes.
