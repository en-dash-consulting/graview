---
id: "73254ea2-3394-4445-9230-51345abc0793"
type: "change"
title: "Release 0.4.18"
slug: "release-0-4-18"
intent: "What the 0.4.18 batch (batch/0-4-18, #1266) carries: #1261 (what a server serves through is two pieces, `@graview/core/serving/present` and `/busy`), #1260 (`RunningConnections.dispose()`, and the CPU budget for Cloud's worker's imports holding on a busy runner), and #1263, #1262, #1250, #1265 and #1264 (security and reliability fixes), with the budget raises Nick approved."
acceptanceCriteria:
  - "**A host may import `@graview/core/serving/present` or `/busy` alone, and a store missing a piece refuses what needs it with `ServingPartNotLoaded.piece`.**"
  - "**`RunningConnections.dispose()` lets go of every hold a runner put on its store, and a runner replaced over the same store leaves nothing unheld in between.**"
  - "**`interactionBy` takes the seat, and `interactionsServed` serves each seat only the AI entries it may read.**"
  - "**Security and reliability fixes.**"
shippedIn: "0.4.18"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.4.18"
---
