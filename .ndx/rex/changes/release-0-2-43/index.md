---
id: "f5af08d7-9ae2-4452-b83b-1fc8911a3d14"
type: "change"
title: "0.2.43: A frame view reads records from other apps as its seat does, views draw a host's smaller copies of its pictures, and the hub's search is safer and keeps to its budget."
slug: "release-0-2-43"
intent: "What 0.2.43 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-find-everywhere-in-app-sound, feature:f-frame-views-get-linked-reader, feature:f-view-pictures-budget-counts-served-copy: #916, #920, #921, #922; batch #923."
acceptanceCriteria:
  - "**Frame views read linked records**: a frame view reads a record in another app the way that app shows it to the person looking, says so where they may not open that app, and shows it once it has been read; its records carry their computed values beside their fields."
  - "**Views draw smaller copies of pictures**: a host that keeps smaller copies of its pictures hands them to the views that draw them, and a view counts the copy's size against its limit; the full-screen viewer, a file link and a download still open the original."
  - "**A search across apps keeps to its budget**: a find everywhere stops where its time or records run out inside a kind of any size, and says which kinds it did not reach and which it read only in part; `kind:vendor` alone finds every vendor."
  - "**Leases keep a heartbeat**: the Software Factory's lease acts record when a holder was last heard from, where it runs and what it is doing."
  - "Security and reliability fixes for the hub's search."
shippedIn: "0.2.43"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.43"
---
