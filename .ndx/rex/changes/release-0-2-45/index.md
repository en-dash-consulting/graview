---
id: "73f94ca9-6fca-4e75-a901-1f14c841f706"
type: "change"
title: "0.2.45: A long list or status board draws only what is near the screen, a field can reference any record in any app, an owner can view the app as a member, and an n8n node reaches Graview Cloud or a host you run."
slug: "release-0-2-45"
intent: "What 0.2.45 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-long-list-draws-near-the-screen, feature:f-status-board-quick-on-a-phone, feature:f-any-record-reference, feature:f-universe-host-carries-cross-app, feature:f-graverse-app-and-plans, feature:f-seat-bounded-by-another-seat, feature:f-views-know-who-made-a-record, feature:f-kind-list-roles-last-doors, feature:f-room-acts-agree-everywhere, feature:f-n8n-node: #933, #934, #936, #937, #938, #940, #941, #942, #943, #944; batch #946."
acceptanceCriteria:
  - "**Long lists stay quick**: a kind's list, a worker view's long list and a status board of more than 150 records draw only the rows and cards near the screen, and keep the rest as empty places that fill as you scroll, so a long board shows and scrolls quickly on a phone."
  - "**A field can reference any record in any app**: a relation may point at a record of any app a person reaches, each read as the person looking, and a shared app is kept from pointing at a personal one."
  - "**Work across apps**: the universe's host carries links, far changes and workflows that reach another app, and what a person keeps across apps is an app of its own, the Graverse app, where a change to several apps is a plan applied app by app."
  - "**View the app as a member**: a host can serve an owner bounded by a member's sight, so the owner sees what the member sees and nothing the owner alone is shown, and is told only whether anything was left out."
  - "**Views know who made a record**: a view is told which records the viewer made, and who made each where the seat may be told."
  - "**An n8n node**: `n8n-nodes-graview` is a trigger on new messages and record changes and actions that find records, run an app's acts and post messages, against Graview Cloud or `graview serve`, which now answers the same host API."
  - "Security and reliability fixes."
shippedIn: "0.2.45"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.45"
---
