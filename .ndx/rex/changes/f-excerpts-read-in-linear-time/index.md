---
id: "13d04744-5bc7-4658-8f2d-e33c68cb612e"
type: "change"
slug: "f-excerpts-read-in-linear-time"
title: "A long text is read in one pass"
intent: "A card's excerpt, the maker's name a view is handed, and a text kept as an email address are read in time that grows with the text, not with its square, and say exactly what they said before."
acceptanceCriteria:
  - "excerpt and firstSentence read a 20,000-character field of abbreviations, a single long word or unclosed link brackets in under 50 ms (unit)"
  - "A maker's name 20,000 characters long with no @ is handed to a view in under 50 ms, and an email address is still never handed (unit)"
  - "A 20,000-character text kept as an email address is judged in under 50 ms, and an address is kept and a non-address refused as before (unit)"
  - "Each limit fails on the code before the change (unit)"
priority: "medium"
tags:
  - "core"
  - "performance"
  - "hq:feature:f-excerpts-read-in-linear-time"
source: "Graview HQ feature:f-excerpts-read-in-linear-time"
---
