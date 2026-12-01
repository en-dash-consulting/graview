---
"@graview/core": patch
"@graview/hub": patch
---

Security and reliability fixes for the universe and for search. A seat carrying a role the app does not declare reads with the least sight: what the app grants every seat, and nothing more, and a known role beside it reads exactly as that role alone. A condition on a field the seat cannot see matches nothing, and is answered as a condition on a field the app does not have. A question asked of an app (`answerInApp`'s `find`, and so `findEverywhere`) holds to every condition it names, and core's `search` takes `everyCondition` to do the same. Held by new unit tests of the hub (`an-unknown-role-reads-with-the-least-sight-and-a-hidden-field-matches-nothing`) and of core (`a-condition-on-what-a-seat-cannot-see-is-a-condition-on-nothing`).

Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API is additive (`everyCondition` on `search`'s options). A find asked of an app no longer finds records of a kind that cannot be narrowed by a condition the question names; a search box keeps its looser reading. `findEverywhere` no longer asks an app about a field of the records a relation reaches (`with.status`), which no find narrows by: the app is said as one that keeps no such field.
