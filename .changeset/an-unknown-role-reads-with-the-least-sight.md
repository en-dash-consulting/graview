---
"@graview/core": patch
"@graview/hub": patch
---

Security and reliability fixes for the universe and for search. Core's `search` takes `everyCondition`, which holds a search to every condition it names, as a question asked of an app (`answerInApp`'s `find`, and so `findEverywhere`) now does.

Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API is additive (`everyCondition` on `search`'s options). With `everyCondition` asked, and in a find asked of an app, a kind that cannot apply every condition the question names is left out; a search box keeps its looser reading. `findEverywhere` no longer asks an app about a field of the records a relation reaches (`with.status`), which no find narrows by: the app is said as one that keeps no such field.
