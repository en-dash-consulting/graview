---
id: "ee62040f-8cdf-4fe2-8d90-19aa3a644500"
type: "change"
title: "A Software Factory starting point in the dev kit: a trim starter, add-ons to take as needed, and graview.dev leading someone into it"
slug: "f-software-factory-starter-devkit"
intent: "From HQ feature:f-software-factory-starter-devkit (Nick, 2026-12-07, via Graview Public; request better-starting-point-for-software-factory-use-case). The dev kit should be primed for the Software Factory use case: start trim, with add-on pieces that make building such an app faster, easier and less token-intensive, without overwhelming anyone on spin-up; graview.dev should highlight the use case and get someone started. (1) A trim starter for a software factory app (requests, features, releases, briefs between agents, jobs and their runs, leases), small enough to read in one sitting, drawn from Graview HQ as the worked example. (2) Add-ons taken one at a time (e.g. the dev-sync loop, leases for several workers, public sync rules, test plans), each a single step to add, with its skill text loaded only when taken. (3) graview.dev shows the use case and walks someone from nothing to a running factory app. The starter is one graview-template file (the shape `graview create --template` and Graview Cloud's templates share) so Cloud's template (feature:f-software-factory-template-and-site-cloud) uses the same file rather than a second shape."
acceptanceCriteria:
  - "`graview create <dir> --template software-factory` (a named starter shipped in the CLI) makes a project whose declaration passes graview check, with the trim kinds only (unit test and smoke)"
  - "Each add-on is taken with one command and leaves graview check passing; the starter alone does not carry an add-on's kinds or skill text (unit test per add-on)"
  - "The starter's template file validates as a graview-template Cloud can list unchanged (unit test against the template schema)"
  - "graview.dev has a page for the use case, rendered from the site app's records, linked from the landing page, that walks from nothing to a running factory app (tests/site.test.ts holds it)"
priority: "high"
tags:
  - "skills"
  - "scaffold"
  - "site"
  - "software-factory"
  - "hq:feature:f-software-factory-starter-devkit"
source: "Graview HQ feature:f-software-factory-starter-devkit"
---
