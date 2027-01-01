---
id: "fd695b91-14ab-4e6a-8397-2784f2298fbd"
type: "change"
title: "Release 0.4.19"
slug: "release-0-4-19"
intent: "What the 0.4.19 batch (batch/0-4-19, #1273) carries: #1268 (a hosted page loads about 17 KB less before it draws where its host hands it the declaration and 20 KB less where it hands a compiled app, what a page does not draw with moved to `@graview/core/words`, `/forms`, the new `/count` and `/view-host`, and `@graview/studio/kept`), a calendar connection's first pass that brings a log written before 0.4.18 up to date once, a derived value that works out to nothing clearing its field, and #1267, #1270, #1271 and one batch fix (security and reliability fixes)."
acceptanceCriteria:
  - "**A host that imports `changeInOneLine`, `keptArguments`, the seen counts or the view host's checks from `@graview/core` imports them from `@graview/core/words`, `/forms`, `/count` and `/view-host`; their types stay on `@graview/core`.**"
  - "**A hosted page fetches what it does not draw with only where it is used, and loads about 17 KB less before it draws.**"
  - "**A calendar connection's first pass after opening brings a log written before 0.4.18 up to date, once (`SyncEngine.keepWhole`).**"
  - "**A derived value that works out to nothing clears its field rather than refusing the change.**"
  - "**Security and reliability fixes.**"
shippedIn: "0.4.19"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.4.19"
---
