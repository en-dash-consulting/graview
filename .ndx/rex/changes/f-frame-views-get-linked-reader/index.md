---
id: "2beb8356-5382-43b8-b723-802af2d69211"
type: "change"
title: "Frame views read linked records too: mountGuestView and registerFrameView pass the host's linked reader"
slug: "f-frame-views-get-linked-reader"
intent: "From HQ feature:f-frame-views-get-linked-reader (Cloud's brief b-cloud-2026-12-14-frame-views-linked). Worker views get the linked reader (MountWorkerViewOptions.linked, from the provider's linkedReads); frame views don't, so graview.linked(...) in a frame always reads as not read. Add linked to mountGuestView's options and pass it through registerFrameView from the provider, with walks as worker views have them."
acceptanceCriteria:
  - "A frame view reads a linked record as the viewer through graview.linked (test in @graview/guest)"
  - "A frame view walks on from a linked record as a worker view does (test)"
  - "Where the viewer cannot open the far app, a frame view gets the same no-access marker a worker view gets (test)"
priority: "high"
tags:
  - "guest"
  - "hq:feature:f-frame-views-get-linked-reader"
source: "Graview HQ feature:f-frame-views-get-linked-reader"
---
