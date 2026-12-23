---
id: "6601599b-cc50-4f40-85d0-68dc045b3215"
type: "change"
title: "A public app is found by search and AI: each page says what it is, a sitemap, robots rules, structured data, llms.txt and Markdown pages, all read as the signed-out visitor, adjusted in one key"
slug: "f-app-found-by-search-and-ai"
intent: "From HQ feature:f-app-found-by-search-and-ai, asked by Nick: search, answer and generative engines built in, optional and configurable. Code: packages/core/src/findable.ts, findable-shape.ts, document/findable-spec.ts and cli/check/findable.ts, packages/pages/src/found.ts and static.ts, packages/ship/src/cli.ts, packages/graview/src/index.ts, scripts/build-preview-page.mjs, packages/studio/src/to-declaration.ts."
acceptanceCriteria:
  - "Each public page's head says its title, description, canonical address and share card, from the kind's label, its describe line and the app's purpose (unit tests)"
  - "The sitemap lists exactly the places and records a signed-out visitor can open, and robots rules point to it (unit tests; served by graview serve in an integration test)"
  - "Structured data of each type's shape: event, place, product, article, person, FAQ, with defaults otherwise, checked in a test (unit tests; served)"
  - "llms.txt lists the public places and records, and each public page is readable as Markdown and plain HTML without running the page (unit tests; served)"
  - "One key, findable: off with false (every page noindex), hide a kind, a place or a record, the app's own title and description, AI crawlers allowed or not; graview check holds what it names (unit tests)"
  - "No record or field a signed-out visitor may not see, and nothing unpublished, is in any output, whatever seat a request names (unit tests over every output; served)"
priority: "high"
source: "Graview HQ feature:f-app-found-by-search-and-ai"
tags:
  - "core"
  - "pages"
  - "ship"
  - "hq:feature:f-app-found-by-search-and-ai"
---
