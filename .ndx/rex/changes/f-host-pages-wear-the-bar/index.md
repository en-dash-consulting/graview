---
id: "77ab93aa-86cb-4d03-b324-1f74b2cce9cf"
type: "change"
title: "A host's pages outside an app wear the app's bar: the Graverse page's header as a host bar, and a host's notifications in the one menu"
slug: "f-host-pages-wear-the-bar"
intent: "From HQ feature:f-host-pages-wear-the-bar (brief:b-cloud-2026-12-18-host-pages-wear-the-bar). Every page outside an app should wear the bar an app wears. (1) An option on mountGraverse (and the hosted Graverse page) draws a host's bar in place of its own h1.gv-mark header: the host's mark, a place name, optional tabs, and the person's indicator opening the one menu, at an app bar's height, type and underline, in the page's dark theme. (2) A host hands OneMenu a Notifications row (href, unread count) and badges the person's indicator with that count on a page with no app and no store; inside an app the row is the app's own and never drawn twice. Built on the bar after the search box beside the indicator lands, since both change app-bar.tsx and one-menu.tsx."
acceptanceCriteria:
  - "The Graverse page given a host bar draws the mark, the place name, the tabs and the indicator opening the one menu, at an app bar's height, and no gv-mark header (harness)"
  - "The Graverse page given none draws the header it draws today (harness)"
  - "A host page with no store hands OneMenu a Notifications row and count: the row is drawn once, and the indicator carries the count in its name and its badge (unit test)"
  - "Inside an app, a host's Notifications row and the app's own are never both drawn (unit test)"
  - "The bar's controls keep a tool's size and cover nothing at 390 and 1280 (quiet, graverse)"
  - "Changeset with a Compatibility line for the host options"
priority: "high"
tags:
  - "graverse"
  - "primitives"
  - "hq:feature:f-host-pages-wear-the-bar"
source: "Graview HQ feature:f-host-pages-wear-the-bar"
---
