---
id: "b9d30cde-aaa0-4242-947a-ff8fec5ca2cf"
type: "change"
title: "0.2.38: Pictures in comments and chat, a deck people present together, and a change to an app that keeps what its people said."
slug: "release-0-2-38"
intent: "What 0.2.38 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-app-change-keeps-messages, feature:f-chat-pictures, feature:f-present-mode-view-control, feature:f-present-lead-and-follow, feature:f-view-pictures-under-budget, feature:f-view-pictures-lazy, feature:f-summary-figure-links-its-records: #863, #870, #868, #872, #867, #871, #866; batch #873."
acceptanceCriteria:
  - "**Pictures in comments and chat**: paste a screenshot, drop a photo or pick one into any comment, room message or request to the owners, and the thread shows it small and opens it full size. A picture is seen only by whoever may read its message. A host decides which stored pictures a seat may attach with `mayAttach`, and a visitor attaches one only where the owner allowed it."
  - "**A change to an app keeps what its people said**: comments, room messages and conversations with the AI now survive every change to the app, along with the pictures they carry, where a change used to preview as breaking and delete them. A message about a record the change removes is kept, and the change says so."
  - "**Presenting together**: a presented view knows which slide it is on and can set it, with a control that stays out of the way, full screen and better scrolling for tall slides. One person can lead and everyone else presenting follows their slide and build steps, and a Presenter view in a second window shows the next slide, the notes, a shared timer and the pace against the planned minutes."
  - "**A view's pictures load as they come into sight**: a worker view's long roster now draws every picture, and the pictures budget counts only what is on screen. A view over that budget says which pictures it left out, in `graview view check` and to a frame view's host."
  - "**History can be switched off**: `pages: { history: false }` offers History nowhere, for an app whose graph is only its seed."
  - "**Smaller things**: the view check flags a count of records (\"15 slides\") that leads nowhere and gives the link that fixes it, and the skills reader names a skill directory that has no `SKILL.md` yet."
shippedIn: "0.2.38"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.38"
---
