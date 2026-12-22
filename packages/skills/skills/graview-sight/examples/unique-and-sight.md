# A unique field beside a narrow sight

A field a kind holds `unique` (`graview-node-kind`) is held across every
record of the kind. An act that would make a second holder is refused, and
the refusal tells whoever wrote the value that it is taken. Where a seat
that sees only part of the kind, or not the field, may write it, the
checker asks the author to say where the value is held.

## What the checker says

`unique-beside-a-narrow-sight` (a warning) names each role that may make a
record of the kind, bring one back, or set the field, while seeing only
some of the kind's records or not the field. It is said once per field.

## The three answers

1. **Unique among what each writer sees.** The value is held unique only
   among the records the writing seat sees, with the field in sight, and
   the refusal rests on nothing else. Two seats that never see each other's
   records may each hold "Acme".

   ```ts
   unique: { code: { within: "sight" } }        // a document: "unique": { "within": "sight" }
   unique: { code: { asWritten: true, within: "sight" } }
   ```

2. **Unique across the app, on purpose.** An invoice number, a username, a
   slug in an address: two records must never share it, whoever made them.
   Say so, and the warning is answered.

   ```ts
   unique: { number: { within: "app" } }
   ```

3. **Narrow who writes it.** Let only roles that see every record of the
   kind, and the field, make or change it (`graview-permissions`).

## What changes with `within: "sight"`

- An act by a seat that sees every record is judged as before.
- Records that share a value are no `unique-shared` finding: each seat may
  hold its own. Changing the field to `within: "app"` later is a migration
  that says the records then sharing a value, as making a field unique does.
- The refusal's words name the value the act wrote, never the record that
  holds it, in both modes.

## Then find out whether it worked

`npx graview check` no longer says `unique-beside-a-narrow-sight` for the
field.
