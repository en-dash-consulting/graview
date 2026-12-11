---
"@graview/core": patch
"@graview/pages": patch
"@graview/primitives": patch
"@graview/guest": patch
"@graview/skills": patch
---

A kind's own list takes roles the way a lens does, so a person never has to tell the list of tasks apart from a place an app draws. `set-lens-roles` names it by its plural (`"title": "tasks"`) or by its kind (`"on": "task"`), where it used to refuse it and point to sights, and keeps the roles as `pages.lists.<kind>.roles`, beside the list's filters and order; `null` draws it for everybody again. A role the app does not declare is refused as a lens's is (`place-role-undeclared`), by the edit and by `graview check`, and a change that takes away a role the list is still drawn for is refused, naming the list. A seat holding none of the roles is not offered the list on the bar, on the home (its card and its count, on the routed face and in `describe_place`), in Find, on the map, under a record's related records, under a job, in `placesOf` or on the static page; a record's trail names the list without linking it; an app whose `pages.first` is that list opens at its home for that seat; and `/<plural>` lands for it as an address the app does not have, as a lens said for other roles does. `remove-kind` now takes the kind's `pages.lists` entry away with it. The roles hide the page, not the records: what a seat sees of the kind is still its sights', the records still show in every other place it is drawn, and a record's own page still opens for a seat whose sight shows it. `placesOf` carries a kind's list's roles on its entry (`AppPlace.roles`), and `listRolesOf` and `listSeenBy` on `@graview/core` say them and judge a seat by them.

Compatibility: additive. The declaration gains the optional `pages.lists.<kind>.roles`; a document without it reads and draws as before. `set-lens-roles` naming a kind's list is now applied rather than refused with `place-roles-shape`. `listRolesOf`, `listSeenBy` and `KindList.roles` are new; a host listing places for a seat (Graview Cloud's describe and route) filters a kind's list by `AppPlace.roles` as it already filters a lens's.
