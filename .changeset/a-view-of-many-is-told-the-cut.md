---
"@graview/guest": patch
"@graview/skills": patch
---

A guest view of many is told how many records its seat's sight holds, where it was cut and as of which seq, and may ask for the next page. A worker view is handed at most `limits.records` records at once (20,000 by default, as many as an app holds, so no view of an app within the default is cut); its props carry `total` (`{ count, exact }`, `exact: false` where the host holds only the first of a kind's records), `cut` and `asOf`, and, where records are left, `more`: a cursor its host minted for that view and its seat. `await graview.more()` answers the next page, at most `limits.moreRecords` (500), read through the seat's sight as the first page was, with `moved: true` where the app changed since the cursor was handed; a cursor the host did not mint, or minted for another seat, is refused in a sentence, and the next push hands every page asked for. A frame guest is told `total`, `cut` and `asOf` of what its face handed it. `graview-view-drawing` and the guest README say how a view says "the first 500 of 2,340".

Compatibility: additive. A view that never asks draws as it did, and a view of an app within the default limits is handed every record, as before. The worker view's runtime and the frame client are built again (new runtime hashes); the frame client's behavior is unchanged. `GuestProps` gains `total`, `cut`, `asOf` and `more`, the protocol a `more` request and a `more-answer`, `WorkerViewLimits` gains `records` and `moreRecords`.
