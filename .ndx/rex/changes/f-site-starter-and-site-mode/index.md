---
id: "81b66553-3d78-42d3-a219-48ff459215ca"
type: "change"
title: "A site: graview create --template site, a face for visitors without the app's chrome, and a path from an app in code to a hosted one"
slug: "f-site-starter-and-site-mode"
intent: "From HQ feature:f-site-starter-and-site-mode, two requests from a real-estate site built on 0.3.6. (1) `graview create --template site` (a starter beside packages/core/starters/software-factory): one store, the public design at /, the owner's desk at /desk. (2) A declared site face in @graview/pages that a host reads to draw visitors without the bar (or with a corner mark), find, undo, trail or the theme's stylesheet (`bare`), members keeping theirs. (3) `contentKind` (or editableBy a role): edit acts for page copy without an act written per kind. (4) A file marked as an asset, with a reason, which face-reads-content-beside-the-graph accepts. (5) `graview document <entry>` writes an app in code as a document and lists what a document cannot say; a bundler writes one face as a frame view with its manifest and its size against the cap, for graview view push (f-frame-view-delivered-whole first). The host's site serving, title and indexing are the host's half. Built: (1) to (4) and graview document; the face bundler is left for a change of its own, since the site starter's face is a worker view a host takes as it is."
acceptanceCriteria:
  - "graview create --template site writes a project that builds, serving the design at / and the desk at /desk over one store (smoke:create)"
  - "A visitor on a site face sees no bar, find, undo or trail and no theme stylesheet; a member sees theirs (unit test and harness)"
  - "A contentKind gets edit acts with no check warnings; an asset mark with a reason silences face-reads-content-beside-the-graph (unit test)"
  - "graview document <entry> writes a document graview check accepts and lists what it left out (unit test)"
priority: "medium"
tags:
  - "core"
  - "pages"
  - "cli"
  - "skills"
  - "hq:feature:f-site-starter-and-site-mode"
source: "Graview HQ feature:f-site-starter-and-site-mode, brief:b-framework-2026-12-18-frame-views-and-sites"
---
