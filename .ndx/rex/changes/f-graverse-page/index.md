---
id: "f9d7fa36-d6f4-4b25-8e8e-47ad48ade2e2"
type: "change"
title: "The Graverse page: every app the hub reaches, read and navigated as one page"
slug: "f-graverse-page"
intent: "FR-245, PR 4 of the Graverse first pass. A new package, @graview/graverse, is the page the local hub serves at its own address: a plain page (index, find across apps streamed one app at a time, breadcrumb, starting points, detail) that works without WebGL and from the keyboard, and a lazy ./space drawing that alone imports three. Spaces are faint grounds; an app far away is one point of light as bright as it is recent; its records, asked live as the seat on approach (the cloud question), gather into its kinds where its city map puts them. The camera's arithmetic and the layout are pure modules held by vitest. Read and navigate only: opening an app or a record goes to its own page through the hub."
acceptanceCriteria:
  - "a 200 by 80 pixel drag moves the grabbed app 200 by 80 (test)"
  - "a zoom leaves the app under the pointer within 2 pixels (test)"
  - "a turn leaves the pressed app where it was (test)"
  - "at rest only one label per space shows (test and verify graverse)"
  - "while a search is on, every app with matches is labeled with its count at any distance (test and verify graverse)"
  - "escape clears the search once nothing is selected (verify graverse)"
  - "with WebGL off, the index, find and every panel work from the keyboard and three is never loaded (verify graverse)"
  - "with reduced motion, a click arrives without a glide (test and verify graverse)"
  - "entering an app opens its own page on the hub (verify graverse)"
  - "the keyboard alone opens an app and a record (verify graverse)"
  - "find across apps shows hits with their app (verify graverse)"
  - "a field the seat's sight keeps never reaches the page (verify graverse, and the hub's cloud test)"
  - "nothing the embed depends on imports @graview/graverse or three (test), and no page budget carries either"
priority: "high"
tags:
  - "graview"
  - "graverse"
  - "hq:feature:f-graverse-page"
source: "Graview HQ feature:f-graverse-page"
---

Design: the Graverse first pass, section 5 (the page) and section 6 (PR 4). The hub serves the page from the graview tool's dist/graverse/ at / and answers POST /universe/cloud with one app's records as the seat sees them (appCloud on @graview/hub/runtime). Harness: verify graverse, three apps in two spaces under a GRAVIEW_HOME of its own, desk and phone, in Chromium, WebKit and Firefox.
