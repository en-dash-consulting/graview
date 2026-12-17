---
id: "3adcfa7a-4af5-4aaf-af23-82e1808eb9e0"
type: "change"
title: "The talks page at doubled text size measures about 226,000 px tall, and the last-row claim judges only the normal size"
slug: "f-zoomed-talks-page-measures-huge"
intent: "In verify-pages' theLastRowScrollsClearOfTheFoot, the sample at a 32px root for rota/gauntlet /talks at 390 wide records end: 225969, a page about 226,000 px tall at doubled text size, in Chromium, Firefox and WebKit on main since 0.3.0; on 2026-11-12 it measured 633. The claim judges only root 16, so nothing fails. Find why the page grows that tall at a 32px root and fix it, then let the claim judge root 32 too."
acceptanceCriteria:
  - "The cause of the /talks page's height at a 32px root and 390 wide is found and fixed, and the sample's end is back to a page's own length in Chromium, Firefox and WebKit (harness pages)"
  - "theLastRowScrollsClearOfTheFoot judges the root 32 samples as well as root 16 (harness pages)"
priority: "medium"
tags:
  - "pages"
  - "primitives"
  - "harness"
  - "hq:feature:f-zoomed-talks-page-measures-huge"
source: "verify-pages verdicts on main since 0.3.0"
---
