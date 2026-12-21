---
id: "0a92b109-7b07-4030-932a-9726bfdea71e"
type: "change"
title: "A hosted page carries only the view limits it enforces, and less of what 0.3.14 added up front"
slug: "f-view-checks-off-the-page"
intent: "After the author-only checks left a hosted page (PR #990), validateViews, most of core's document/views.ts at about 16.7 KB, was the largest checker code a page that compiles its document carried. Split what guards the drawing (the depth and the size a view is held to) from what only tells an author what to fix, keep the first on the page and move the second to the checker. Then read what 0.3.14 added up front and move what a page does not need at first draw behind a door it already has, without making a first draw or a live write slower or changing what any of it does."
acceptanceCriteria:
  - "A hosted page that compiles its document carries the view limits and none of the view check's words up front, held by a test that builds the page as Cloud builds it (tests/a-hosted-page-carries-only-the-view-limits-it-enforces.test.ts)"
  - "A view past its depth or size is still refused by the page's own compile, a malformed block's contents counted, and the test goes red when that guard is removed (packages/core/tests/document/a-page-refuses-a-view-it-cannot-draw-in-time.test.ts)"
  - "The checked compile, the composer and readDocument still say every view finding, the limits once"
  - "The up-front delta against the base is reported for every budget entry"
priority: "medium"
tags:
  - "core"
  - "budget"
  - "hosted-page"
  - "hq:feature:f-view-checks-off-the-page"
source: "Graview HQ feature:f-view-checks-off-the-page"
---
