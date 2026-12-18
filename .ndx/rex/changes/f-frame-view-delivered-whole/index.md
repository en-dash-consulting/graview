---
id: "2e47d59e-5b84-4887-83de-a92c679ffd28"
type: "change"
title: "graview view push puts a finished frame view on an app, the home included, with its manifest, checked first"
slug: "f-frame-view-delivered-whole"
intent: "From HQ feature:f-frame-view-delivered-whole (brief:b-framework-2026-12-18-frame-views-and-sites carries the host's half). A finished full-page frame view of about 450 KB cannot reach a hosted app's home without a model typing its HTML. The dev kit's half: `graview view push <page.html> --app <address> --manifest <m.json>` beside `graview view check` in packages/guest/src/cli.ts, which runs the same check, then uploads the page and its manifest through the host's upload door and says the size against the host's cap and what the host answered; and one exported list of a frame manifest's options (attach home, bleed full, heading, flows, roles, pictures) in packages/guest/src/host/manifest.ts that checkFrameView and a host's settings form both read. The host's route is named by the host's answer to the brief; build against a local served host until it is."
acceptanceCriteria:
  - "graview view push refuses before uploading when graview view check would fail (unit test)"
  - "A 450 KB frame pushed with attach home and bleed full is drawn on a local served host's home, full bleed (smoke)"
  - "The frame manifest's options are one exported list the checker reads (unit test)"
  - "graview-worker-view and graview-host-page say the push; site docs rebuilt"
priority: "high"
tags:
  - "guest"
  - "cli"
  - "skills"
  - "hq:feature:f-frame-view-delivered-whole"
source: "Graview HQ feature:f-frame-view-delivered-whole, brief:b-framework-2026-12-18-frame-views-and-sites"
---
