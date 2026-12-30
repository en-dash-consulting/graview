---
id: "442790d2-52a5-4225-9673-c55cc9ba0d98"
type: "change"
title: "A view says the fields it reads"
slug: "f-view-declares-what-it-reads"
intent: "A view's reads can list fields of a kind, and the guest API hands and answers only what reads lists, within what the seat sees."
acceptanceCriteria:
  - "A worker view and a frame that list a kind's fields are handed its records with their id, kind, name and those fields alone (unit)"
  - "graview.kind and graview.count refuse a where or order on a field the view does not list (unit)"
  - "The host fills no field the view does not list (unit)"
  - "The manifest check names a kind listed and not handed, a field the kind lacks, and a file or picture of an unlisted field (unit)"
  - "A rename of the kind or field carries the list in every kept view (unit)"
priority: "high"
tags:
  - "guest"
  - "sight"
  - "hq:feature:f-view-declares-what-it-reads"
source: "Graview HQ feature:f-view-declares-what-it-reads"
---
