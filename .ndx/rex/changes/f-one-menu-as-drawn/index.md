---
id: "34def366-7fb6-4c8c-8510-b15b17d91a44"
type: "change"
title: "The bar holds the app, its pages and the mark, and the one menu is a card in two parts, as drawn"
slug: "f-one-menu-as-drawn"
intent: "From HQ feature:f-one-menu-as-drawn (Nick, 2026-12-14, his sketch). 0.3.0's one menu put everything the bar held into one long sectioned list, search first, and left the bar crowded. Rebuild both to the sketch: the bar holds the app's icon and title, its pages, and the host's mark at the top right, which opens the menu; find, chat, notifications, sharing state and the person move into the menu. The menu is a card: the app's part headed by its icon and name with the person's avatar in the corner and a grid of short items (Sharing, Settings, Rename, Chat, Notifications), a divider, then the host's part headed by its mark, with a nested card (This workspace) and short items (Graverse, Account settings). Search is not first: where it stands is the host's choice, by default in the host's part. Pills: a pill bar with the mark apart; on a phone a small icon-and-name pill with the mark opposite. Side nav: a left column of pages, the mark top right. BarMenu changes shape outright (pre-1.0)."
acceptanceCriteria:
  - "The bar's row holds only the app's mark and name, its places and the one menu's control, at 1280 and at 390 (harness claim)"
  - "BarMenu is { mark, avatar, app: MenuItem[], host: { label, card, items }, search: { at, label, onSearch } }; menuParts and searchAt say what is drawn (unit tests)"
  - "The menu is a card: the app's part with its head, avatar and a grid of short items; the host's part under a divider, headed by the mark, with its nested card and items (unit tests, screenshots)"
  - "Search is not first unless the host says so (search.at)"
  - "Chat, Notifications, who else is here, the host's buttons, Share and the status live in the menu; a pane opened from it hangs from the mark and the keyboard goes back to the mark"
  - "The pill ends before the mark; on a phone the pill is as small as the app's name and place; the side nav is a column from the top with the mark at the top right"
  - "Keyboard and screen reader: the menu is a dialog, Escape closes it, focus returns to the mark; the watch's rules hold"
  - "The harnesses that pinned the old bar and menu are updated and hold on GitHub"
priority: "high"
tags:
  - "graview"
  - "primitives"
  - "bar"
  - "hq:feature:f-one-menu-as-drawn"
source: "Graview HQ feature:f-one-menu-as-drawn"
---

Nick's sketch of 2026-12-14 is the design; Cloud fills its own items (feature:f-cloud-one-menu).
