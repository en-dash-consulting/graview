---
id: "82a44e23-d486-4749-a7b7-ef48fba52885"
type: "change"
title: "A declared job is reachable from the bar when the home is the app's own, and a place answering it is no repeat"
slug: "f-declared-job-drawn-somewhere"
intent: "From HQ feature:f-declared-job-drawn-somewhere: an app declares jobs in purpose.jobs, but when its Home is a view of its own (a worker view or views.home) a declared job is drawn nowhere a person sees it, so a question like \"What's waiting on me?\" cannot be found. And a place added to answer a job is called a repeat of a board showing the same split (design-repeated-place). Offer each job from the bar while the home is its own, at a page that lists the job's records with its act; count a place whose lists are exactly the job's records as answering it, so the bar shows it once and the design check does not call it a repeat."
acceptanceCriteria:
  - "An app with a custom home view and a declared job offers the job's ask from the bar for a seat that may see its kind (unit test)"
  - "Opening the job from the bar lists its records, each with the job's act (unit test, harness claim aDeclaredJobIsOfferedFromTheBarUnderAHomeOfTheAppsOwnAndOpensItsRecords)"
  - "With a lens answering the job, the bar shows the lens once and no entry for the job (unit test, harness claim)"
  - "The design check raises no design-repeated-place for a place that answers a declared job (unit test)"
  - "A seat that may not see the job's kind is not offered the job, and its page lists none of its records (unit test)"
priority: "high"
tags:
  - "core"
  - "pages"
  - "primitives"
  - "hq:feature:f-declared-job-drawn-somewhere"
source: "Graview HQ feature:f-declared-job-drawn-somewhere"
---
