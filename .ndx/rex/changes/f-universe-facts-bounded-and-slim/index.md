---
id: "22dc11b8-87d3-48ac-99c2-0e46b9ef86d9"
type: "change"
title: "The universe's in-app facts stop on time and come in a slim entry"
slug: "f-universe-facts-bounded-and-slim"
intent: "From HQ feature:f-universe-facts-bounded-and-slim (Cloud brief b-cloud-2026-12-03-universe-facts). 1. facts (hub in-app) checks its budget only between kinds and always finishes the first kind whole; sketchOf hashes every label collected many times over. On a large app one call keeps the room busy past the caller's timeout and the room cannot cancel it. Ask: check the budget inside a kind, cap records per kind and labels per sketch. 2. answerInApp bundles every question type and universeTools is the only source of the describe tool's words, pulling in find and route too. Ask: a facts-only entry and a separate export of the describe_universe tool definition. 3. CloudFacts has no last-used field; Cloud adds host.lastUsed itself. Ask: a field for it in the host's facts."
acceptanceCriteria:
  - "facts stops within its budget inside a single large kind and says it stopped short (unit test with a kind past the cap)"
  - "facts caps the records it reads per kind and the labels a sketch hashes (unit test)"
  - "A facts-only entry answers the facts question without reaching find or route, and the describe_universe tool definition is exported on its own (unit test on the entry's imports)"
  - "The host's facts carry a lastUsed field the universe reports (unit test)"
  - "@graview/hub/runtime still reaches no node: builtin (existing test)"
priority: "high"
tags:
  - "hub"
  - "universe"
  - "cloud"
  - "hq:feature:f-universe-facts-bounded-and-slim"
source: "Graview HQ feature:f-universe-facts-bounded-and-slim"
---
