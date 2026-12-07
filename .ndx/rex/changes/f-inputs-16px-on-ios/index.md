---
id: "995acdb3-4441-4799-8181-d6eabf4ed4d1"
type: "change"
title: "Fields at 16px or more on iOS, so tapping one does not zoom the page"
slug: "f-inputs-16px-on-ios"
intent: "From HQ feature:f-inputs-16px-on-ios (iOS brief b-ios-2026-12-05-field-zoom): iOS zooms a page in when a field with text under 16px gets the focus and leaves it zoomed; in an app's Find field it pushed the fixed Page, Nearby, Map row up the screen, in Safari and the iOS app. Asked: every field the framework draws (Find, forms, Talk's composer, inline edit, filters) has text at 16px or more on a touch device, without changing its look on a desktop pointer."
acceptanceCriteria:
  - "On a coarse pointer every input, select and textarea the framework draws computes font-size >= 16px (harness claim on a phone width, WebKit)"
  - "On a fine pointer the fields keep their current sizes (the same harness at a desktop width)"
priority: "medium"
tags:
  - "pages"
  - "primitives"
  - "ios"
  - "hq:feature:f-inputs-16px-on-ios"
source: "Graview HQ feature:f-inputs-16px-on-ios"
---
