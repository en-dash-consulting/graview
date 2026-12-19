---
"@graview/primitives": patch
"@graview/embed": patch
"@graview/graverse": patch
"@graview/skills": patch
---

A host's own pages, outside any app, can wear the bar an app wears. `mountHostBar(element, options)` from `@graview/embed/host-bar` (or the `HostBar` component, in a React page) draws the same bar with no app and no store under it: the host's mark and the place's name as the page's heading, its tabs where an app's places stand (on the row while they fit, one control on a phone), its search beside the person's indicator, and the indicator opening the one menu, filled by the `BarMenu` the host hands an app. It loads about 79 KB (29 KB gzipped) beside React, a fifth of what mounting `AppBar` alone cost, and fetches the menu's items as they are reached for.

`BarMenu` gains two things a page with no app has nobody else to say: `person`, whose initials the indicator holds and whose name it says, and `notifications` (`href` or `onSelect`, and `unread`), one Notifications row with its count and a badge on the indicator, whose name says how many are unread. Inside an app both are the app's own and neither is read, so one menu may be handed to both and nothing is drawn twice.

The Graverse page takes `bar`: handed the place at its top, the host draws its bar there in place of the page's own head and indicator. Given none, the page is as it was.

Compatibility: additive for a host. `@graview/primitives/host-bar` and `@graview/embed/host-bar` are new entries; `BarNotifications` is exported beside `BarMenu`; `AppBar` takes `placesLabel`, and `BarPlaceGroup` gains `"tabs"`. The Graverse page's rule that gives its buttons and inputs their type weighs less (`.gv :where(button,input)`), so a host's own control in `controls` keeps the rules its own class gives it.
