---
id: "2c31f4fe-5c8f-453c-9c0d-5bd7a8d4f9d6"
type: "change"
title: "0.4.7: A port write across a quarter hour stays in its working set, and a page keeps typing"
slug: "release-0-4-7"
intent: "What the 0.4.7 batch (batch/0-4-7, #1143) carries, every pull request merged into main since 0.4.6: #1137 (a write through the storage port that crosses a quarter hour stays in its working set), #1140 (a seat's own words are read through a port as in memory), #1142 (a page that can't see another person's change keeps typing), and #1136, #1139, #1141 (security and reliability fixes)."
acceptanceCriteria:
  - "**A write through a storage port that crosses a quarter hour** reads no more than its working set."
  - "**A seat's own words** are read and counted through a storage port as in memory."
  - "**A page that can't see another person's change keeps typing.**"
  - "**Security and reliability fixes.**"
  - "**Every byte budget holds in fail mode on the batch.**"
shippedIn: "0.4.7"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.4.7"
---
