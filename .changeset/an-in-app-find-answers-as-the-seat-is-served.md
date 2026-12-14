---
"@graview/core": patch
"@graview/hub": patch
---

Security and reliability fixes for the hub's search. An in-app find (`answerInApp`) answers as the seat is served the app, the same answer its own page's search gives. Its budget is now kept record by record inside the search, so a kind of any size stops where the question's records or time run out, and the answer's `more` names the kinds not reached (`kinds`) and the kind read only in part (`partly`); before, the first kind asked was always read whole. `kind:` in a find everywhere now narrows an app whose shape the host does not keep yet, judged in the app by the kind's name, plural or noun, and `kind:vendor` alone finds every vendor rather than nothing. Core's `search` takes `more`, asked before each record is read, and says where it stopped in `stopped`; `everyRecord` lets a question that names only kinds find their records.

Compatibility: a find question now carries each `kind:` as a condition with the key `kind`, which an in-app end of an earlier version also reads. A kind read only in part is named in `more.partly` and is not asked again by the cursor, since the same budget would stop in the same place.
