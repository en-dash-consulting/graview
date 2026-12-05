---
id: "226b09cd-0f41-4d3f-a8ce-31ee131eca46"
type: "change"
title: "A frame view spans the window, says its own heading and leaves off the add form"
slug: "f-frame-view-bleed-and-own-heading"
intent: "From HQ feature:f-frame-view-bleed-and-own-heading. A sandboxed frame view (a view in an iframe; Cloud makes these with propose_frame_view) cannot span the window or leave off the place's heading, though a script/worker view can, with \"bleed\": \"full\" and \"heading\": \"own\" in its manifest. A product owner's draggable 3D canvas map, kept as a frame view, could only draw inside the page column, under the host's heading (the place's title, its count and its list link) and above the kind's add form. Asked: (1) a bleed option on a frame view, \"full\" for the whole window at every width, with the same meaning as the worker manifest's; (2) a heading option, \"own\", so the host does not draw the place's title, count and list link above the frame; (3) a way to leave off the kind's add form under a view of many at its own place, for script views too, since the form still draws below a full-bleed view, named to fit the manifest's existing vocabulary; (4) optionally, a frame view attached to the home, as script views can be, if it is a small step. Honor them through the path the worker manifest's bleed and heading already take, not a parallel one, and have the checker validate the new fields as it does the worker's."
acceptanceCriteria:
  - "A frame view's manifest is judged by the same sentences as a script view's: bleed true or \"full\", heading \"own\" and create false only on a view that is a place, a kind it attaches to and kinds and edges it reads that the app declares (unit test: a frame view's manifest is judged by the same sentences as a script view's)"
  - "registerFrameView and guestView set the same marks a script view's manifest sets, bleedsFull, ownHeading and creates (unit test: marks the frame view it registers as a script view's manifest does)"
  - "A frame view's place that says bleed \"full\", heading \"own\" and create false spans the page from under the bar, says its title to a screen reader only, and draws no count, list link or add form; one that says none of it keeps all of them (unit tests, and address aFrameViewThatBleedsFullSpansTheWindowAtEveryWidthFlushUnderTheBar, aFrameViewThatDrawsItsOwnHeadingHasNoHostHeadingOverIt, aPlaceWhoseViewLeavesOffTheAddFormDrawsNone at 390, 1024 and 1440)"
  - "A frame view whose manifest attaches it to the home is the home's body and spans the page where it says bleed \"full\" (unit test, and address aFrameViewThatBleedsFullSpansTheWindowAtEveryWidthFlushUnderTheBar)"
  - "A script view's manifest takes create false on a place, refuses it elsewhere, and its place then draws no add form (unit test: a script view's create)"
  - "A template's frameViews take bleed, heading, create and flows, and graview check on a template refuses heading, create or flows false on a frame view that is no place (unit test: reads a frame view's bleed, heading and create)"
priority: "high"
tags:
  - "guest"
  - "pages"
  - "skills"
  - "cloud"
  - "hq:feature:f-frame-view-bleed-and-own-heading"
source: "Graview HQ feature:f-frame-view-bleed-and-own-heading"
---
