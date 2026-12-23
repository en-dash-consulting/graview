---
id: "f2c2db04-30e7-49f9-82aa-3d1c169ea978"
type: "change"
title: "A host's banner above every part of the one menu: a title, a line and a link, folded once and kept so"
slug: "f-menu-how-to-use-banner"
intent: "From HQ feature:f-menu-how-to-use-banner (brief:b-cloud-2026-12-22-menu-banner-slot). BarMenu had no place above its parts for a host's \"How to use\". BarMenu.banner takes a title, one line, an optional link (opened in place unless it names a target), whether it may be folded, and the name it is kept folded under. It is drawn above every part, a search box placed first too, as type over the card with a rule under it, not a box; its title is a disclosure that opens expanded, and once folded it stays folded for that person on every page and visit, kept in the browser's storage under the host's name for it."
acceptanceCriteria:
  - "The banner stands above every part of the menu, a search box placed first too, expanded first (unit test, chrome harness)"
  - "Its title is a button with aria-expanded and aria-controls, folded and unfolded by the keyboard, the menu staying open (unit test, chrome harness)"
  - "Folded, it stays folded after a reload, under rememberAs or one name where none is given; unfolded, it forgets (unit test, chrome harness)"
  - "Its link opens in place unless the host names a target (unit test, chrome harness)"
  - "It reads at 4.5:1 or better in light and dark, has no fill or frame of its own, and the keyboard lands on the menu's first row as without it (chrome harness, unit test)"
  - "Changeset with a Compatibility line for BarMenu.banner"
priority: "high"
tags:
  - "primitives"
  - "one-menu"
  - "hq:feature:f-menu-how-to-use-banner"
source: "Graview HQ feature:f-menu-how-to-use-banner"
---
