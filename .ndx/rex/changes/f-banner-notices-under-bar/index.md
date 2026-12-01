---
id: "8e162fff-49ff-44a8-8241-c7fe56600f5c"
type: "change"
title: "Banner notices sit under the one face's bar, not over it"
slug: "f-banner-notices-under-bar"
intent: "From HQ feature:f-banner-notices-under-bar (Cloud, 2026-12-01). In one-face apps, kind: \"banner\" notices are anchored to the window root (placeAtTheTop, top 0) and cover the app's bar and places tabs; notices.d.ts promises they sit under the bar. Seen with Cloud's offline and held banners. A banner sits under the one face's bar (and under a host's top inset, feature:f-host-top-inset) and does not cover the bar or its tabs."
acceptanceCriteria:
  - "On the one face, a banner notice is placed under the bar and its tabs, never over them, at 390 and 1280 (harness claim)"
  - "A banner under the bar respects a host's top inset where one is set (unit test)"
  - "The other faces keep their banner placement (existing harness claims hold)"
priority: "high"
tags:
  - "primitives"
  - "pages"
  - "one-face"
  - "notices"
  - "hq:feature:f-banner-notices-under-bar"
source: "Graview HQ feature:f-banner-notices-under-bar"
---
