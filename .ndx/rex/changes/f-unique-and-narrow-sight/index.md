---
id: "fd2ac2aa-e55e-4922-b4f1-c03dd7eb0166"
type: "change"
title: "A unique field says where it is held: across the app, or among what its writer sees"
slug: "f-unique-and-narrow-sight"
intent: "From HQ feature:f-unique-and-narrow-sight: a field held `unique` is held across every record of its kind, so a refusal tells whoever wrote the value that it is taken. Where a seat sees only part of the kind, or not the field, the author should choose that on purpose: keep it across the app and say so, hold it unique among what each writer sees, or narrow who writes it."
acceptanceCriteria:
  - "`graview check` warns `unique-beside-a-narrow-sight` on a `unique` field, with no `within` said, that a role seeing only some of the kind's records or not the field may write (make or bring back a record, or set the field); it names the roles and offers the three choices"
  - "`unique: { field: { within: \"sight\" } }` holds a value unique only among the records the writing seat sees, with the field in sight, alike in memory and through the port; the oracle holds rows for both modes"
  - "`unique: { field: { within: \"app\" } }` answers the warning and holds as before"
  - "A refusal names only the value the act wrote, in both modes, and a test holds it"
  - "The declaration's types, the document schema, the compile and its round trip, `set-unique`, the studio, the docs and the `graview-node-kind` and `graview-sight` skills say `within`"
priority: "high"
tags:
  - "core"
  - "studio"
  - "storage"
  - "larger-apps"
  - "hq:feature:f-unique-and-narrow-sight"
source: "Graview HQ feature:f-unique-and-narrow-sight"
---

# The plan

1. **Say where a field is held.** `UniqueDeclaration`'s object form takes
   `within: "app" | "sight"` beside `asWritten`, read by `uniqueFieldsOf`
   and carried by the document schema, the compile, `toDocument`,
   `set-unique` and the studio.
2. **Held within sight.** `holdUnique` counts a holder only where the
   reader says the writing seat sees it and the field on it; the memory
   store judges that with `seesId` and field sight, for every seat that
   wrote the change. The port reads each holder F finds past an act's
   working set into it and runs the act again, so the same judgment decides.
3. **The checker's warning**, from the policy: a role is narrow on a kind's
   field where no sight that reaches it shows every record (no `own`,
   `via` or scoping condition) with the field; it writes the field where it
   may run an act that makes or brings back a record of the kind, or sets
   the field.
4. **Docs and skills** say the choice in plain words.

# The plan as built

As planned. A field held within sight is not said by `unique-shared`
(seats may each hold their own value), and `planMigration` reads a field
held within sight before as not held across the app, so holding it
across the app later says the records then sharing a value; it also reads
`{ within: "app" }` as compared by name, where it read any object as
compared as written. `graview-sight` was near its length cap, so the topic
is its own example (`examples/unique-and-sight.md`) with one line in the
skill.

The cold review found no blocker. Fixed: through the port, an act that
reads in holders of a value held within sight runs again while each run
reads something new, rather than stopping at the third run, so a sight
that reaches further than one record answers as in memory; the checker
also judges a seat that holds no role, which a grant to everyone reaches;
and the public words say only that a refusal tells the writer the value
is taken. Left: an act writing a value many records past the working set
hold within sight reads each of them in; holders are not paged.
