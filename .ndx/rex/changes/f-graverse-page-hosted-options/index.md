---
id: "f-graverse-page-hosted-options"
type: "change"
title: "The Graverse page fits a hosted account: turn off local-only parts, host folders, host words and a slot for host controls"
slug: "f-graverse-page-hosted-options"
intent: "From HQ feature:f-graverse-page-hosted-options (Cloud's brief b-cloud-2026-12-16-graverse-page-hosted): Cloud serves @graview/graverse at its own address, where the local hub's parts do not fit. One typed options object on mountGraverse turns off the apps on this machine and what is kept across apps, gives the host's words and a slot for its controls; the page follows describe to the end and groups apps by the host's folder. Defaults keep the local page. With it, Cloud's axe findings on the page's outline (heading order, the hint outside a landmark)."
acceptanceCriteria:
  - "manage: false leaves out Apps on this machine and asks nothing of /hub/*; the default draws it (test)"
  - "kept: false leaves out Kept across apps, Save this search, Bookmark and Choose and calls no Graverse tool; the default draws them (test)"
  - "describe is followed to the end across more than 40 apps, with a cap that says how many are not counted yet and counts the rest at a press (test)"
  - "an app's host folder groups it under its space (test)"
  - "host words replace loading, empty and unreachable; the defaults stay the hub's (test)"
  - "a host control lands in a slot after the find box and survives every drawing of the index (test)"
  - "the outline goes h1, h2, h3 and every word sits in a landmark, on the hub's page and mounted in a plain element (harness: graverse, theOutlineGoesH1H2H3AndEveryWordSitsInALandmarkWhereverThePageIsMounted)"
priority: "medium"
tags:
  - "graview"
  - "graverse"
  - "hq:feature:f-graverse-page-hosted-options"
source: "Graview HQ feature:f-graverse-page-hosted-options"
---
