---
"@graview/core": patch
"@graview/guest": patch
"@graview/ship": patch
---

Security and reliability fixes to what a view is handed and told. A view that lists the fields it reads of a kind (`reads.fields`) is handed each of its records named from those fields alone, by the kind's own label, as a seat is named a record from the fields it is served: in its props, a page of its kind, a frame's push, the records a select is filled with and who is looking. A frame view whose kind is named from a field it does not list is warned so (`frame-reads-label-unread`). A computed value a view lists is judged by the fields of the kinds it can read, so one of the same name on a kind it never reads no longer keeps it back. The press check says an act that could not be applied as the host tells a view.

Compatibility: a view that lists a kind's fields is handed that kind's records under a name worked out from those fields, which differs from the app's own pages where the label reads a field it does not list; list it in `reads.fields` to be handed the same name. Such a view may no longer put in order by `label` where the kind keeps a field called `label` it does not list. Additive otherwise: new `boundsMade` on `@graview/core`, which makes a seat again with its bounds, at most `MOST_BOUNDS` of them, and a new frame view warning code, `frame-reads-label-unread`.
