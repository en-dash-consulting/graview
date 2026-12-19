---
id: "0234f31d-00b6-4614-9f3b-f8cc54a51147"
type: "change"
title: "A hidden home view isn't named as drawing the home, a file's hint says its extension, and a long app name in the pill stays on one line"
slug: "f-after-0-3-8-small-fixes"
intent: "From HQ feature:f-after-0-3-8-small-fixes, three asks from Cloud after taking 0.3.8. Code: packages/core/src/document/describe-place.ts, revisions/touched.ts, schema/file-fields.ts and packages/primitives/src/app-bar.tsx."
acceptanceCriteria:
  - "describePlace and placesTouched pass over a hidden view of the home (unit test for describePlace)"
  - "A field that takes application/octet-stream or MacBinary says BIN files, once (unit test)"
  - "A name too long for the phone's pill stands on one line, cut short, at 320 and 390 (nav-styles harness)"
priority: "high"
source: "Graview HQ brief:b-cloud-2026-12-19-took-0-3-8"
tags:
  - "core"
  - "primitives"
  - "hq:feature:f-after-0-3-8-small-fixes"
---
