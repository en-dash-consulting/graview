---
id: "0ff8a56f-4781-413b-b21c-55cdb5da655d"
type: "change"
title: "A long status board shows and scrolls quickly on a phone"
slug: "f-status-board-quick-on-a-phone"
intent: "From HQ feature:f-status-board-quick-on-a-phone, left from #906 (HQ felt laggy). On a 2,119-record copy of HQ, a phone (CPU ×4) took about 1.1 s to show the stage board, and scrolling it had long frames (204 ms). Draw only the board's cards near the screen with the rows near the screen a long list uses (NearRows, moved to @graview/primitives), ask each card's moves once while the graph stands, read only the page's last screen for the room at its foot, and place the floating bars once a frame as the page scrolls."
acceptanceCriteria:
  - "On the phone profile (390×844, CPU ×4, React's production build) a 2,000-card board shows in under 500 ms from the press on its link (verify-long-text aLongBoardShowsUnderHalfASecondOnAPhone)"
  - "Scrolling the board from top to foot takes no long task over 50 ms on the phone and at a desk (scrollingALongBoardTakesNoLongTaskOver50ms)"
  - "Only the cards near the screen are drawn, each says its place in its whole column, and the keyboard, Find and printing reach every card (harness claims, and unit tests in @graview/primitives)"
  - "A card's moves are asked once while the graph stands, only for the cards drawn (unit test)"
  - "The room at the page's foot reads only what ends in the scroll's last screen (unit test in @graview/pages)"
priority: "high"
tags:
  - "primitives"
  - "pages"
  - "performance"
  - "hq:feature:f-status-board-quick-on-a-phone"
source: "Graview HQ feature:f-status-board-quick-on-a-phone"
---
