---
id: "0ebf39c1-a10f-4e9c-a22f-074a3cb0cd15"
type: "change"
title: "0.2.35: Worker views grow up: one shared script per app, selects that start on the record's own value, videos that play a list, linked records read across apps, and frame views that present."
slug: "release-0-2-35"
intent: "What 0.2.35 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-views-share-derived-logic, feature:f-view-select-prefill, feature:f-view-video-autoplay-playlist, feature:f-linked-records-in-views, feature:f-act-would-change-nothing, feature:f-merge-keeps-target-links, feature:f-view-served-font-weights-and-frames, feature:f-frame-view-present: #833, #838, #835, #839, #843, #840, #844, #845; batch #846."
acceptanceCriteria:
  - "**One shared script per app**: an app's worker views can share `views/_shared.js`, run before each view's own script in the same worker, so helpers several views need are written once and every page reads the records the same way. A view is also handed the days a repeating date falls on (`graview.occurrences`)."
  - "**Selects from data**: an empty `<select data-prefill>` beside an act is filled by the host with the records a relation may link, or a choice field's choices, and starts on the record's own value. A number typed in a text field is sent as a number. `graview view check --kept` judges a revision of a kept view on the controls it changes, so a control that already failed no longer blocks an unrelated edit."
  - "**Video that plays on its own**: `<graview-video autoplay muted>` starts where the browser allows (never under reduced motion), always with a Pause the keyboard reaches; several sources play in turn, with `loop`, and a view hears `ended`."
  - "**Linked records in views**: a view reads a record linked in another app, and a computed value walks on from it inside that app, always as whoever is looking (`graview.linked`, `in(person, 'owner')`)."
  - "**Acts that would change nothing**: `mayRun` answers `unchanged` with a sentence when an act's values already hold, and each act says whether it loses nothing (`losesNothing`), so a host can offer one-tap acts without guessing."
  - "**Frame views present**: a frame view with `present: true` opens its place as a deck and steps its own `data-slide` elements."
  - "**Smaller fixes**: a merge keeps the kept record's own one-to-one links and says what it dropped; a brand face lent by family alone is fetched in the weights and italics it names, and `graview check` warns a frame view that it will not be lent one."
shippedIn: "0.2.35"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.35"
---
