---
id: "94adb33f-bfb0-4226-8e69-8c0c512442f6"
type: "change"
title: "An app's automatic first home leads with its jobs, never \"0 … and 0 …\""
slug: "f-first-home-leads-with-jobs-not-zeros"
intent: "From HQ feature:f-first-home-leads-with-jobs-not-zeros (Cloud brief b-cloud-2026-11-29-first-home-zeros). Cloud's audit found a near-first build whose home leads with \"0 skills, 0 designs, 0 tools…\" then \"Nothing right now.\" The automatic home's headline counts every kind, zeros included. Ask: the home drawn from the declaration leads with the app's purpose or its jobs (questions it answers), drops zero counts and empty sections, and gives an empty app one line saying what to add first. Done when a new app with 0–3 records shows no zero counts and no empty sections on its home, at 390 and 1280."
acceptanceCriteria:
  - "The home composed from a declaration never says a zero count, and leaves out a section with nothing in it (unit test in core's compose-home)"
  - "An app with no records gets one line on its home saying what to add first, named from its declaration (unit test)"
  - "The home leads with the app's purpose or jobs where it declares them (unit test)"
  - "A new app with 0–3 records shows no zero counts and no empty sections at 390 and 1280 (harness claim)"
priority: "high"
tags:
  - "core"
  - "compose"
  - "home"
  - "hq:feature:f-first-home-leads-with-jobs-not-zeros"
source: "Graview HQ feature:f-first-home-leads-with-jobs-not-zeros"
---
