---
id: "820e6548-fe6a-4299-bb1f-8d05d48c6e7f"
type: "change"
title: "0.4.5: A date plus a number adds days, and an app served through its storage port gets undo and every option the memory store has"
slug: "release-0-4-5"
intent: "What the 0.4.5 batch (batch/0-4-5, #1121) carries, every pull request merged into main since 0.4.4: #1111 and #1117, #1119, #1120 (security and reliability fixes), #1113 (acts on records seen far down a chain through a port), #1114 (a date plus a number adds days), #1115 (a key unique within a relation stays cheap), #1116 (every store option through a port) and #1118 (undo through a port)."
acceptanceCriteria:
  - "**A date plus a number adds days** in a rule, and the check refuses date arithmetic it can't mean."
  - "**Undo through a storage port** is judged as in memory, within the same horizon."
  - "**Every store option reaches a port app**, and one the port can't judge is refused at open."
  - "**Acts on records seen far down a chain** work through a port as in memory."
  - "**A key held unique within a relation** costs a few reads per write however many teams hold it."
  - "**Security and reliability fixes.**"
  - "**Every byte budget holds in fail mode on the batch.**"
shippedIn: "0.4.5"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.4.5"
---
