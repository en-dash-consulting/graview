---
id: "5a209152-c271-4cf2-a099-ee18130c30ee"
type: "change"
title: "An app says how its nav is drawn: a full bar, a pill, or a side nav, and what it leaves out, checked by graview check"
slug: "f-nav-styles-declared"
intent: "From HQ feature:f-nav-styles-declared (Nick's nav sketch, 2026-12-14), for 0.3.0. An app declares its nav once, pages.nav: { style, omit }: the full-width bar (today), a pill that ends before the one menu's control, or a side nav listing the app's views in appViews order. On a phone every style draws as the pill, and a side nav's views open as a sheet from it. omit leaves out the places, the people, the inbox or Talk. graview check refuses a style or a part the nav does not draw, and the set-nav edit switches it in place."
acceptanceCriteria:
  - "Each style draws as itself on a desk: the full-width bar, a pill ending before the one menu's control, a side nav listing Home and the app's views in appViews order with the current one marked (verify nav-styles)"
  - "Every style draws as the pill on a phone, and a side nav's views open as a sheet from it in the same order (verify nav-styles)"
  - "What pages.nav.omit names is not drawn: the places, the people, the inbox, Talk (test, verify nav-styles)"
  - "graview check refuses a style or an omitted part the nav does not draw (nav-style-unknown, nav-omit-unknown, nav-side-omits-places) (test, verify nav-styles)"
  - "The set-nav edit switches the nav in place and says what it did; a diff says the same (test, verify nav-styles)"
  - "Landmarks, the keyboard, the current view marked and both color schemes hold as the bar's do: axe finds nothing in either scheme (verify nav-styles)"
priority: "high"
tags:
  - "primitives"
  - "core"
  - "hq:feature:f-nav-styles-declared"
  - "0.3.0"
source: "Graview HQ feature:f-nav-styles-declared"
---
