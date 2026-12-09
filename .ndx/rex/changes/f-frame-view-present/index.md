---
id: "aa8a11f5-0f98-48e2-90f1-054fecc8d2a6"
type: "change"
title: "A frame view can open its place in present mode (a deck of data-slide elements)"
slug: "f-frame-view-present"
intent: "From HQ feature:f-frame-view-present (Cloud, 2026-12-07): FrameViewManifest has no present, checkFrameView ignores it and registerFrameView does not draw it. A deck steps through data-slide elements, which in a frame live in the frame's own document, so the host page cannot step them. Cloud refuses present on propose_frame_view. Asked: present for frame views (the frame steps its own slides on the host's keys), or a documented 'not for frames'."
acceptanceCriteria:
  - "FrameViewManifest takes present; checkFrameView checks it; registerFrameView opens the place as a deck"
  - "The host forwards next/previous/escape to the frame, which steps its own data-slide elements and reports the slide it is on (guest unit test and a harness claim)"
  - "The graview-worker-view skill says how present works in a frame"
priority: "medium"
tags:
  - "guest"
  - "views"
  - "hq:feature:f-frame-view-present"
source: "Graview HQ feature:f-frame-view-present"
---
