---
id: "5a209152-c271-4cf2-a099-ee18130c30ee"
type: "change"
title: "An app says how its nav is drawn: a full bar, a pill, or a side nav, and what it leaves out, checked by graview check"
slug: "f-nav-styles-declared"
intent: "From HQ feature:f-nav-styles-declared, for 0.3.0. Styles: the full-width bar, a pill ending before the host's mark, a side nav listing the app's views (BEEBOT-style). On a phone every style draws as the compact pill, a side-nav app's views in a sheet from it. Omissions: places, the people, the inbox. Declared once (pages.nav: { style, omit }), refused by graview check when it names something that isn't there, changeable as an edit. Needs format 2's views.items."
acceptanceCriteria:
  - "Each style draws on desktop; every style draws as the pill on a phone, the side nav's views in its sheet (harness claims)"
  - "An edit switches the style and the check refuses an omission naming nothing (tests)"
priority: "high"
tags:
  - "primitives"
  - "core"
  - "hq:feature:f-nav-styles-declared"
  - "0.3.0"
source: "Graview HQ feature:f-nav-styles-declared"
---
