---
id: "94d006eb-878a-47d2-b1ee-86fc539e5545"
type: "change"
title: "The large app's times are held beside the machine they ran on"
slug: "f-main-is-red-nightly-2026-12-29-large-app-times-by-the-machine"
intent: "The large-app harness's time claims fail at random on slower GitHub runners, the same code taking 15–20% longer on one runner's CPU than another's. Before each timed step the page times a fixed piece of script work in the same throttled page, and each time is held to its budget as measured over that factor, so a slower machine is given room and a slower build is not."
acceptanceCriteria:
  - "Before each timed step, desk and phone, the page times a fixed piece of script work, and the verdict records that time and the heap beside it by step (harness: large-app)"
  - "Every time claim, desk and phone, holds measured / factor to its budget, factor max(1, observed / reference) and at most 2, the work timed with the phone's throttle lifted, the median of the runs' scaled times, with measured, factor and scaled on the claim (harness: large-app)"
  - "The verdict names the runner's CPU model and core count (harness: large-app)"
  - "A home slowed on purpose by fixed script work fails its scaled claim on GitHub's runner (harness: large-app, scratch branch, never merged)"
priority: "high"
tags:
  - "harness"
  - "scripts"
  - "hq:feature:f-main-is-red-nightly-2026-12-29"
source: "Graview HQ feature:f-main-is-red-nightly-2026-12-29"
---

The phone's back-to-the-home and lease-renewal claims failed on some runners and held on others for the same code. The reference work is the fastest runner's time, so there the budgets are the ones set.
