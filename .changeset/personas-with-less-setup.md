---
"@graview/core": patch
"@graview/skills": patch
---

Personas with less setup (Graview HQ feature:f-personas-mentionable-edit-and-people-kind): the edit `set-mentionable` (`{ kind, mentionable }`) switches whether a kind's records may be named in chat with "@" on a kind that already exists, refused for a kind whose records have no name of their own, and `add-persona-kind` (`{ kind?, people?, plural? }`) declares the persona kind `personaKind()` does, owned by the app's people, and makes a kind of the people with it where the app has none, so an app with no people gets personas in one change. `diffDocuments` says a change to `mentionable` in the edit's sentence. Only the app's owner may switch `mentionable`, as it says who may be named and told. The graview-chat skill says both.

Compatibility: two new edits, refused by a build before them as edits it does not know; a preview of a change to `mentionable` now has a sentence where it had none.
