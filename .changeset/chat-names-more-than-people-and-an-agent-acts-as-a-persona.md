---
"@graview/core": patch
"@graview/pages": patch
---

Chat can @-name more than people. A kind marked `mentionable: true` is offered beside the people, and an app turns on an agent's persona with `personaKind()` (a name, an `owner`, `rules`, and who acts as it now). Typing `@` in a composer opens a picker that groups the people, the agents and each marked kind, each with a badge of its own. Whom a mention reaches is said by mention resolvers: a developer or a host registers one with `registerMentionResolver` (`@graview/core/rooms`), asked before the framework's own: a person reaches that person, a persona whoever acts as it now or else its owner, and any other record the people linked to it (a role its holders). A seat claims a persona it owns, or its person owns, with `graview:act-as`, one holder at a time until the claim runs out, lets it go with `graview:stop-acting-as`, and posts as it with `post-message`'s `as`. Every agent's post says whose it is ("Desk, for Nick"), with an Agent badge. Naming a record grants nothing.

Compatibility: the declaration gains `mentionable` and `persona` on a kind, both optional; `graview check` adds `mention-kind-unlabeled`, `persona-without-owner` and `persona-claim-fields`, each an error only for a kind that says one of the new marks. An app with a persona kind is given two acts in the framework's own form (`graview:act-as`, `graview:stop-acting-as`); a message keeps three optional fields more (`forName`, `persona`, `personaName`).
