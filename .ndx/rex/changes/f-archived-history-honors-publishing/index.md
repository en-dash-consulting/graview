---
id: "c371a257-c843-4b65-81b5-4830482df588"
type: "change"
title: "Security and reliability fixes for archived history"
slug: "f-archived-history-honors-publishing"
intent: "Security and reliability fixes: archived history is served as each seat may see it, in an app that publishes too."
acceptanceCriteria:
  - "A reader of an app that publishes is served the archive as the last publish reaches it, and a collaborator all of it (unit)"
  - "A reader of an app that never published is served none of its changes from the archive (unit)"
  - "An archive that begins at an epoch serves a reader no epoch behind it that the last publish does not reach (unit)"
  - "The random compacted worlds hold it for apps that publish (unit)"
priority: "high"
tags:
  - "core"
  - "history"
  - "hq:feature:f-archived-history-honors-publishing"
source: "Graview HQ feature:f-archived-history-honors-publishing"
---
