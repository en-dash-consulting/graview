---
id: "87a20439-ce8b-4136-925b-2ab93d3afb32"
type: "change"
title: "Register with local hub: an item in the app's own page, and serve --hub"
slug: "f-register-with-local-hub"
intent: "From HQ feature:f-register-with-local-hub (FR-242): registering is explicit. graview preview's page and a dev server with devHub() offer Register with local hub in the profile menu (Remove from local hub once registered); the page asks its own server's door, which asks the hub with this machine's key, so the page never holds it. With no hub running the item says how to start one. graview serve has no page, so it gets --hub (registers on start) and a printed line when a hub runs and the app is not registered; a running hub that lists the app is told where it answers."
acceptanceCriteria:
  - "Register with local hub adds the app, and with no hub running says how to start one (harness verify hub, and a unit test of the door)"
  - "the hub opens an app registered from its preview through that preview, the store's hold still the preview's"
priority: "high"
tags:
  - "graview"
  - "hub"
  - "graverse"
  - "hq:feature:f-register-with-local-hub"
source: "Graview HQ feature:f-register-with-local-hub; graview-cloud docs/design/graverse.md (Decided)"
---
