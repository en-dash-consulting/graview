---
id: "912c0301-a39e-43e7-bac2-d8d84b5623ea"
type: "change"
title: "A large app stays quick: a store judges its rules once for each state"
slug: "f-hq-feels-laggy"
intent: "From HQ feature:f-hq-feels-laggy: a large app (about 960 features, 290 briefs, 300 leases renewed every few minutes, custom worker views) felt laggy. Measured on a local copy of its shape in the preview shell, the slowest cost the framework's: every rule judged over every record several times for each change, so a keystroke in a field and a lease renewed by another session each cost an open page most of their main-thread time. The store keeps what it judged for each state of its graph and judges again only when something it reads has moved; today() in a zone is worked out once a minute. What stays slow is named for follow-up: the columns lens over a thousand records, a home worker view handed every record again on each change, and a list's computed sort key worked out over every record."
acceptanceCriteria:
  - "Asked again with nothing changed, the store hands back what it judged without judging any rule again (unit test counting judgments)"
  - "A record written, a change put back, or the day turning has the rules judged again, and the answer is what holds after it (unit test)"
  - "A rule that reads the time of day, or another app's records, is judged fresh every time (unit test)"
  - "Typing in a record's field and a lease renewed by another session cost an open page less main-thread time on a large app, desk and phone (measured, numbers in the pull request)"
priority: "high"
tags:
  - "core"
  - "hq:feature:f-hq-feels-laggy"
source: "Graview HQ feature:f-hq-feels-laggy"
---
