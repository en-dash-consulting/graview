---
id: "be55b28c-38ab-4fb0-b40b-734e4bd2382a"
type: "change"
title: "The page composer stays light: the lens check does not bring the store"
slug: "f-composer-without-the-store"
intent: "From HQ feature:f-composer-without-the-store (Cloud, 2026-12-06, on taking 0.2.31). @graview/core/composer bundled on its own grew from 483,721 to 636,239 B minified (159,518 to 211,842 gzipped) because 0.2.31's revisions/policy-views.ts builds a Store to judge each role's seat, which makes store, seen, graph, the op log, withheld and validate-graph live through composer -> composer-check -> cli/check/lenses -> revisions/policy-views. The repo's COMPOSER_BUDGET measures the door on a page that already carries the store, so it missed it. Asked: judge a view's acts and reads from the policy and sight functions without a Store (or move the import behind the host-side checkApp), the composer back near 0.2.30's size, and a budget on the composer bundled on its own."
acceptanceCriteria:
  - "@graview/core/composer bundled on its own (esbuild, browser, minified) carries no src/store.ts, seen.ts or ops/log.ts and is within 2% of 0.2.30's 483,721 B (a budget test that measures it alone)"
  - "viewsPolicyBreaks, viewsRefusedByPolicy and checkApp(app, { views }) say the same as in 0.2.31 (unit test a-policy-change-names-the-views-it-breaks still passes)"
priority: "high"
tags:
  - "core"
  - "budget"
  - "cloud"
  - "hq:feature:f-composer-without-the-store"
source: "Graview HQ feature:f-composer-without-the-store"
---
