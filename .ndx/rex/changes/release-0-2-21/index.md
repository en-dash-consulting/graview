---
id: "b942d577-51a2-4432-ad46-f5db0e84100b"
type: "change"
title: "0.2.21: Talk to the app: a message says what it is and names the records it touches, which light up on the Map; and a long list opens at once and lets a person pick records without waiting."
slug: "release-0-2-21"
intent: "What 0.2.21 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-talk-to-the-app: #753, #754, #756, #757; batch #758."
acceptanceCriteria:
  - "**Talk is on the bar.** Wherever chat is on and an app has a room, Talk opens a panel docked beside every face. A conversation chosen there lights the records it touched on the Map and recedes the rest, as far as the kit's emphasis dims what is not lit."
  - "**A message says what it is.** Each message carries an intent (a request, a report, a change asked for, a discussion and the like), guessed as it is posted and changeable after, and the records it names with an @mention or a link. A record's row shows how much is said about it."
  - "**A host supplies talk with one switch.** `talk: true`, or `{ rooms, visitors }`, where the store is opened folds the standard rooms into the app, so no app declares `rooms` by hand. A room may be about every record (`about: \"*\"`) or speak only to the app's owners (`to: \"owners\"`)."
  - "**Talk loads when it opens.** The panel and its light on the Map arrive with the first press of Talk, not with the page."
  - "**A long list opens at once.** A list of thousands draws its first screen with its heading, and the rest within a few seconds, busy (`aria-busy`) until every row is in. End, Shift ranges and Select all work before the last rows arrive."
  - "**Picking records on a long list is fast.** The list is arranged once per change, and choosing a record, or an act on a few, redraws only the rows it changed."
shippedIn: "0.2.21"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.21"
---
