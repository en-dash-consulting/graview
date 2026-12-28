---
id: "4b848533-ba29-4af9-8d55-0c9c3b49964c"
type: "change"
title: "The large-app suite's counts hold on a runner's noise and still catch a slower count"
slug: "f-large-app-count-limit-flakes"
intent: "Nightly's large-app suite takes each count at 100,000 and 1,000,000 records as the best of five and budgets it from what GitHub's runners took, so one slow sample no longer fails the night and a slower count still does."
acceptanceCriteria:
  - "The best of several timings is the least of them, is not moved by one slow sample, and keeps every sample (unit)"
  - "Every count is the best of five: the first of a view made anew each time, again, and after an act (unit)"
  - "The samples past the first are taken once the most heap held is said, so they do not move it (unit)"
  - "Each count's budget at both sizes is what sixteen runners took, at the reference's pace, with 15 per cent of room (unit)"
priority: "medium"
tags:
  - "scripts"
  - "large-apps"
  - "hq:feature:f-large-app-count-limit-flakes"
source: "Graview HQ feature:f-large-app-count-limit-flakes"
---
