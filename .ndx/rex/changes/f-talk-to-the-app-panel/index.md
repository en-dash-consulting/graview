---
id: "c8173a58-e916-47cd-8c64-ff1f170aa923"
type: "change"
title: "Talk docked beside every face, and a thread's records lit on the Map"
slug: "f-talk-to-the-app-panel"
intent: "The page half of Talk to the app (asks 3 and 4 of brief b-cloud-2026-12-01-talk-to-the-app). A Talk button on the bar opens one conversations panel docked beside whichever face is drawn — Page, Nearby or the Map — at the right on a desk, the face laid out in what is left, and a sheet from the foot on a phone. It lists every conversation the seat may read, newest first and what is new marked, narrowed to Mine, the AI's, people's or requests and by the record it is about. One composer at its foot guesses where the words go — the AI, the owners, or people — from the data build's intent guess, and offers the other ways in one tap, a way the seat cannot use greyed with why. Choosing a conversation lights the records it touched (threadTouchpoints) on the Map and marks them on the Page, the rest of the city quiet, the same buildings fading both ways; a record's page lists the threads elsewhere that named it (threadsTouching); a list's rows carry a talk count. Offered where chat is on and the app has a room, its own or its host's; never with chat off. Fetched when first opened."
acceptanceCriteria:
  - "Talk docks beside the Page, Nearby and the Map on a desk and is a sheet on a phone, the page and the level control never under it (verify rooms: talkDocksBesideEveryFace)"
  - "the panel is a complementary landmark named Talk; the keyboard moves in when it opens, reaches every filter and the composer, and Escape closes it back to Talk on the bar (verify rooms: talkDocksBesideEveryFace; test)"
  - "a chosen thread lights the records it touched on the Map and quiets the rest, the same building elements fading both ways (verify rooms: aThreadLightsWhatItTouchedOnTheMap; test)"
  - "the composer guesses a question, a report and talk, offers the other ways in one tap, and greys a way the seat cannot use with why (verify rooms: theComposerGuessesAndOffersTheOtherIntents; test)"
  - "a record's page lists the threads elsewhere that named it, as the seat may read them (verify rooms: aRecordListsTheThreadsThatTouchedIt; test)"
  - "with chat off there is no Talk, no badge and no light (verify rooms: withTalkOffNoTalkIsOffered; test)"
  - "the panel is in a chunk of its own, on no page's first load"
priority: "high"
tags:
  - "graview"
  - "rooms"
  - "hq:feature:f-talk-to-the-app"
source: "Graview HQ feature:f-talk-to-the-app, brief:b-cloud-2026-12-01-talk-to-the-app"
---

Design: graview-cloud docs/design/conversations.md (agreed with Nick 2026-12-01), "One panel beside any view" and "Touchpoints". Stacked on build/talk-to-the-app-data (asks 1, 2 and 5: host-supplied rooms, message intent and touchpoints, agents posting). Ships in 0.2.21, after 0.2.20 publishes.
