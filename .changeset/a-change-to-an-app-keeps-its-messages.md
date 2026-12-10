---
"@graview/core": patch
---

A change to an app keeps what its people said: its comments, the messages in its rooms and its conversations with the AI. `planMigration` removed every record whose kind the new declaration did not have, and `message`, the framework's own kind the store folds in, is never in a declaration. So once an app had a comment, every change to it previewed as breaking ("1 message record removed with their kind"), a reworded summary included, and applying it deleted the comments. Now a record of the framework's own kind is left as it is through a change, with its links. A message about a record the change removes is kept too, still naming the record it was about, and the plan says so ("1 message about a removed record is kept; its thread comes back with the record if the change is undone."); it is not counted as lost. An app that declares a kind of its own named `message` migrates it as before, and a change that removes that kind removes its records. Held by a unit test of core (`a-change-to-an-app-keeps-its-conversations`).

Compatibility: the declaration, ops and primitives, stored formats and the wire are unchanged. `planMigration` no longer returns primitives that remove the framework's `message` records, `losesData` is false for a change that only reached them, and `words` may carry one new sentence for messages about removed records.
