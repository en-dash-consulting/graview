---
"@graview/core": patch
"@graview/primitives": patch
"@graview/pages": patch
"@graview/embed": patch
"@graview/guest": patch
---

A job an app declares is drawn somewhere a person finds it when the app's home is a view of its own. The derived home opens on `purpose.jobs`, but a worker view or a home spec drew what it drew, and a question like "What's waiting on me?" was answered nowhere a person saw. While the home is the app's own, the bar now offers each job a seat's roles hold, over a kind it may see, as a place right after Home, named by its question; the first two with records stand on the row unless `pages.primary` says which places do, and the rest are in More. It opens at `/~jobs/<name>`: the question as the title, every record it holds as the seat sees them, and the job's act on each, as the derived home draws a job. A titled blocks place whose every list is exactly a job's records (its kind, narrowed by its `where`, sorted or not) answers that job: the bar offers the place once and no second entry for the job, and the design check no longer calls it a column of a board drawn again (`design-repeated-place`). `placeAnsweringJob`, `listAnswersJob`, `jobsOffered` and `jobPath` on `@graview/core` say which place answers a job and which jobs a seat is offered.

Compatibility: additive. An app whose home is its own and that declares jobs shows them on the bar; one with a derived home, or no jobs, sees no change. `barPlaces` takes an optional `app`, and its `views` may carry `homeView`; the routed face answers `/~jobs/<name>`, under `~` so no kind's list is shadowed. `design-repeated-place` is no longer raised for a place that answers a declared job.
