---
"@graview/core": patch
"@graview/ship": patch
"@graview/tools": patch
"@graview/studio": patch
"@graview/guest": patch
"@graview/react": patch
"@graview/skills": patch
---

A grant to everyone reaches signed-in people; a shared visitor seat is reached only by a grant that names visitors. A grant with `roles: "*"` now says whether the seat a host serves signed-out visitors as may run its acts too: `visitors: true` lets it, and unsaid it is everybody signed in. That seat is a seat, not a person: it reads what a sight shows it, and what is somebody's own (`own`, `self`, `ownEnd`) is a signed-in person's; it takes back only a change its host says the same visitor made (`visitorKey`). Subscriptions, what a seat told Graview and what it could not do are kept for people signed in, the seat's own words are a signed-in person's, a linked read carries the visitor seat to the far app as it is, and keeping the app and changing its declaration are for somebody who joined. A visitor's form, an advisory vote and Talk keep their own doors. `graview check` asks of a grant to everyone in an app whose link lets visitors in which it means (`everyone-grant-visitors-unsaid`, a warning), and a host may say so with `visitors` on the check and on the checked compile. The studio, a document and the permissions skill say `visitors` as they say `ownEnd`. Security and reliability fixes.

Compatibility: an app that wants signed-out visitors to run an act granted to everyone must now say `visitors: true` on that grant; without it they are refused. `Grant.visitors`, `CheckOptions.visitors`, `CompileOptions.visitors`, `grantReaches`, `isSharedSeat`, `isVisitorSeat`, `isSignedOutAuthor` and `LinkedViewer`'s `shared`, `linkVisitor` and `visitorKey` are new.
