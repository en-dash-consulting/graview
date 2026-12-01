---
id: "276db179-2d77-45f0-a348-86cf9292153b"
type: "change"
title: "A room's default page looks and works like a chat, not a form"
slug: "f-room-page-looks-like-chat"
intent: "From HQ feature:f-room-page-looks-like-chat (Nick, 2026-11-30, on 0.2.18's Talk room in a dark app: it looked like a form). The default for every app: a conversation column that fills the height with the newest at the bottom and the composer pinned to the bottom edge, one line that grows; messages grouped by person and time with pictures or initials, the reader's own distinguishable, day separators; a quiet hover, focus or long-press menu for Reply, Edit and Remove; compact threads; mentions of the reader marked; an inviting empty state; the app's brand tokens, light and dark, phone first. Whether rooms are offered or routed is another change's (build/a-host-turns-chat-off); this one draws them."
acceptanceCriteria:
  - "A room's page fills the screen under the bar, newest at the bottom and kept in sight, with 'N new messages' when the reader scrolled back (harness newestAtTheBottomAndPinned)"
  - "The composer stands on the bottom edge, one line that grows to a cap, Send an icon inside its box (harness theComposerStaysAtTheBottomAndGrows, unit test)"
  - "A run from one person within five minutes stands under one picture and name, a person's record picture or their initials, and a day is said once where it changes (harness messagesGroupByPerson, unit test)"
  - "Reply, Edit and Remove are out of sight until a message is pointed at, reached or held; '⋯' opens a menu the keyboard moves in and Escape closes (harness theMessageMenuIsQuietUntilAsked, keyboardOnly, unit test)"
  - "A mention of the reader is marked stronger than a mention of somebody else (harness aMentionOfMeStandsOut, unit test)"
  - "On a phone the composer sits above the level control and the keyboard, and a thread opens in a sheet (harness onAPhoneTheComposerSitsAboveTheKeyboard, aPhone)"
  - "The rooms harness's earlier claims still hold, and the watch finds nothing new (harness rooms)"
priority: "high"
tags:
  - "rooms"
  - "pages"
  - "hq:feature:f-room-page-looks-like-chat"
source: "Graview HQ feature:f-room-page-looks-like-chat, brief:b-cloud-2026-11-30-room-page"
---
