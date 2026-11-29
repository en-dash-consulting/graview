---
id: "4c704714-a395-4bfc-8eeb-096e32db16d2"
type: "change"
title: "0.2.17: The one face is what Graview ships: a new project, a PagesApp and every embed draw Page, Nearby and Map over the same records, and an embed keeps it to its own box."
slug: "release-0-2-17"
intent: "What 0.2.17 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-one-face-by-default, feature:f-dev-home-look-behind-the-screen, feature:f-studio-and-seat-on-the-one-face, feature:f-kept-frame-told-off-page, feature:f-frame-guest-mark-after-move, feature:f-city-drawn-waits-its-cap: #724, #725, #726, #728, #729, #732; batch #727."
acceptanceCriteria:
  - "**The one face by default.** A `PagesApp` with `views`, a project made by `graview create` and an app mounted with `@graview/embed` all draw one face: Page, Nearby and Map over the same records, with no Scene/Pages switch. `sceneUnderPages: false` keeps the routed face as it was."
  - "**An embed keeps the one face in its box.** On somebody else's page the bar stands at the box's top, the page scrolls inside it, the level keys work only while the keyboard is in it, and nothing is drawn over the host's page. Under `routing: \"address\"` the face stands against the window, as on Graview Cloud."
  - "**A new project's one face offers the seat and the studio.** The agent's seat is in the bell's Activity and the studio in the person's menu, and `graview create` writes `src/ui/seat.tsx` for it."
  - "**A frame view kept for a return is told when it leaves the page**, so what it plays stops, and starts again when it comes back."
  - "**A frame that loads again is said drawn only once it has drawn**, and the city is said drawn as soon as it has, not after ten seconds, so screenshots and the opening screen wait less."
  - "**graview.dev looks behind the screen.** A new home: a drawn app with a window onto the map of records under it, every demo on the site is the one face, and the docs teach it."
shippedIn: "0.2.17"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.17"
---
