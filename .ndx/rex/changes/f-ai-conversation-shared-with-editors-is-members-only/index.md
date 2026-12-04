---
id: "dbe38e53-e3cc-418e-960a-ac9f69f90ab0"
type: "change"
title: "An AI conversation shared with the app's editors is read by its members who hold an editor role"
slug: "f-ai-conversation-shared-with-editors-is-members-only"
intent: "From HQ feature:f-ai-conversation-shared-with-editors-is-members-only. Security and reliability fixes: an AI conversation shared with the app's editors is read by the app's members who hold an editor role and by whoever asked it, as Talk holds a person on a link who is not a member to be a visitor whatever the link's role."
acceptanceCriteria:
  - "A conversation shared with the app's editors is served to a member holding an editor role and to whoever asked it, on the store (unit test)"
  - "It is not served to a person on a link who is not a member, or an agent acting for one, whatever the link's role, on the store, in Activity, the list of conversations and what is unread (unit test)"
  - "The same holds on a page handed the whole graph: the list of conversations, a record's threads and the counts on a record (unit test)"
  - "The same holds on a served store reached through the seat headers (unit test)"
  - "A conversation shared with everybody is read by a person on a link as before (unit test)"
priority: "high"
tags:
  - "core"
  - "ship"
  - "pages"
  - "talk"
  - "rooms"
  - "hq:feature:f-ai-conversation-shared-with-editors-is-members-only"
source: "Graview HQ feature:f-ai-conversation-shared-with-editors-is-members-only"
---
