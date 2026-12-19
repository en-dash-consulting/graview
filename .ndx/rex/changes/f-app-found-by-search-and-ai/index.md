---
id: "f99acc6a-bd74-4f77-bb46-3a5b78923af3"
type: "change"
title: "A public app is found and quoted by search engines and AI assistants: page titles and descriptions, a sitemap, structured data and llms.txt, from the declaration, on by default and adjustable"
slug: "f-app-found-by-search-and-ai"
intent: "From HQ feature:f-app-found-by-search-and-ai, Nick's request of 2026-12-19: \"Seo/aeo/geo built-in and optional/configurable\". From the declaration and the static pages (@graview/pages/static): each page's title, description, canonical address and share card; a sitemap and robots rules; schema.org JSON-LD, where a kind says what it is and which fields fill it; an llms.txt of the public places, and each public page readable without running it. One setting in the declaration: on for a public app, off with one switch, a kind, place or record left out, a title and description of one's own, and whether AI crawlers may read it. graview serve answers all of it; a host serves the same functions. Everything is judged as a signed-out visitor."
acceptanceCriteria:
  - "graview serve answers a sitemap listing exactly the places and records a signed-out visitor may open (integration test)"
  - "No record or field a signed-out visitor may not see appears in the head, the sitemap, the structured data or llms.txt (unit test over every shipped app)"
  - "A kind's structured data is valid schema.org JSON-LD, and graview check names a mapping to a field the kind lacks (unit test)"
  - "The switch off answers noindex and no sitemap; a private app answers the same whatever it declares (unit test)"
  - "A title and description written in the declaration win over the derived ones (unit test)"
  - "None of it adds to a page's first load (budget test)"
  - "graview-ship and graview-host-page say it; site docs rebuilt; changeset with a Compatibility line"
priority: "medium"
tags:
  - "pages"
  - "ship"
  - "core"
  - "skills"
  - "hq:feature:f-app-found-by-search-and-ai"
source: "Graview HQ feature:f-app-found-by-search-and-ai"
---
