---
id: "e59cfa46-206e-42ed-b333-4c2931c49931"
type: "change"
title: "A unique field is held alike in memory and through the port, by the field index"
slug: "f-unique-held-by-the-field-index"
intent: "From HQ feature:f-unique-held-by-the-field-index, the 0.4.x slice after the field index for where sights (f-port-field-index-for-where-sights). The design settled `unique` on #1040 (P2.2 to P2.5, docs/larger-apps.md D10 and D11): it compares names as `nameKey` does, digits as written; through a port it is one read of F within the fold's range; `unique: { asWritten: true }` opts out of the fold; and a `unique` declared over records that already share a value is a finding. No kind could declare `unique` before this change."
acceptanceCriteria:
  - "A kind declares `unique` on its fields, in TypeScript (`unique: { code: true }`) and in a document (`\"unique\": true` on a field), read back the same either way; `{ asWritten: true }` compares the text as written"
  - "The memory store and the port store refuse and allow the same acts, in the same words: case, accents, compatibility forms and spacing aside, digits as written (`A-01` beside `A-1` is allowed), a number by value, blank text and archived records holding nothing"
  - "Through the port, a `unique` field is kept in F, and the check past an act's working set is one read of F within the fold's range, compared with `nameKey`"
  - "A refusal names the value the act wrote, never the record that holds it"
  - "Records that already share a value are a `unique-shared` finding and a migration's words, not refused until one of them is given the value again"
  - "The checker refuses a `unique` it cannot hold; the edit vocabulary gains `set-unique`; the authoring skill teaches it"
priority: "high"
tags:
  - "core"
  - "storage"
  - "larger-apps"
  - "hq:feature:f-unique-held-by-the-field-index"
source: "Graview HQ feature:f-unique-held-by-the-field-index"
---

# The plan

1. **P2.2: `unique` compares with `nameKey`**, in the memory store and the
   port alike. One module (`core/src/unique.ts`) says what is compared and
   when, and both stores judge with it: the memory store reads the kind,
   the port reads its working set and then F within the fold's range
   (`layout.F.alike`), comparing each entry found as the memory store does.
   F learns its fields from the declaration: every field a kind declares
   `unique` is kept beside those `where` sights lead with.
2. **P2.4: `unique: { asWritten: true }`**: the declaration's shape on a
   kind and on a document's field, the checker's reading, the edit
   vocabulary, the docs and the `graview-node-kind` skill.
3. **P2.5: records that already share a value.** The checker reads the
   declaration, not the records, so the finding lives where a declaration
   meets stored data: `validateGraph` (and so `findings()`) says
   `unique-shared`, and a migration that makes a field unique says it in
   its words and `MigrationPlan.shared`.
4. **Then**, if green: drop the ids recorded as colliding once no record
   holds them.

# The plan as built

As planned for 1 to 3. `unique` did not exist before this change, so it is
additive: no write an app made before is refused until it declares one.

- A value is judged when a record is made with it, when it changes, and
  when a record holding it is brought back or changes kind. An act that
  leaves it alone is never refused for it, so records that shared a value
  before stay until somebody tells them apart.
- A blank text holds nothing; an archived record holds no value, as F
  keeps live records only; a `unique` text is at most 512 characters, the
  longest F keeps, so both stores read the same values.
- The check is one of the steps a change is held to before it is kept, on
  every write path a store has (an act, an undo, a host's ops and
  primitives), and its read of the kind is not counted as the act's own.
- A refusal (`NotUniqueError`, reason `invalid`) says the value the act
  wrote and the field, and nothing of the record that holds it.
- `unique-shared` is a finding of the whole app, said to the host.
- The cold review found one pair of names `nameKey` calls equal that
  folded apart ("ẞ" and "ß"), so the port missed a holder the memory store
  found. The fold now lower-cases a text whole first, as `nameKey` does, so
  the implication holds for every text (the codec's test gains the pair),
  and F moves to format 2. It also found that most rows of the oracle
  reached the holder through the act's working set; rows that rename an
  unrelated record now reach it only through F (twelve of them fail with
  F's read switched off). Its other findings are fixed or left below.

Left: the memory store reads a kind whole for each act that writes a
`unique` value (a kept index of each value would make it one lookup); a
migration that merges two kinds, or retypes a field that was already
unique, does not say the groups that makes. Also left: dropping the ids recorded as colliding once no record holds them
(knowing no record holds such a string needs an index of those strings,
which the port does not keep; not cheap, so not this slice). The studio's
meta-schema does not carry `unique` yet (nor `cites`), so a declaration
edited in the studio drops it. Rebuilding F alone when the fields it keeps
change: the port is built again from the log today (D10). A page's own
store judges `unique` over what it holds, and the server judges again.
