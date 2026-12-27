---
"@graview/guest": patch
"@graview/skills": patch
---

A frame view is handed who is looking at it, `props.me`, by the one rule a worker view is handed it by: a member by their record of the people kind, `{ id, name }`; someone signed in with no such record by their own name alone, `{ name }`; a signed-out visitor, a form's visitor and the host's system by nothing. It never carries an account's or a seat's id, and a name that is the account's id or an email is no name. A worker view is handed its own name too where the person has no record of the people kind and no profile, and nothing on the seat signed-out visitors share, whatever record its visitor's id names. The view-drawing skill says so.

Compatibility: additive. A frame's `props.me` is now there as `GuestProps.me` always said; a worker view's is there for a person with no record of the people kind, and never on the shared signed-out seat.
