---
id: "11bf65c4-0847-47dd-b549-f55d12a4b7c3"
type: "change"
title: "The local hub: one process that knows the apps registered on this machine, opens each at its address and gives an agent each app's tools"
slug: "f-graverse-local-hub"
intent: "From HQ feature:f-graverse-local-hub (FR-242, the Graverse's first pass, PR 2 of the framework design): a new package, @graview/hub, dispatched by graview hub (start, stop, status, add, remove, use, list, open), keeps a registry in ~/.graview/hub.json (GRAVIEW_HOME for tests) by each app's declared address, with every checkout of one app under it; runs on 127.0.0.1 only and answers only with the key kept in ~/.graview/door-key; opens each app at /@<space>/<app>/ through the serve or preview that holds its store, or serves the current checkout itself when nobody does, never opening a store another process holds; and gives an agent each app's own tools at /@<space>/<app>/mcp, under that app's rules and sight, with describe_universe and open_app on /mcp. The catalog, find everywhere and route (FR-244) and the Graverse page (FR-245) follow."
acceptanceCriteria:
  - "the hub listens on loopback only and refuses a request without the key"
  - "a second hub start says where the running hub is and starts nothing"
  - "a hub lock left by a killed process is taken over"
  - "adding a second checkout of one address lists one app with two checkouts and keeps the first current"
  - "two folders declaring one address with no shared history are refused in a sentence"
  - "an app with no build is listed as not built, with the command to build it"
  - "an app with only a seed is read from the seed and said to be seed-only"
  - "the hub reads a store a running serve holds through that serve, and never takes its hold"
  - "nothing is written under the real home folder by any test"
priority: "high"
tags:
  - "graview"
  - "hub"
  - "graverse"
  - "hq:feature:f-graverse-local-hub"
source: "Graview HQ feature:f-graverse-local-hub; graview-cloud docs/design/graverse.md (Decided); Nick 2026-11-30: one namespace with Cloud, agents may act through the hub's per-app MCP, the hub does not start at login"
---
