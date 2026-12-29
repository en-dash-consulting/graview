---
id: "018f7d93-f5bb-4022-95c2-c4fd65a295f6"
type: "change"
title: "A view reads a kind a page at a time, as its seat sees it"
slug: "f-views-read-in-pages"
intent: "A view, React or worker, reads the records of a kind, one record and a count through paged reads answered as the seat sees the app, held to a window's page, so a view written against them now draws the same once a page opens on windows."
acceptanceCriteria:
  - "useKind hands a kind 200 records a page at most, says more is left, and next() adds the next page (unit)"
  - "useKind narrows by a field, several of its values and a relation, puts the records in order, and refuses a key the kind does not have in a sentence (unit)"
  - "useKind and useCount draw again on a commit, a record that entered in its place (unit)"
  - "useKind, useCount and useRecord count and hand only what the seat sees; a kind kept from it and one the app does not declare are answered alike (unit)"
  - "A host hands the hooks a WindowSource through WindowSourceContext, read in place of the provider's store (unit)"
  - "graview.kind hands a worker view a page at a time as its seat sees it, with a cursor minted for that view, seat and ask, never a record its sight hides (unit)"
  - "graview.count counts only what the seat sees, narrowed or not (unit)"
  - "A worker view's host answers kind and count over the port, and its runtime resolves with what the host answers (unit)"
priority: "high"
tags:
  - "react"
  - "guest"
  - "sight"
  - "hq:feature:f-page-opens-on-windows"
source: "Graview HQ feature:f-page-opens-on-windows, piece 8"
---
