---
id: "3fb3f4c5-fc96-4d7a-8a39-c42cc0bf642a"
type: "change"
title: "A long status board draws two blocks of cards before it measures the window"
slug: "f-long-board-first-draw"
intent: "Found on batch/0-4-10: a long status board's first draw laid out sixty cards of its first column before it knew the window's height. It now draws two blocks of cards first, so the first draw lays out about a third less."
acceptanceCriteria:
  - "A long status board's first draw, before the window is measured, draws two blocks of cards and not sixty cards of its first column (unit test in @graview/primitives, a-long-status-board-draws-only-the-cards-near-the-screen)"
priority: "medium"
tags:
  - "primitives"
  - "performance"
source: "batch/0-4-10"
---
