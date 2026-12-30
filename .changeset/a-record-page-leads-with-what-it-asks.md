---
"@graview/core": patch
"@graview/pages": patch
"@graview/tools": patch
"@graview/studio": patch
"@graview/skills": patch
---

A record's page leads with what it asks of its reader, and shows empty fields only to someone filling them in. A kind's page can say which fields lead it where they are set (`kinds.<kind>.page.lead`, `display.page.lead`, `set-page-fields`' `lead`): drawn under the record's name, above its own page view, and not said at all where they hold nothing, so a shipped feature no longer opens on an empty "Add waiting on a human for". Every empty field, relation with none yet and file field with no file a seat may fill now waits behind one press, "More fields (N empty)", reached by Tab and named by its state to a screen reader; a field the kind cannot be without stays where it stands, marked "Needed", and a value emptied where it stands stays there. A reader is offered no fold, and a field the seat's sight keeps from it is never named or counted. What a page's groups do not name joins a group already called "Details" instead of a second heading of that name; a worked-out value of 0, empty or none takes no row on a record's page unless the page names it; and a relation read from its far end with no `inverse` says what it lists ("Features that list this as what has to ship first"), where it said the near end's words.

Compatibility: `kinds.<kind>.page` and `set-page-fields` gain an optional `lead`; a build that predates it refuses the key as `unknown-key`. `readableFields` takes `page: true` to read a record as its page does, `@graview/core/words` exports `arrivingWords`, `FactSheet` takes `emptyFiles` (the file fields with no file this seat may fill) and `files`, which draws them, in place of its children, and `editableFields` judges field sight by the `principal` it is given where the store serves no seat. `set-page-fields` without `lead` keeps the lead already set. A harness or a host that presses an empty field's "Add …" on a record's page opens `[data-testid="record-empty-fields"]` first.
