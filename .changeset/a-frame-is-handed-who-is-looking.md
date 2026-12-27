---
"@graview/guest": patch
"@graview/skills": patch
---

A frame view is handed who is looking at it, `props.me`, by the one rule a worker view is handed it by: a member by their record of the people kind, `{ id, name }`; someone signed in with no such record by their own name alone, `{ name }`; a signed-out visitor, a form's visitor and the host's system by nothing. It never carries an account's or a seat's id. A worker view signed in with no record of the people kind and no profile is now handed its own name too, where it was handed none. The view-drawing skill says so.

Compatibility: additive. A frame's `props.me` is now there as `GuestProps.me` always said; a worker view's is there in one more case, and absent for a signed-out visitor as before.
