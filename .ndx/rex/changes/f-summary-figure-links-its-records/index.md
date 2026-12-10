---
id: "58381856-9a16-476d-aa8d-235e0d29311f"
type: "change"
title: "The view check says a figure that counts a kind's records and leads nowhere, with the link that fixes it"
slug: "f-summary-figure-links-its-records"
intent: "From HQ feature:f-summary-figure-links-its-records (part 4 of Nick's 2026-12-02 request, f-places-and-views-by-role): a view that draws \"15 slides\" tells a person how many there are and gives no way to open them. The headless view check (graview view check, propose_view) reads what the view drew and says a count of a kind's records that is no link, naming the link to the kind's list. Quiet over noisy: only a number drawn right before the kind's plural, equal to how many records of the kind the seat sees, two or more; no finding where the figure is a link or a press, sits in one or holds one, or where another copy of it leads to the list."
acceptanceCriteria:
  - "A headless run of a view that draws a count of a kind's records as plain words says it among its problems, keyed count-leads-nowhere:<view>:<kind>, with the <a data-place> that fixes it (unit test)"
  - "It reads a figure drawn in parts, a plural of several words and a number with thousands separators (unit test)"
  - "It says nothing of a figure that is a link, sits in a press or a control the view drew or hears a click on, or holds a link, of a view of one record, of a number and a word in two table cells, of a second copy once one leads to the list, of a number that is not the seat's count, of a count of one, of a number before another word or inside another number, or of hidden text (unit test)"
  - "The site's own recipe view that drew such a count links it, and the recipes test holds it to no problems"
priority: "low"
tags:
  - "guest"
  - "hq:feature:f-summary-figure-links-its-records"
source: "Graview HQ feature:f-summary-figure-links-its-records"
---
