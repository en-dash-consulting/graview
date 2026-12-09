---
id: "a45913a0-5d74-4e64-bd87-8fde06272684"
type: "change"
title: "An act's check says when it would change nothing, and whether it loses nothing"
slug: "f-act-would-change-nothing"
intent: "From HQ feature:f-act-would-change-nothing (Cloud, 2026-12-01, one-tap widget acts): (1) mayRun/mayRunEach answers allowed for an act whose fixed sets already hold on the record (Decline on an already-declined vendor); it should say would-change-nothing. (2) There is no positive mark that an act loses nothing (only destructive); hosts guess from structural signals. A derived losesNothing (with a declared override) lets hosts offer one-tap acts without guessing."
acceptanceCriteria:
  - "mayRun and mayRunEach answer a distinct would-change-nothing for an act whose fixed sets already hold, with the act's sentence for it (core unit test)"
  - "Each act's description (describeApp and the tool surface) carries losesNothing, derived (no severs, removes or destructive effects, no overwrite of a typed value) and overridable in the declaration; graview check explains a declared one that contradicts the act"
  - "Cloud's widget filter can read both (stated in the changeset's Compatibility line)"
priority: "medium"
tags:
  - "core"
  - "tools"
  - "hq:feature:f-act-would-change-nothing"
source: "Graview HQ feature:f-act-would-change-nothing"
---
