---
id: "13c308d7-718d-40c4-aee3-4b7e8dda4dcf"
type: "change"
title: "Release 0.4.17"
slug: "release-0-4-17"
intent: "What the 0.4.17 batch (batch/0-4-17, #1254) carries: #1253 (what a server serves a seat through moves to `@graview/core/serving`, off the pages), the storage port's fewer history rows, declared parts (`arrangedLists`, `uniqueWithin`) and history rebuilt after a rollback (`stepHistoryRebuild`), a migration that resets history reported, #1252 (small host hooks: an embed's site, the report link, a job's bar item, the studio's host fonts and views), a guest frame that holds still once it fits, the worker fixture built from Cloud's real imports, and #1255, #1256, #1257 and #1258 (security and reliability fixes)."
acceptanceCriteria:
  - "**A host that opens its own store adds `import \"@graview/core/serving\";`, and without it a store refuses to serve rather than serve otherwise (`ServingPartNotLoaded`).**"
  - "**A storage port loads only the parts its apps declare (`openPortStore({ port, app, parts })`), refusing an act that needs one not loaded with `PortPartNotLoaded`.**"
  - "**After an older Graview began a port's history again, `stepHistoryRebuild` builds it back in steps from the log.**"
  - "**An embed's mount takes the site it serves, a public page carries the host's report link, and a job can name its bar item or stay off the bar.**"
  - "**Security and reliability fixes.**"
shippedIn: "0.4.17"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.4.17"
---
