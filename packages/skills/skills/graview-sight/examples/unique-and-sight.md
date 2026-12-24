# A unique field beside a narrow sight

A field a kind holds `unique` (`graview-node-kind`) is held across every
record of the kind. An act that would make a second holder is refused, and
the refusal tells whoever wrote the value that it is taken. Where a seat
that sees only part of the kind, or not the field, may write it, the
checker asks the author to say where the value must be unique.

## What the checker says

`unique-beside-a-narrow-sight` (a warning) names each role that may make a
record of the kind, bring one back, set one aside or remove it (its undo
brings it back), or set the field, while seeing only some of the kind's
records or not the field. It is said once per field.

`unique-within-sight-seen-whole` (a note) says a field held `within:
"sight"` that every seat that may write it sees whole: it is held as
`within: "app"` holds it, except that records that come to share a value
are not reported.

## Which to choose

An id, a number, a slug or a username: `within: "app"`. A per-team or
per-project key: `within: "<relation>"`. A per-person or per-team label:
`within: "sight"`.

## The four answers

1. **Unique across the app, on purpose.** An invoice number, a username, a
   slug in an address: two records must never share it, whoever made them.
   Say so, and the warning is answered.

   ```ts
   unique: { number: { within: "app" } }        // a document: "unique": { "within": "app" }
   ```

2. **Unique among what each writer sees.** A label, not a key: when
   someone writes it, no record they see holds it. Records they can't see
   may, a seat that sees more will see duplicates, and nothing reports
   them. Don't use it for anything looked up, linked or imported by this
   value.

   ```ts
   unique: { code: { within: "sight" } }        // a document: "unique": { "within": "sight" }
   unique: { code: { asWritten: true, within: "sight" } }
   ```

3. **Unique within a relation.** A key per team or per project: two
   records linked to the same record through one of the kind's own
   relations can't share it, whoever writes it, and two teams can each
   hold "A-1". Records linked to none are one scope among themselves.
   Moving a record into a team that holds its key is refused, as writing
   the key would be. Records that share a value in one scope are a
   `unique-shared` finding, said with the scope.

   ```ts
   unique: { key: { within: "team" } }          // a document: "unique": { "within": "team" }
   ```

   The relation must be the kind's own (`unique-within-unknown-relation`),
   and "app" and "sight" are always read as themselves. A relation scope
   still refuses on records of the scope the writer may not see, so
   `unique-beside-a-narrow-sight` is said for it as for a field held across
   the app, until only roles that see every record and the field write it.

4. **Narrow who writes it.** Let only roles that see every record of the
   kind, and the field, make or change it (`graview-permissions`).

## What `within: "sight"` does not promise

- Duplicates become visible when records come into someone's view (a
  record moved, a seat given more sight), and nothing reports them: records
  that share a value are no `unique-shared` finding.
- A seat that sees more is held to what it sees. Bringing a record back,
  or renaming one, can be refused because of a value a narrower seat wrote
  where it could not see the first.
- An import, a link or a lookup by such a field must refuse, or resolve
  within what the seat sees, when more than one record holds the value.
- Changing the field to `within: "app"` later is a migration that says the
  records then sharing a value, as making a field unique does.
- The refusal's words name the value the act wrote, never the record that
  holds it, in both modes.

## Then find out whether it worked

`npx graview check` no longer says `unique-beside-a-narrow-sight` for the
field.
