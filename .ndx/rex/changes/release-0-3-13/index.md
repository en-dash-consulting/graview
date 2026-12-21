---
id: "b82e9008-448d-4d77-8e19-13c59ab81d5f"
type: "change"
title: "0.3.13: Typing that waited on a page lands whole and in place even when the server's history was trimmed while it was away, and a link to a record the host keeps reads the same wherever that record falls."
slug: "release-0-3-13"
intent: "What 0.3.13 shipped, recorded after the release from its entry in apps/site/releases.json: #1035, #1036 and #1037; batch #1038. Tracked on Graview HQ as feature:f-credential-follow-ups, feature:f-typing-carried-over-a-compacted-log and feature:f-host-links-after-0-3-5."
acceptanceCriteria:
  - "**Typing that waited on a page lands whole and in place** when the server trimmed its history meanwhile."
  - "**Where it cannot be placed, a conflict keeps your text.**"
  - "**A link to a record the app's host keeps reads by name, or \"no access\"**, whether or not that record is among the first 500 a page was sent."
  - "**An agent on the server reads such links as the page does.**"
  - "**`graview check` warns when access held while a credential lives can never end.**"
shippedIn: "0.3.13"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.3.13"
---
