---
"@graview/guest": patch
---

The view check says a figure that counts a kind's records and leads nowhere. A view that draws "15 slides" tells a person how many there are and gives them no way to open them; a headless run (`runWorkerViewHeadless`, `graview view check`, an agent's `propose_view`) now says so among its problems, keyed `count-leads-nowhere:<view>:<kind>`, with the link that fixes it: `<a data-place="slides">15 slides</a>`. It is said only where it is sure: a number drawn right before the kind's plural ("15 slides", "1,204 work items", in one element or in parts), equal to how many records of that kind the seat sees, and two or more of them. A figure that is a link, a press or a control the view hears a click on, sits in one or holds one says nothing; neither does a second copy once one copy leads to the list, a number and a word in two cells of a table, or a view of one record, whose counts are that record's own. Held by a unit test of guest (`the-view-check-says-a-count-of-records-that-leads-nowhere`).

Compatibility: additive. A headless run may say one more problem, which fails nothing: `graview view check` still exits as it did. Ops, stored formats, the wire, the declaration, check finding codes and the view problem codes a page says are unchanged.
