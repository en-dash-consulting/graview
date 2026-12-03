---
"@graview/core": patch
"@graview/ship": patch
"@graview/pages": patch
"@graview/skills": patch
---

A host can say that a person signed in on a shared link is not a member, and Talk holds them to its visitor limits. Such a person holds the link's role, so Talk used to count them as a participant: they could post in every room that role reaches, though `talk.visitors` was meant to keep visitors to a request or a report to the owners. Now the host sets `linkVisitor: true` on their principal, and post-message holds them to `talk.visitors` as it holds a signed-out visitor: with `"limited"` they may send the owners a request or a report and nothing else, and unsaid they say nothing. A member holding the same role is not held. The person stays who they are otherwise: signed in as their own account, their requests kept under it, and theirs to change. An agent acting for one is held the same way. The seat headers carry it as `l` in `x-graview-visitor`, so a served store holds them as a store on the page does, and the talk panel and a room's page offer them what a visitor is offered. `talksAsVisitor` on `@graview/core/rooms` says whether Talk holds a seat to those limits.

Compatibility: additive. `Principal.linkVisitor` and `ActingSeat.linkVisitor` are new and optional; a host that sets neither sees no change.
