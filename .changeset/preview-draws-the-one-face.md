---
"graview": patch
"@graview/ship": patch
"@graview/pages": patch
"@graview/core": patch
"@graview/skills": patch
---

`graview preview` draws the one face, as every embed has since 0.2.17: each place's page over the app's city, with Page, Nearby and Map. Its page drew the routed face, with the old Scene and Pages in the menu, unless its address said `?graview-one-face=1`, so the first app a stranger met through graview.dev's start prompt (`npx graview preview app.json --seed seed.json`) was the face an embed no longer draws. Now the page asks for the one face unless its address says `?graview-one-face=0`, as a host says `sceneUnderPages: false`; `?graview-one-face-panel` and `?graview-host-top` are read without `=1`. The hub's page for an app nobody else holds is the same page, and draws the same face. `graview shots` photographs the one face: a full-page picture of a place the window scrolls, as the one face's page is, now grows the window to the whole place rather than stitching it, so the level control stands at the picture's foot and not partway down the place. `graview shots --faces scene` pictures each place's stop on the routed face's Scene (`?graview-one-face=0`), since the one face takes the overview's address to its Map and keeps no stop. The home's "Original" link is a target 24 pixels tall, as it can stand by the level control at the window's foot.

Compatibility: the pages `graview preview`, `graview shots` and the hub serve draw the one face where they drew the routed face; `?graview-one-face=0` on the address draws the routed face as before, and `?graview-one-face=1` still draws the one face. A harness or script that opened the preview for the routed face's Scene and Pages in the menu passes `?graview-one-face=0`. Shots of a place taller than the window are taken with the window grown to it. The word is taken off the address once read, so a reload of a page opened with `=0` draws the one face. A new project's AGENTS.md and `graview preview --help` say the one face.
