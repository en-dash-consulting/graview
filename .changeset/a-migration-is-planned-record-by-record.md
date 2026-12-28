---
"@graview/core": patch
---

A migration is planned record by record. `planMigration` is now one loop over `migrationPlanner(before, after, options)`, which takes each stored record (`node`), then each link (`edge`), asking only the kind and room of the records at a link's end, and says the rest of the plan once (`finish`). A host that keeps its records in pages can hand them over a page at a time and get the plan `planMigration` gives for the same records in the same order. `planMigration`'s plans are unchanged. `sharedValues` no longer merges two groups whose kind, field, value, id, relation or scope hold a NUL character that makes their parts run together.

Compatibility: additive. `@graview/core/document` also exports `migrationPlanner`, `MIGRATION_PARTS` and the types `MigrationPlanner`, `MigrationStep`, `MigrationPart` and `MigrationEnds`. `planMigration` and `sharedValues` answer as before, except where a kind, field, value, id or relation holds a NUL character.
