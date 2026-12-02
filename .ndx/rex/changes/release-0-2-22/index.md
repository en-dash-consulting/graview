---
id: "3b9c3df4-4bf0-4c6f-b3bd-cdcd2314fdaf"
type: "change"
title: "0.2.22: A host can make room above the one face's bar, banners stand under it, and an app's first home leads with what its people do there instead of a row of zeros."
slug: "release-0-2-22"
intent: "What 0.2.22 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-host-top-inset, feature:f-banner-notices-under-bar, feature:f-first-home-leads-with-jobs-not-zeros, feature:f-hub-names-by-package-or-folder: #761, #762, #763; batch #764."
acceptanceCriteria:
  - "**Room above the bar.** A host that keeps a strip at the window's top, such as an announcement, says how tall it stands with `hostTop` on `mount`, `<Embed>` and `@graview/embed/pages`, or with `--graview-host-top`. The bar stands under the strip, and the page, its panel, the boards, the level control and the Map are laid out in the height left. `graview preview` takes `?graview-host-top=48` to try it."
  - "**Banners under the bar.** A banner notice on the one face now stands under its bar instead of over it."
  - "**A first home that leads with its jobs.** A composed home opens with the first thing its people come to do, never \"0 … and 0 …\". Its headline counts at most three kinds, and an app with nothing in it opens on what to add first."
  - "**The local hub names apps by their project.** An app that declares no address is named by its package, or by its project's folder rather than `app` or `src`. A switch on the Graverse page shows every app by its folder instead."
shippedIn: "0.2.22"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.22"
---
