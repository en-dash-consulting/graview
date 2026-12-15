---
id: "3862c670-f9a6-4070-9fcb-434f6d6b1306"
type: "change"
title: "Format 2: a kind's lists and the lenses become one list of views (views.items), upgraded per app"
slug: "f-format-2-views-items"
intent: "From HQ feature:f-format-2-views-items, for 0.3.0 (Nick, 2026-12-15). The declaration half of docs/pages-and-lenses-are-one.md (\"format-2\"): a kind's derived list and lenses[] become one views.items list ({ id, title, of, draws: list | <lens> | blocks | view:<name> }), in the order the nav shows them. UPGRADES[1] in upgradeDocument moves format 1 to 2; read on load, persisted per app by an explicit host call (0.2.0's staged rollout). The one menu and the side nav list the app's views from this list."
acceptanceCriteria:
  - "A format-1 document upgrades to format 2 through upgradeDocument with nothing lost (a round-trip test over every example app's declaration)"
  - "Every face, the bar's places and the checker read views.items; the old lists/lenses shapes are refused in a format-2 document (tests)"
  - "A host persists the upgrade per app by an explicit call, and a format-1 document still opens unmigrated (test)"
  - "The edits that made, changed and hid lenses act on views.items (tests)"
priority: "high"
tags:
  - "core"
  - "hq:feature:f-format-2-views-items"
  - "0.3.0"
source: "Graview HQ feature:f-format-2-views-items"
---
