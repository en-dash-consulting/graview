---
id: "69d83c3e-c364-4383-b4bd-dd95300043b2"
type: "change"
title: "0.2.42: Every way to a kind's list now keeps to the roles the list is for, a large app exports in a fraction of the time, and an app that gains a room of its own keeps what was said in its host's."
slug: "release-0-2-42"
intent: "What 0.2.42 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-kind-list-roles-every-door, feature:f-acts-listed-only-where-a-seat-may-run-them, feature:f-host-room-messages-fit-after-change, feature:f-static-pages-judge-rules-once and the presenting-together fixes: #902, #904, #905, #910, #911; batch #913."
acceptanceCriteria:
  - "**A kind's list stays with the roles it is for**: where an app keeps a kind's list to some roles, every other way there keeps to them too. Asking the app to go to the list, a menu's Open, the map's district, a list page's \"Related:\", a view's link and the hub's answer no longer send somebody outside those roles to a list they are not offered; a record of that kind still opens on its own page wherever they may see it."
  - "**Room acts only where a room admits the seat**: a role's kept shape and the acts a view is handed no longer offer posting, editing or removing a message to somebody no room is open to."
  - "**A new room for the whole app keeps the conversation**: a change that adds an app's own room for everybody now moves what was said in its host's room for everybody into it, and says so in the plan. Where no room of the app's stands in for a host room, the plan says its messages are taken out and asks before it applies."
  - "**A large app exports quickly**: a static render judges the app's rules once for all its pages rather than once for each record's page, so a whole app of two thousand records renders in a third of a second instead of half a minute."
  - "Security and reliability fixes for presenting together."
shippedIn: "0.2.42"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.42"
---
