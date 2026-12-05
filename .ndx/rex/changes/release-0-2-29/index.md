---
id: "308167f8-1bcb-4aa2-8efd-c7f879fda2dd"
type: "change"
title: "0.2.29: Talk sends where the person put it, an app can keep records from its owner, and a frame view can span the window; plus security and reliability fixes."
slug: "release-0-2-29"
intent: "What 0.2.29 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-talk-composer-way-stays, feature:f-talk-host-request-actions, feature:f-frame-view-bleed-and-own-heading, feature:f-sight-binds-the-owner: #800, #801, #802, #803; batch #804."
acceptanceCriteria:
  - "**Talk's composer keeps the chosen way**: typing never moves the pressed way; the app's or the host's guess only offers one quiet line (\"Sounds like a request. Send it to the owners instead?\") that one tap takes. Ways a seat can't use aren't listed."
  - "**A host-lent action on a request**: `requestActions` on the mount puts the host's own actions beside a request's status, for the owners and the host's seat only, and says what each answered."
  - "**A sight can bind the app's owner**: `owner: \"bound\"` keeps a kind's records from the owner too, and from an agent acting for them, wherever sight holds; `graview check` says for each sight whether the owner is bound."
  - "**Frame views like script views**: a frame view may bleed to the window, draw its own heading and leave off the add form (`create: false`, for script views too), and may be the home's body."
  - "**Security and reliability fixes** for what a seat is told of changes and records it may not see."
  - "**Steadier checks**: the `drawn` and `guest` harnesses hold again and run in Nightly; an error a worker view throws is the view's, not the page's."
shippedIn: "0.2.29"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.29"
---
