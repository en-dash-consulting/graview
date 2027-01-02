---
"@graview/core": patch
"@graview/pages": patch
"@graview/embed": patch
---

A room's composer says who reads what is posted in it, before the first post: where people who open the app's link may read the room, it says "People who open this app's link can read this, with your name." The host says who comes by the link as `linkSeat` on the page's context and on `mount`'s options (the seat signed-out visitors share, roles and all, or `null` where only members come in), and the notice follows it when the app is opened up or closed; unsaid, the declaration's word stands (a grant with `visitors: true`, talk that lets visitors in, a site, `findable`). A room only members read says nothing of it, nor does a thread on a kind no sight shows them, nor a room to the owners.

A composer closed to the seat no longer says "Only  may post here." to a visitor: a visitor, or a room that names no roles, is told "Only the app's members may post here.", and no visitor is told a room's role names. A member kept out of a room is still told who may post.

An act no role can take is marked on its refusal (`Refusal.noRoleCan`), and a record's or a list's page says it only to a seat that may change the app (one the declaration lets, or a member the host handed the studio's door); a visitor, a person on the link and a member who could do nothing of it are no longer shown a note meant for whoever builds the app.

Compatibility: no surface is touched; stored data, the wire, declarations and tool schemas are unchanged. `linkSeat` is a new optional field, and a refusal that carries `noRoleCan` says the same sentence as before.
