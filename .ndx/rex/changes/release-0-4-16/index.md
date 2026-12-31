---
id: "f4151a3e-bb98-489e-a0c1-8e9b55206e0f"
type: "change"
title: "Release 0.4.16"
slug: "release-0-4-16"
intent: "What the 0.4.16 batch (batch/0-4-16, #1240) carries: #1232 (a view's manifest judged from an entry of its own, so a server that judges manifests loads far less), #1247 (a storage port tells its host when it starts its history afresh), #1246 (the guest harness asks a present-only visitor before a link inside a view opens), and #1231, #1234, #1235, #1236 and #1237 (security and reliability fixes)."
acceptanceCriteria:
  - "**A view's manifest is judged from `@graview/guest/host/manifest`, an entry that reaches no React and none of the view host.**"
  - "**A storage port tells its host when it starts its history afresh (`PortStoreOptions.onHistoryReset`, `HistoryReset`), or warns without one.**"
  - "**A visitor served an app as it is now is shown the address of a link inside a view, and asked, before it opens.**"
  - "**Security and reliability fixes.**"
shippedIn: "0.4.16"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.4.16"
---
