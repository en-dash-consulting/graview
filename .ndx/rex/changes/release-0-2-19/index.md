---
id: "72fde0ec-d34a-428c-8b55-c71be0e3844b"
type: "change"
title: "0.2.19: An app can say where it lives, and a local hub keeps every app on your machine in one place: open any of them at its address, see them all in one space on the Graverse page, let an agent use each one's own tools, and find or route across all of them at once."
slug: "release-0-2-19"
intent: "What 0.2.19 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-app-declares-its-address, feature:f-graverse-local-hub, feature:f-register-with-local-hub, feature:f-universe-catalog-and-find, feature:f-graverse-page: #740, #741, #742, #744; batch #743."
acceptanceCriteria:
  - "**An app declares its address.** A declaration may say `address: \"@<space>/<app>\"` beside its name, in code or in a document. `graview check` refuses one that is not an address and says the one it should be, and warns of a relation that names the app's own address. `graview create` writes one, and `graview describe` leads with it. An app that declares none is unchanged."
  - "**The local hub (experimental).** A new package, `@graview/hub`, and `graview hub start`, `stop`, `status`, `add`, `remove`, `use`, `list` and `open`. The hub runs on 127.0.0.1 and answers only this machine's user. It keeps the apps a person registered by their address, two checkouts of one app under one address, and opens each at `/@<space>/<app>/`: through the `serve` or `preview` that holds its store, or by serving it itself when nobody does. It never opens a store another process holds."
  - "**Register with local hub.** A new item in the person's menu of `graview preview`'s page and of a dev server with `devHub()`. `graview serve --hub` registers as it starts, and a running hub that lists an app is told where its serve answers."
  - "**An agent gets each app's own tools at `/@<space>/<app>/mcp`**, the same tools `graview mcp` gives, acting under that app's rules and what its seat may see."
  - "**Find and route across every app (experimental).** The hub's `/mcp` answers `describe_universe`, `find_everywhere` and `route`, and `/universe/*` answers the same for a page. Each app is asked as the seat the person holds there, so nothing a sight keeps from them reaches an answer. A slow or refused app is named, never dropped. `@graview/hub/runtime` is the same universe for any host, Graview Cloud among them, and `graview serve` and `graview preview` answer its questions at `POST /graview/universe`."
  - "**The Graverse page (experimental).** `graview hub start` now serves a page at the hub's own address that shows every app on the machine in one space. Search finds across every app at once, its matches arriving one app at a time under the app they came from, and any app or record opens from there through the hub. It works without WebGL and from the keyboard: Tab to an app, Enter to choose it, `/` to find, Escape to step back. Where WebGL is there, apps are points of light that open into their records as you come near. A new package, `@graview/graverse`, is that page, alongside `@graview/hub`."
  - "**Every Find box takes comparisons**: `price>500`, `price<=500`, `due<2026-12-01` and `status=open`."
shippedIn: "0.2.19"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.19"
---
