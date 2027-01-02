---
"@graview/core": patch
"@graview/tools": patch
"@graview/pages": patch
"@graview/primitives": patch
"@graview/embed": patch
"@graview/ship": patch
"graview": patch
---

A composer says who reads what is sent, above its box and before the first word: where people who open the app's link may read the room, the room's composer, a record's thread, a reply's box and Talk's composer say "People who open this app's link can read this, with your name.", and the field is described by it. The host says who comes by the link as `linkSeat` on the page's context and on `mount`'s options (`LinkSeat` from `@graview/core/rooms`: the seat signed-out visitors share, the seat of a signed-in person on the link with the role the link gives, a list of both, or `null` where only members come in), and the notice follows it and the declaration as either changes. Unsaid, it errs toward telling: the framework's own rule is that the link's people read, so only a room whose readers the link's seats hold no role of, a thread on a kind no sight shows them, and a room to the owners say nothing. `graview preview` hands its page `null` on this machine alone and says nothing where other machines reach it (`linkSeat` on its options). An agent that posts for a member into such a room is told so in the act's answer (`readers`, one line; `linkSeat` on the tool runtime's options).

A composer closed to the seat no longer says "Only  may post here." to a visitor: a visitor, a person on the link whatever role it gives, or a room that names no roles, is told "Only the app's members may post here." A page handed only its seat's view judges that seat. A member kept out of a room is still told who may post.

An act no role can take is marked on its refusal (`Refusal.noRoleCan`), and a record's and a list's page, a problem's repairs, the Inspector's struck acts and the first screen's way in say it only to a seat that may change the app (one the declaration lets, or a member the host handed the studio's door). A refusal names the roles that could take an act to members only: a visitor or a person on the link is told "only the app's members may", in the words and in the struck act's mark (`data-withheld="members"`).

Compatibility: stored data, the wire and declarations are unchanged; the derived tool names and input schemas are unchanged, and the answer to post-message may carry `readers`. `linkSeat` is a new optional field on a page's context, `mount`'s and the preview's options and the tool runtime's options, and a refusal that carries `noRoleCan` says the same sentence as before.
