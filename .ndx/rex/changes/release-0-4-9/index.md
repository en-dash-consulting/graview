---
id: "767a958b-e65d-4929-999b-21fd18a6c607"
type: "change"
title: "0.4.9: A seat's view holds only what it reads, and a store holds the declaration it is handed"
slug: "release-0-4-9"
intent: "What the 0.4.9 batch (batch/0-4-9, #1155) carries: #1150 and #1152 (security and reliability fixes: a seat's view holds only what it reads), and the fixes made on the batch: a store freezes the declaration it is handed, so one compiled app serves every store made from it, and `rereadLinked` on @graview/core."
acceptanceCriteria:
  - "**A seat's view holds only what it reads.** It answers the reads and acts named for it, and what it hands on of the store's settings is its own copy."
  - "**A store holds the declaration it is handed.** Its schema, each kind's definition, its acts and its rules stay as they were when the store was made."
  - "**`rereadLinked(store)`** tells every reader of a store, or of the store behind a seat's view, that something read beside its graph was answered."
  - "**Security and reliability fixes.**"
  - "**Every byte budget holds in fail mode on the batch.**"
shippedIn: "0.4.9"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.4.9"
---
