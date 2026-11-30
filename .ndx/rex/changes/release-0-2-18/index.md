---
id: "bfd402fc-e847-43d6-af29-ef4608e36916"
type: "change"
title: "0.2.18: People talk inside an app, and every conversation is kept in its graph: rooms and threads with replies, @mentions, a Conversations place, a chat with the host's staff, and each conversation with the AI kept privately for whoever asked it."
slug: "release-0-2-18"
intent: "What 0.2.18 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-chat-rooms, feature:f-support-chat, feature:f-chat-threads-and-plain-words, feature:f-conversations-in-the-graph: #730, #735, #737, #738; batch #731 and #739."
acceptanceCriteria:
  - "**Rooms an app declares.** A declaration says its `rooms` beside its kinds: one room for the whole app, or `about: \"<kind>\"` for a thread on each record of that kind, with the roles that may read, post and moderate in each. `graview check` judges them and `graview describe` says them."
  - "**A message is a record.** Every app has the framework's `message` kind; an app with rooms gains `post-message`, `edit-message` and `remove-message`, and who may read it, history and undo hold of it as of any record. A sight gains `where`, `follows` and `mine`, so a thread is kept from whoever cannot see its record."
  - "**Replies fold under the message they answer**, by pointer or keyboard, at a desk or on a phone, as \"3 replies\" with what is new among them, and the words are plain: \"Write a comment…\", \"Message Household\", \"No comments yet.\""
  - "**Every conversation in one place.** \"Conversations\" in the person's menu opens `/~conversations`, newest first, what is new and what mentions the reader marked; a record something is said about has a count on its building at Nearby and on the Map. @Name tells that person (`when: { on: \"mentioned\" }`), and the bell counts what is unread by room and by thread."
  - "**Every conversation with the AI is kept in the graph, privately.** The inline AI, the seat and \"Better UI\" keep their turns as messages in the framework's rooms \"Questions to the AI\" and \"Design changes\", seen only by whoever asked until they share it; an agent reads its own with `list_conversations`."
  - "**A chat with the host's staff.** `PagesApp` and `mount` take `support: { title, transport }`; the person's menu says \"Chat with <title>\" and opens a panel whose thread the host carries, never the app's graph, with where the person was sent along."
  - "**An act knows who runs it and when.** `MutationContext` carries `by` and `now`; `@graview/core/rooms` carries what a host needs for rooms off the page, `withoutTalk` among it."
shippedIn: "0.2.18"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.18"
---
