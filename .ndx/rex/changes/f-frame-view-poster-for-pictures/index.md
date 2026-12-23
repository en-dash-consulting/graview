---
id: "67581e30-75dd-42ff-ac4d-ff8241a3ec18"
type: "change"
title: "A frame view that draws WebGL names a still for pictures, and a picture that cannot draw its 3D says so"
slug: "f-frame-view-poster-for-pictures"
intent: "From HQ feature:f-frame-view-poster-for-pictures. A picture of a frame view taken in a browser without WebGL shows a blank or a fallback, so an agent checking its work cannot tell a working view from a broken one. A frame manifest takes `poster` (an image field of its kind, or a file of the app), checked by checkFrameView; the headless picture (packages/guest/src/headless/) reports a frame whose webgl or webgl2 context came back null with the sentence \"this view asked for WebGL, which pictures can't draw\" and draws the poster in its slot; describe_place's view part (packages/core/src/document/describe-place.ts) carries it."
acceptanceCriteria:
  - "A frame that asks for WebGL where there is none is described with the sentence, not as a working view (unit test, headless)"
  - "A view with a poster is pictured as that still where WebGL is missing (unit test)"
  - "graview check refuses a poster that is no image field (unit test)"
priority: "medium"
tags:
  - "guest"
  - "core"
  - "skills"
  - "hq:feature:f-frame-view-poster-for-pictures"
source: "Graview HQ feature:f-frame-view-poster-for-pictures, brief:b-framework-2026-12-18-frame-views-and-sites"
---

No frame runs headless: a frame's page runs in the browser that pictures the place. So its client watches its own canvases ask for WebGL and says once that none was given (not-drawn); its host draws the poster and says webgl-not-drawn, and the static check (frame-check.ts, asksForWebgl in headless/asks-in-page.ts) warns of a page that asks for WebGL and names no poster.
