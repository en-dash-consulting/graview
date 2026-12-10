---
id: "38892f20-d67f-4e3c-a818-18642fa37389"
type: "change"
title: "A comment or a chat message carries pictures, seen by whoever may read the message and gone with it"
slug: "f-chat-pictures"
intent: "From HQ feature:f-chat-pictures (Nick, Dec 10, 2026, in HQ's Everyone room: can the chat take pictures, a screenshot at least). Today a message holds text only. Paste, drop or pick a picture in any composer; it shows small in the thread and opens full size; an agent reading the thread can open it; it is seen only by whoever may read its message and goes when the message is removed; a visitor attaches one only where the owner allowed it. The host stores the bytes through the same upload a record's picture field uses (HostFiles). Cloud's half (upload, storage, limits, serving) is feature:f-chat-pictures-cloud."
acceptanceCriteria:
  - "The framework's message kind holds optional pictures (FileValues the host's upload answered, at most MOST_PICTURES); post-message takes them, with or without words; a file that is no picture or not a path on the host is refused (unit test)"
  - "A picture is in what a seat is served only where the seat may read its message: a request to the owners and a conversation with the AI hold their pictures from everybody else (unit test)"
  - "remove-message takes the pictures off the message and undo puts them back; edit-message takes pictures off and adds none (unit test)"
  - "A visitor's picture is refused unless the host says the owner allowed it (talk.visitorPictures), and the composer offers no picture button where it is refused or where the host takes no pictures (unit tests)"
  - "A picture pasted into a composer is sent to the host's upload, waits above the field, is posted and shows small in the thread, opening full size (pages unit test)"
  - "An agent reads a message's pictures with get_node and list_conversations, as whoever it acts for may see them, and attaches one with post-message (tools unit test)"
  - "planMigration says a message's picture is let go exactly when it removes the message, so a change that keeps comments (feature:f-app-change-keeps-messages) keeps their pictures held (document test)"
  - "The graview-chat skill teaches pictures (examples/pictures.md) and says what a host provides"
priority: "medium"
tags:
  - "core"
  - "pages"
  - "tools"
  - "skills"
  - "hq:feature:f-chat-pictures"
source: "Graview HQ feature:f-chat-pictures"
---
