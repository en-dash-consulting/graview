---
id: "018811ec-014c-455c-bc9e-d6f03b812e89"
type: "change"
title: "One menu at the top right: search first, then this app, this workspace and global, in place of the app menu and the person's menu"
slug: "f-one-menu-top-right"
intent: "From HQ feature:f-one-menu-top-right, for 0.3.0 (Nick's nav sketch, 2026-12-14). Today the bar has two menus, the app's (AppMenuRow) and the person's. One menu, opened from the bar's top right (the host's mark where it gives one, else the person), in sections: search at the very top (this app, then everything the host reaches); This app (name and logo, the app's rows); This workspace (host rows); Global (headed by the host's mark; host rows). The framework draws sections, heads and search; the host fills sections; the flat AppMenuRow and the separate person menu go."
acceptanceCriteria:
  - "The bar draws one menu at its top right with search first, then This app, This workspace and Global, in that order (harness claim)"
  - "A host hands sections (a sectioned successor to AppMenuRow) and the menu draws them; a section with no rows is not drawn (tests)"
  - "No second menu is left on the bar, on desktop or phone (harness claim)"
  - "The menu is reached and used by keyboard and screen reader (harness claim)"
priority: "high"
tags:
  - "primitives"
  - "hq:feature:f-one-menu-top-right"
  - "0.3.0"
source: "Graview HQ feature:f-one-menu-top-right"
---
