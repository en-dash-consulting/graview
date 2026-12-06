---
id: "285bfa13-adcf-4b18-b658-7a39d38e6d93"
type: "change"
title: "0.2.31: A place and a view say which roles see them, a policy change names the views it breaks, and a deck presents full screen."
slug: "release-0-2-31"
intent: "What 0.2.31 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-places-and-views-by-role: #809; batch #811."
acceptanceCriteria:
  - "**Places and views by role**: a declared lens and a view's manifest take `roles`, `\"visitor\"` among them for somebody who never joined. A seat holding none of them is not drawn it, offered it in the bar, the gallery, Find or the home, or told of it, on the pages, an embed, the static pages, `describe_place` and the hub; `placesOf` lists for one seat when handed a `principal`. `graview check` refuses a role the app doesn't declare."
  - "**A policy change names the views it breaks**: edited with the host's views handed, a change to who may do and see what says in its preview each view that loses an act it calls or a kind it reads, and for which roles; `checkApp(app, { views })` says the same of the app as it stands."
  - "**Present mode**: a view whose manifest says `present: true` opens its place full screen, one `data-slide` at a time, stepped with the arrow, Page, Home and End keys; Escape leaves."
shippedIn: "0.2.31"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.31"
---
