---
id: "3a5be36d-ec53-42e6-95db-64e53574b04e"
type: "change"
title: "Typing @ in chat always shows who you can name: an app's members where it declares no people, a line where there is nobody, and an @ button"
slug: "f-at-offers-an-apps-members"
intent: "From HQ feature:f-at-offers-an-apps-members, asked by Nick: an @ typed in chat showed nothing in an app with members and no people kind. Code: packages/core/src/rooms/mentions.ts, subscriptions.ts and who.ts, packages/pages/src/mention-picker.tsx, chat.tsx, talk-panel.tsx and room-notices.ts, packages/ship/src/handler.ts."
acceptanceCriteria:
  - "Where no kind is marked people, @ offers the members the host hands in as people, and the one named finds it on their bell and through the subscription hook (unit tests; the rooms harness)"
  - "An @ with nobody to name says so in one line, and how to have somebody only to whoever may change the app; a query that matches nobody says nothing (unit tests; the rooms harness)"
  - "An @ button in a room's composer and in Talk opens the same list by mouse, touch and keyboard, with an accessible name, down to 320 pixels (unit tests; the rooms harness)"
  - "An app that declares its people offers and tells the same people as before (unit test; the rooms harness)"
priority: "high"
source: "Graview HQ feature:f-at-offers-an-apps-members"
tags:
  - "core"
  - "pages"
  - "ship"
  - "hq:feature:f-at-offers-an-apps-members"
---
