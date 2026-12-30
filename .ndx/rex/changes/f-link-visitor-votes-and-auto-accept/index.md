---
id: "acb19245-aa35-4c80-a577-16c9fcb76ce0"
type: "change"
title: "An app says whose votes make a suggestion"
slug: "f-link-visitor-votes-and-auto-accept"
intent: "A vote by someone who came only by the app's link does not count toward making a suggestion unless the owner says countVisitorVotes."
acceptanceCriteria:
  - "Votes cast by people on the link alone do not make a suggestion at autoAcceptAt; members' votes do (unit)"
  - "With tidying.countVisitorVotes the owner counts them, and only the owner may say it (unit)"
  - "The document schema, set-app-tidying and the checker carry countVisitorVotes (unit)"
priority: "high"
tags:
  - "core"
  - "tidying"
  - "permissions"
  - "hq:feature:f-link-visitor-votes-and-auto-accept"
source: "Graview HQ feature:f-link-visitor-votes-and-auto-accept"
---
