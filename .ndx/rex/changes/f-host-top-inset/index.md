---
id: "6be24bee-3991-47e7-88c2-1c7ff7c0831b"
type: "change"
title: "A host can make room above the one face's bar"
slug: "f-host-top-inset"
intent: "From HQ feature:f-host-top-inset (Cloud brief b-cloud-2026-12-01-host-top-inset). A host wants a strip above the app (Cloud's staff announcements) that takes room instead of covering the one face's bar. Today one-place sizes everything from the window and reads no offset. Ask: a mount option, or an honored CSS custom property such as --graview-host-top, that the one face's fixed bar, page panel, Map, level control, the window size the layout is computed from, and top notices all respect. It goes in docs/stability.md as a host surface with a Compatibility line."
acceptanceCriteria:
  - "A host that sets the top inset (mount option and/or --graview-host-top) gets the one face's bar, page panel, Map and level control laid out below it, and the layout computed from the height left (unit test)"
  - "With an inset, nothing of the one face is drawn under the host's strip at 390 and 1280, and with none the face is unchanged (harness claim on the one-face harness)"
  - "The inset is named in the embed's and mount's types and in docs/stability.md, with a Compatibility line on the changeset"
priority: "high"
tags:
  - "pages"
  - "embed"
  - "one-face"
  - "hq:feature:f-host-top-inset"
source: "Graview HQ feature:f-host-top-inset"
---
