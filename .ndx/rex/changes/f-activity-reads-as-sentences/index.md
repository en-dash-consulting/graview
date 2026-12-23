---
id: "58f47468-f2fc-4ba3-ad68-8f3abf33b6d9"
type: "change"
title: "Activity says each change as its toast does"
slug: "f-activity-reads-as-sentences"
intent: "From HQ feature:f-activity-reads-as-sentences. Each row of Activity showed the act's raw wording (Finish \"Redirect the post\"), a bordered chip for the record, and bordered As it was and Undo buttons. Write each row as the change toast does (changeStatement, #1076): one sentence, the record's name as the link, View and Undo as words, in the shared rows (ActivityFeed) so the flyout, the rail and the inbox read the same. A merge is still named as one change."
acceptanceCriteria:
  - "A row of Activity says its change in the sentence the toast says (changeStatement), the record's name in it the way to the record, and no chip (activity-says-each-change-as-its-toast-did)"
  - "View and Undo are words: no border, fill or shadow of their own, reached from the keyboard (activity-says-each-change-as-its-toast-did)"
  - "A merge is one row and one toast that name both records, and goes to the record that stays; an archive and a bringing back are said by their verbs, never as $archived (a-change-is-said-as-what-happened, activity-names-each-merge-whatever-the-batch-says)"
  - "A batch of acts on several records names each merge, removal and archive and counts the rest (a-change-is-said-as-what-happened)"
  - "A change kept from the seat in part names nothing of the part it may not see, nor the batch's own words (the-rail-shows-a-change-you-cannot-see)"
  - "Activity never scrolls sideways with a 120-character name (activity-never-scrolls-sideways)"
priority: "medium"
tags:
  - "primitives"
  - "core"
  - "activity"
  - "hq:feature:f-activity-reads-as-sentences"
source: "Graview HQ feature:f-activity-reads-as-sentences"
---
