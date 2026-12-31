---
id: "d8a9118a-33b0-44f8-98e5-034296fdb1f2"
type: "change"
title: "Release 0.4.15"
slug: "release-0-4-15"
intent: "What the 0.4.15 batch (batch/0-4-15, #1227) carries: #1217 (Better UI outlines only while hovered, and can be a prompt), #1218 and #1228 (a record's page leads with what it asks, and offers a tie its More fields fold hides), #1219 (security and reliability fixes), #1220 and #1225 (a page opens an app served through the storage port on windows, over the live socket), #1221 (the port's history at any depth and the graph's fingerprint in steps), #1222 (a build's PR into a batch warns on byte ceilings), #1223 (a view's records named from what it reads), #1224 (the storage port split so a host loads only what it calls), #1226 (a port's writes cost what they did before history), and #1229 (a stored datetime an earlier version took still loads)."
acceptanceCriteria:
  - "**A page opens an app served through the storage port a window at a time, over the live socket (`openWindowed`, `WindowCache`, `portLiveProtocol`).**"
  - "**The port's history pages at any depth, and the graph's fingerprint is taken in steps.**"
  - "**The storage port's methods are functions on their own entries under `@graview/core/storage/*`.**"
  - "**A large change through a storage port costs about what it did before the port kept history.**"
  - "**A record's page leads with what it asks, and a tie behind More fields is offered among its acts.**"
  - "**Better UI outlines only while hovered, and `ai.betterUi` can be a prompt.**"
  - "**A stored datetime an earlier version took loads, found as `moment-from-before`.**"
  - "**Security and reliability fixes.**"
shippedIn: "0.4.15"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.4.15"
---
