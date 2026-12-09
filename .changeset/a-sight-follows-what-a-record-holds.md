---
"@graview/core": patch
"@graview/studio": patch
"@graview/guest": patch
"@graview/skills": patch
---

A document's sight can follow what a record holds: `where`, `unless`, `follows` and `mine`. An exit interview's answers, one record each and saved as the leaver types, are kept from the owner and the editors until the leaver presses Submit once on the interview: editors see an interview `where: { "field": "submitted", "is": [true] }`, each answer `follows: "forInterview"`, the leaver keeps an `own` sight, and `owner: "bound"` holds the owner to it. The framework's own sights said all four already; a document's `sees` refused them, and `add-sight` with it. Now the document schema (and the `document.schema.json` the build writes) takes them, `add-sight` and `remove-sight` take them, and the compile hands them to the store as they are. A document's record has no field naming the record it links to — its links are relations — so `follows` and `mine` read the relation of that name where the record's kind declares one: an answer is seen while its interview is, archived or not, and not when it links to none; `mine` shows a record to the person its relation names. Renaming a relation or a field a sight reads carries the sight with it, and removing one is refused until the sight changes.

`graview check` and `add-sight` refuse each one that names what the sight's kinds do not have, and say the edit that fixes it: a `where` or `unless` field some kind it shows lacks, or a value the field never holds (`sight-field`); a `follows` that is no relation of each kind to another kind of this app (`sight-follows-no-relation`); a `mine` that is no relation to the people (`sight-mine-misses-people`, or `people-unsaid` with no people kind). A change says each in words: "An owner or an editor sees answers, only while they see the interview "forInterview" names, the app's owner held to it too." The studio keeps them on a sight's node, writes them back, and says a sight it changed with them, so a sight changed there shows no more than it did. The graview-sight skill points at the form as its example (`examples/exit-interview.md`).

`where` tests a value the field holds; it needs no "is set" test and no field reached through a relation for this form, so it has neither.

Security and reliability fixes.

Tests: `an-exit-interview-is-seen-once-it-is-submitted` (tools) declares the form and reads it as the editor and as the owner, before and after Submit, on a list, the records it is served, the routes, a page opened on them, search and an agent's tools, and keeps an answer taken back, one whose interview is removed, and one whose interview is set aside as it kept them before; two kinds that follow each other end rather than ask forever. `a-document-sight-follows-what-a-record-holds` (core) carries the keys from a document to the compiled policy, adds and removes them by edit and says them, and refuses each mistake in the check and in the edit with its fix. `a-sight-that-follows-what-a-record-holds-keeps-it-through-the-studio` (studio) writes them back unchanged and says a changed sight with them.

Compatibility: ops and primitives — unchanged. Stored formats — a document's sight gains `where`, `unless`, `follows` and `mine`; nothing is taken away, and a document that does not say them reads as before. The wire — unchanged. The declaration and check finding codes gain `sight-follows-no-relation` and `sight-mine-misses-people`, and `sight-field` is said of `where` and `unless` too; nothing is taken away. Derived tool names and input schemas — unchanged. The JavaScript API — a runtime `Sight`'s `follows` and `mine` read a relation of that name where the record's kind declares one, and a record linked by it to none is not shown by `follows`; a sight over a field reads it as before.

What Graview Cloud does: nothing it must. A document it stores may now carry these sights, and `apply_change` with `add-sight` takes them.
