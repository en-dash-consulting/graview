---
id: "5a1280d7-1142-42ae-9fb7-2cb29134b097"
type: "change"
title: "A view's video plays muted on its own where the browser allows, says when it ended, and plays a list in turn"
slug: "f-view-video-autoplay-playlist"
intent: "From HQ feature:f-view-video-autoplay-playlist (a Public request, NFL Revenue Playbook). A home banner should play one highlight clip and advance to the next when it ends, without a tap: muted autoplay where browser policy permits, an ended event for graview-video, sequential playlists (files and supported external providers), optional loop, accessible pause/play, reduced-motion support. External videos need a tap today and views have no documented ended event. NFL.com clips cannot be embedded inline; providers that refuse embedding stay links."
acceptanceCriteria:
  - "<graview-video autoplay muted> starts on its own where the browser allows and never under prefers-reduced-motion; it always shows a pause/play control reachable by keyboard"
  - "A view hears an ended event from graview-video"
  - "A graview-video with several sources plays them in turn, and loops when asked, for files and for each supported provider"
  - "The graview-view-drawing skill teaches autoplay, ended and playlists"
priority: "medium"
tags:
  - "guest"
  - "views"
  - "video"
  - "hq:feature:f-view-video-autoplay-playlist"
source: "Graview HQ feature:f-view-video-autoplay-playlist"
---
