---
id: "54d7e0a6-ae14-4556-951a-74ca14d9a2e9"
type: "change"
title: "A record's page leads with what it asks of the reader, and shows empty fields only to someone filling them in"
slug: "f-record-page-leads-with-what-it-asks"
intent: "A record's derived page opens on the few facts there are and on what it asks of its reader, with the empty fields one press away for whoever may fill them."
acceptanceCriteria:
  - "A kind's page says which fields lead it where they are set (kinds.<kind>.page.lead, display.page.lead, set-page-fields' lead): first where set, not said where unset, judged by the compile and the checker, carried by rename, removal and toDocument (unit)"
  - "What a page's groups do not name joins a group already titled Details, never a second heading of that name (unit)"
  - "A worked-out value of 0, empty or none takes no row on a record's page or in describePlace unless the page names it, and a list still reads it (unit)"
  - "A relation read from its far end with no inverse says what it lists, never the near end's words (unit)"
  - "Empty fields, relations with none and file fields with no file wait behind one More fields press, reached by Tab; a field filled there stays under the keyboard; a reader is offered no fold (unit, verify-blank-facts)"
  - "The fold never names or counts a field the seat's sight keeps from it (unit)"
priority: "high"
tags:
  - "core"
  - "pages"
  - "hq:feature:f-record-page-leads-with-what-it-asks"
source: "Graview HQ feature:f-record-page-leads-with-what-it-asks"
---

Nick read HQ's derived feature page and found it hard to follow: every empty
editable field drawn as an "Add …" prompt, a second "Details" heading,
worked-out zeros a row each, and "Waiting on a human for" leading a shipped
feature as an empty prompt. "Waiting on this" is HQ's own text block in its
feature page view, not a framework default; the framework's default for a
relation read from its far end with no inverse was the near end's words,
which this change replaces.
