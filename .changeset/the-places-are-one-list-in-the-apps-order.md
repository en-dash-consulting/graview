---
"@graview/core": patch
"@graview/primitives": patch
"@graview/pages": patch
"@graview/skills": patch
---

The app's places are one list, in the order the app says its views, with no heading. The menu split them under "Lists" and "Pictures": how an app is built, not something a person reading it needs, and a picture the app declared beside its list stood at the foot under the other heading. The one control's list, More, the row of places that stand, a phone's sheet and the side nav now list the home, then every view in the order `views.items` says them, a kind's list where its item is, a list no item says after the declared list before it, a form still right after its kind's list and a host's view still where `pages.order` puts it, and Connections last. The page at `/places` is titled "Views" where it said "Pictures", and More says "N more views" on the scene. The guide no longer teaches the split.

Compatibility: `appViews` (`@graview/core`) lists the views in `views.items` order, a kind's list where its item is and the lists `pages.order` names leading the lists, where it listed every kind's list before any other view; a list item an edit makes for a sort, a filter or a group is written where the nav already listed that list; `barPlaces` hands its places in that order. The places' drop-down draws one `<ul>` whose entries each carry `data-place-group`, where it drew a group with its heading for each; a test or script that read a group's entries from one `[data-place-group]` element reads every element of that group. `sideNavPlaces` (unexported) is `navPlaces`.
