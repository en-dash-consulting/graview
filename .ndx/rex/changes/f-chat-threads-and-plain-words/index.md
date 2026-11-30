---
id: "4f2a9c1e-7b3d-4e8a-9c55-2d1f0b6e8a31"
type: "change"
title: "Replies fold under the message they answer, the chat's words are plain, and every conversation is found: in one list, and on its record in the city"
slug: "f-chat-threads-and-plain-words"
intent: "From HQ feature:f-chat-threads-and-plain-words and the visibility half of feature:f-conversations-in-the-graph (Nick, 2026-11-29): Reply on every message, replies folded under their message with a count, one level deep, unread and mentions per thread with the bell still counting; plain words in the composer and empty states (no \"Write about …\", no \"Talk about it\"); and talk seen in the graph without taking a place in it: a record's count on its building at Nearby and on the Map that opens its thread, a Conversations place listing every thread the viewer may see, generic over every room including the framework's own, and the data export carrying messages. Messages still take no district, list or count of their own."
acceptanceCriteria:
  - "A reply is filed under the message its thread began with, a reply to a reply under the same message, and a reply whose message is not served stands on its own (unit test, harness repliesFoldUnderTheirMessage)"
  - "What is unread is counted by thread as well as by room, and a thread's replies are read once it is opened or the room is read past them (unit test)"
  - "Reply works by pointer and keyboard, at a desk and on a phone; Escape folds the thread and the keyboard goes back to it (unit test, harness keyboardOnly, aPhone)"
  - "An agent's seat is given post-message with replyTo, and graview describe says how to reply (unit tests)"
  - "A record's composer says \"Write a comment…\" with no visible label and an accessible one; a room's says \"Message <room>\"; the hint is \"Enter to send · @ to mention\"; the empty states are \"No comments yet.\" and \"No messages yet.\"; the example's task thread is titled Comments (unit test, harness aThreadOnARecord)"
  - "Conversations, from the person's menu, lists every room and record thread the viewer may see, newest first, unread marked, including a room the app does not declare (unit tests, harness conversationsFromThePersonsMenu)"
  - "A record something is said about has a count on its building at Nearby and on the Map that opens its thread, and messages take no district (harness aRecordsTalkOnItsBuilding)"
  - "An export carries messages and withoutTalk strips them (unit test)"
priority: "high"
tags:
  - "rooms"
  - "hq:feature:f-chat-threads-and-plain-words"
  - "hq:feature:f-conversations-in-the-graph"
source: "Graview HQ feature:f-chat-threads-and-plain-words"
---
