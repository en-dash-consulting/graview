---
"@graview/core": patch
"@graview/tools": patch
"@graview/primitives": patch
"@graview/ship": patch
"@graview/hub": patch
"@graview/studio": patch
"@graview/skills": patch
"graview": patch
---

A field can reference any record in any app, and a shared app cannot point at a personal one (FR-246). A relation whose one target is `@*` — `"bookmarks": { "to": ["@*"], "cardinality": "many" }`, or `linkedRecordField("@*")` in TypeScript — keeps each record named whole, the app's address, the kind and the id: `"@nick/house/house:h1"` (`linkedKeyOf`, read back by `parseLinkedKey`, a well-formed address only). It is read through the host's `LinkedRecords` as the viewer like any linked record, so a record the viewer may not see reads as no record and an app they may not open as "linked record (no access)"; it is drawn on a record's page and card, walked by name, set by the record's own edit, kept in history when the far record changes, and said in `describe_app` and the edit's tool schema, which carries the value's pattern. The picker first asks which app's kind to look in, and `find_linked` takes it as `in`. `@*` stands alone in a relation (`linked-any-alone`).

An app in a repository travels with it; one outside any, like the Graverse app in `~/.graview/graverse/`, is this machine's alone, and a link from the first to the second breaks for everyone else. The declaration cannot know where apps live, so the local hub's registry says (`@graview/hub/places`, `appPlacesFor`): `graview check` refuses a shared app's relation to a personal app's kind (`linked-personal`), and `graview serve`, `graview preview` and the hub hand their store `refusesLinkTo`, so an act that links a record of a personal app from a shared one is refused in words. A host of its own judges the same with `personalLinks` and `personalLinkRefusal` from `@graview/core/check`. The graview-linked-records skill says how. `capabilities().shipped` gains FR-246.

Compatibility: the declaration gains `"to": ["@*"]` and the store's options `refusesLinkTo`; a relation to one app's kinds keeps its `kind:id` values, its schema and its words. `LinkedRelation.address` is `"*"` and its `kinds` empty for a relation to any app, so a host that reads a relation's address should read `isAnyRecordRelation` first. `@graview/hub` gains the `./places` entry. Ops, stored formats and the wire are unchanged.
