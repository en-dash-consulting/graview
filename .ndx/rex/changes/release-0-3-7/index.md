---
id: "7fb29c79-88a8-4a46-a138-51c66cd0869b"
type: "change"
title: "0.3.7: A workflow can start when the host says a kind it keeps changed, and acts as the seat it declares, and a long board scrolls on a phone without a long task."
slug: "release-0-3-7"
intent: "What 0.3.7 carried, recorded after the release from its entry in apps/site/releases.json. Merged in batch #1004 and never published on its own: it shipped inside 0.3.8."
acceptanceCriteria:
  - "**A workflow can start when the host changes what it keeps.** A kind kept by the host, not the app, could not start a workflow: nothing here saw its records change. Now a workflow says `hostChanged` with the kind, and starts on the same change the host hands the page. It reads the records the host named and asks the host's own acts over them."
  - "**A workflow acts as the seat it declares.** A workflow that says `runsAs` with a role runs as an agent holding that role alone, judged by its sight and grants like any seat, never as the app's own actor. A run that only says what it would do asks the host nothing, and a change the run's own act made never starts it again. `graview check` says where a workflow reaching a kind the host keeps names no seat, names a seat that cannot see the kind, or uses a trigger that kind cannot fire, each with the edit that fixes it."
  - "**A long board scrolls on a phone without a long task.** On a phone slowed four times, a board of two thousand cards took about 50 ms for each step of the scroll. Now a step measures only the cards near the screen and draws the next ones just after the frame rather than in it, and each panel watches its own size with one observer for good."
  - "The person's indicator at the top right is the tile alone, without the dot under it, and bigger: 26px tall, holding your picture or initials."
  - "The embed's faces carry about 6.6 KB more, and Cloud's worker about 7.1 KB more."
shippedIn: "0.3.8"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.3.7"
---
