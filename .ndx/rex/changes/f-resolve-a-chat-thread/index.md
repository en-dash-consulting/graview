---
id: "a784a92b-f8d4-4435-b65e-15b8340aacb0"
type: "change"
title: "A person resolves a chat thread, and it folds into one line at the foot of its room"
slug: "f-resolve-a-chat-thread"
intent: "From HQ feature:f-resolve-a-chat-thread: chat threads pile up. A thread (an opening message and its replies) in one of the app's rooms or a record's thread can be resolved and reopened by two framework acts, graview:resolve-thread and graview:reopen-thread, run by the opener's author or a role the room lets moderate. The opener keeps resolvedAt and resolvedBy (optional fields). A resolved thread folds into 'N resolved' at the foot of its room, opened in place, and leaves the unread count and the bell; nothing is deleted, undo takes a resolve back, and a new reply reopens it in the same change. A request or report to the owners keeps its own status and is not resolved."
acceptanceCriteria:
  - "The opener's author and a role the room lets moderate resolve and reopen a thread; another member is refused (unit test)"
  - "A new reply to a resolved thread reopens it in the same change (unit test)"
  - "A resolved thread leaves the unread count and the bell, and its messages are still read and found (unit test)"
  - "Undo takes a resolve back (unit test)"
  - "An app's own act named resolve-thread or reopen-thread still compiles and runs as the app's (unit test)"
  - "An agent is offered Resolve only where its seat may use a room a thread is resolved in (unit test)"
  - "planMigration keeps a resolved thread's fields (unit test)"
  - "A resolved thread folds into 'N resolved' at the foot of its room, opened in place from the keyboard, and Reopen brings it back (rooms harness, aResolvedThreadFoldsAtTheFoot)"
priority: "medium"
tags:
  - "core"
  - "pages"
  - "hq:feature:f-resolve-a-chat-thread"
source: "Graview HQ feature:f-resolve-a-chat-thread"
---
