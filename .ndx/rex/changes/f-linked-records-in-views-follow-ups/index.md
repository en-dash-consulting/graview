---
id: "e8848130-cadc-418a-b6c3-15e341bf982f"
type: "change"
title: "Linked records in views, the rest: walks inside where, view specs and jobs; fresher walks; the right names when a walk fails"
slug: "f-linked-records-in-views-follow-ups"
intent: "From HQ feature:f-linked-records-in-views-follow-ups, left by the build of feature:f-linked-records-in-views (PR #839, shipped in 0.2.35): (1) a walk from a far set in one-argument form inside where (`… where in('owner')`), in a view spec (view-edge) or in a job's where is still refused by the checker, though the evaluator walks it; (2) onUnread names the far app's relation, not the link's name, for a failed walk; (3) a view kept while off its page (lost()) doesn't hear props.linked turning to denied or unread; (4) forget(ref) drops only walks starting at that record, so a walk goes stale when another far record changes, until a full forget(); (5) the seat-switch fix in the view host has no unit test."
acceptanceCriteria:
  - "graview check accepts a walk from a linked record inside where, a view spec and a job's where, as the evaluator already walks it (core unit test per place)"
  - "A failed walk's unread names the link's relation, not the far app's (unit test)"
  - "A view kept off its page hears props.linked turning to denied or unread (guest unit test)"
  - "A change to any far record a walk passed through drops that walk (unit test)"
  - "The view host's seat switch is held by a unit test: a new seat is never handed the previous seat's linked answers"
priority: "medium"
tags:
  - "core"
  - "guest"
  - "linked"
  - "hq:feature:f-linked-records-in-views-follow-ups"
source: "Graview HQ feature:f-linked-records-in-views-follow-ups"
---
