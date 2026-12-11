---
id: "d3a08776-a5ea-4e23-9bdf-f03dc7429c69"
type: "change"
title: "A record's comments at the bottom scroll with the page, not in a box of their own"
slug: "f-record-thread-scrolls-with-the-page"
intent: "From HQ feature:f-record-thread-scrolls-with-the-page: the comments drawn at the foot of a page sat in a scroll box of their own (the record thread's log, capped at min(60dvh, 560px), overflow-y auto, overscroll contained) that showed no edge and caught the mouse wheel, so the page did not scroll in one piece. A thread drawn in a page's flow should grow with what is said, and a wheel over it should scroll the page. A log that fills a box of its own (a room's page, the Talk panel) keeps scrolling inside itself."
acceptanceCriteria:
  - "A thread drawn in a page's flow has no scroll box or height cap of its own (unit test)"
  - "A wheel over a long record thread scrolls the page, and nothing inside the thread scrolls (verify-rooms claim aRecordsThreadScrollsWithThePage)"
  - "A room's page still scrolls inside itself (unit test); the Talk panel, on the same fill path, is held by verify-rooms' existing Talk claims"
priority: "medium"
tags:
  - "pages"
  - "hq:feature:f-record-thread-scrolls-with-the-page"
source: "Graview HQ feature:f-record-thread-scrolls-with-the-page"
---
