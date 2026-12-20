---
"@graview/core": patch
"@graview/ship": patch
"@graview/pages": patch
"@graview/embed": patch
"@graview/skills": patch
---

Typing `@` in chat always shows who can be named. An app that declares no people kind offers the members its host names: `people`, the directory a page is already handed on `mount` or `PagesApp`'s context. A person there is offered unless the host says `mentionable: false`, an agent only where it says `mentionable: true`, people and agents grouped apart, and two members of one name are one entry that tells both. With nobody to name, one line says so, and tells whoever may change the app how to have somebody. An @ button in the composer opens the same list by mouse, touch and keyboard, and the composer in Talk has the picker and the button too. A name whose mention tells nobody says so beside it, and a list longer than eight scrolls, so many people no longer hide the agents below them.

Whoever is offered is told: `createStoreHandler` and `serveStore` take `people` (a list, or a function handed who wrote, for a host that shows each member only some of the others), and `matchSubscriptions` and `watchSubscriptions` take it too, so each member a message names reaches `onSubscriptionMatch` as any mention does.

Compatibility: additive. An app with a people kind offers and tells the same people as before. `Person` gains an optional `mentionable`; `mentionSubscriptions` an optional fifth argument; nothing on the wire or stored changes. A host that already hands its page `people` for an app with no people kind sees those people offered at `@` once it takes this version, and hands its server the same list so a mention also reaches the subscription hook. A handler given `people` tells everybody a message names without a subscription, in an app that declares its people as well; one not given it behaves as before.
