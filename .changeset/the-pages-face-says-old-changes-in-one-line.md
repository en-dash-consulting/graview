---
"@graview/core": patch
"@graview/pages": patch
---

The pages face says each change in its lists of what happened in one line too. A home's Recently and a record's "What has happened" printed a change's sentence as it was kept, so a log a sync wrote before 0.2.x's one-line sentences still showed every record's id and every field's key there, a wall where the timeline and Activity now say one line. Each row now keeps its own sentence where that is short and names no record by id, and otherwise says what the change did, counted by kind: "Changed 40 talks and 26 speakers". The rule is small and on the main entry, so a page that lists changes fetches nothing for it.

Compatibility: `@graview/core` adds `changeInOneLine` on the main entry. A row of a home's Recently or a record's history may read differently from the op's `intent` where that was long or named a record by id.
