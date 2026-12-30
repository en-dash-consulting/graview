---
name: graview-node-kind
description: Add a node kind to a Graview app — fields, edges, label, plural and field roles, and the acts that change it (what each creates, writes, connects and sets, when it may run and why not) — and verify it with graview check rather than claiming it worked.
---

# Add a node kind

A kind is the unit of everything here. Declaring one gets you, without another
line: a place in the layout, a card at three fidelities, an aggregate view, an
accessibility label, a hue, and inclusion in every
agent tool that walks the graph.

How its card, row and page read as data, and the values worked out from
others that they show, is `graview-view-specs`. The acts that change it —
what each creates, writes and connects, and when it may run — are
`examples/acts.md`.

## Do this

1. **Find the schema.** It is the file calling `createSchema`. Usually
   `src/domain/schema.ts`.

2. **Declare the kind.** Zod is the single source of runtime validation,
   TypeScript types and JSON Schema — there is no second place to describe a
   field.

   ```ts
   export const fixture = defineNode("fixture", {
     fields: z.object({
       // A NAME, and bounded: every surface draws `label`, and `min(1)`
       // alone permits a paragraph — a model surveying a garden named a
       // corner with a whole sentence, because the prompt is generated
       // from this file (`graview check`: `label-unbounded`).
       label: z.string().min(1).max(60),
       kickOff: z.string(),
       opponent: z.string(),
       // Host-kept file ("image"/"video"/"file"); appLinkField() another app
       // (its records: graview-linked-records); phoneField(), placeField(),
       // timeField() (a time of day, "15:00", no day and no zone).
       crest: imageField().optional(),
     }),
     plural: "Fixtures",
     description: "A match, and the team you intend to put out for it.",
     edges: {
       // One edge, two readings: the fixture's page says who is in the
       // team; the player's page says which fixtures they are picked for.
       // Kinds sharing an edge name word their own end.
       "picked-for": {
         to: ["player"],
         description: "who is in the team",
         inverse: "the fixtures they are picked for",
       },
     },
     // Its time (`who`: its author): lists, glances, timelines read it.
     fieldRoles: { when: "kickOff" },
   });
   ```

   **In a document** (`app.json`, `"format": "graview-document"`) it is
   `kinds.fixture`: `{ "label": "{name}", "fields": { "name": { "type":
   "string", "required": true } }, "edges": { "pickedFor": { "to":
   ["player"] } } }`. Kinds are kebab-case (`tool-note`), fields and
   relations camelCase (`pickedFor`). A choice that takes several of its
   options at once is `{ "type": "enum", "multiple": true, "options": [...] }`
   (`z.array(z.enum([...]))`): checkboxes in forms, filtered by one option.
   **The type is the control.** A record draws and changes each field by
   its type: a boolean is a switch, a date says its weekday and how far
   off it is, an enum of up to four short options is those options side
   by side (more, a menu), and a relation is a row of chips — one held
   alone (`cardinality: "one"`, or set by an act that also severs it) a
   chip with its own picker. A `"yes"`/`"no"` string is a text box. A
   blank the seat's act writes says how to fill it ("Pick a day"); one
   nothing writes stays unsaid.
   Every key, lens and block is in
   `node_modules/@graview/core/dist/document.schema.json` (its `$schema`).

3. **Add it to `createSchema([...])`.** An edge pointing at a kind that is not
   in that array is a *typecheck* failure, not a runtime one — `createSchema`'s
   `ValidateEdgeTargets` sees it.

4. **Say what a node of it is called.** `label` defaults to a `label` field and
   then to the id. An id in the interface is a bug you shipped, not a
   placeholder. And say what ONE of the kind is called where its id does not:
   `noun: "staff member"` on a kind called `staff`, or every sentence about
   one reads "Change the staff".

5. **Give it verbs.** A kind no mutation names as a subject can have nothing
   done to it, and the strip says so. Unless you meant that, add a mutation
   whose `subject.kinds` includes it (the rule shape: `graview-invariant`).
   In a document an act's `args` says what its effects do not: a field's
   shape, or, for a record an effect links, no type — `"args": { "to":
   { "required": false } }` with `{ "connect": "broughtBy", "from":
   "$new", "to": "$to" }` is a picker that may be left empty; left empty,
   the record is made and the link skipped. An act that `creates` a kind
   (and has no `on`) also takes each of its to-one relations, optional,
   by the relation's name: `add-vendor` with `"category": "<id>"` makes
   the vendor and links it in one change and one undo, judged as that
   relation's connect act. Every settable field no act
   writes is changed by a derived `edit-<kind>`; `writes`, `fixed`, the id
   a caller names and the far end's reading are `examples/acts.md`.

## Worked examples

`apps/todo/src/domain/schema.ts` (a `rule` kind whose `spec` makes rules
data; `fieldRoles` for the timeline); `apps/seedbed/src/domain/schema.ts` (a
`lifecycle`: the past is a horizon, not a delete).

## The declarations that keep paying

- **`creates`** on the act that adds this kind, so the empty kind card
  offers "Add a fixture" and a blank graph onboards itself from the root
  of the chain (`examples/acts.md`).
- **`unique`** when no two records may share a value: `unique: { code:
  true }` on the kind (`"unique": true` on a document's field) compares text
  as a name does, so "Acme" and "acme" are one and "A-01" and "A-1" two;
  `{ asWritten: true }` compares it exactly. An act that would make a second
  is refused; records that shared it before are a `unique-shared` finding.
  It is held across the app, so a refusal tells the writer the value is
  taken. Where a seat that sees only some records may write it, say where:
  `{ within: "app" }` for an id, a number, a slug or a username; `{ within:
  "team" }`, one of the kind's relations, for a per-team or per-project
  key, held among the records linked to the same team whoever writes it;
  `{ within: "sight" }` only for a per-person or per-team label. "sight" is a label,
  not a key: when someone writes it, no record they see holds it. Records
  they can't see may, a seat that sees more will see duplicates, and
  nothing reports them. Don't use it for anything looked up, linked or
  imported by this value (`graview-sight/examples/unique-and-sight.md`).
- **`display.page`** when a record should not read in declared order:
  `page: { fields: ["subject", "draft"], groups: [{ title: "Schedule",
  fields: ["due"] }] }` puts those first, the rest under "Details" (or in
  your own group called that), a document's `kinds.<kind>.page`;
  `{ op: "set-page-fields" }`. `lead: ["waitingFor"]` puts what a record
  asks of its reader above everything, only where it is set; don't put
  such a field in `fields`, where an unset one is an empty prompt on every
  record. Empty fields sit behind "More fields" for whoever may fill
  them, and a computed 0 is no row unless the page names it. A string
  allowed past 500 characters (`.max(5000)`, a `text`) is prose: full
  width, paragraphs and lists kept, edited in a text area.
- **`lifecycle`** when members expire — `{ field: "status", retired:
  ["played"] }` or `{ field: "until", retired: "date" }`. Every count then
  aggregates over the horizon ("4, +12 past") instead of drowning, and
  `graview check` refuses a lifecycle reading a missing field.
- **A figure**, line art of the THING at the city's three-quarter angle — a
  person, a plot of ground, a gutter — drawn wherever the kind is drawn.
  Nine ship; any domain that is not an abstract tracker runs out of them at
  once, so draw the rest: `graview figure ./dist/domain/app.js --kind gutter
  --from "a gutter along a roof edge"` prints the brief (the rules, the
  angle, a shipped figure as the style), and `--judge <file>` reads the
  answer back, holds it to the rules `graview check` holds a figure to, and
  prints the line to paste. Then look at it at twenty pixels, which is the
  size a chip gives it.
- **A declared hue** in the brand (`accents: { fixture: 210 }`) for a chosen
  color, not a stable hash: every chip dot, roof and focus tag follows.
- **What it follows**, when its records copy another kind's (an event of
  its plan item): `"derives": { "from": "plan-item", "via": "source",
  "set": { "title": { "expr": "name" } } }`. The store keeps each linked
  record in step in the same change as either side's edit: a field set
  from a source field as it is goes back, one worked out otherwise is
  flagged in `store.findings()`, and archiving the source archives it.
- **`cites`** on a value somebody looked up (a population, a quote): the
  field or relation of the kind that holds its citation, `"population":
  { "type": "integer", "cites": "source" }` (in code,
  `markCites(z.number(), "source")`). The check refuses one naming nothing
  (`field-cites`), and warns of each record in `--seed` or a template's
  seed with the value and no citation (`field-uncited`); `dream` reports
  them as `uncited` and says them; a declared view flags one with
  `uncited('population')`, a worker view with `graview.cite`.

## Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
npx graview check --document app.json   # a document
```

Report **the actual output**, including warnings. What it catches here:

- `edge-target-undeclared` — an edge to a kind nobody declared
- `edge-without-inverse` — a relation with words for one of its two readings
- `field-role-missing-field`, `field-role-ill-typed` — a role naming no field;
  a `when` no date, a `who` no name
- `required-invariant-unregistered` — `requiresInvariant` naming no rule
- `mutation-untitled` / `mutation-undescribed` — a verb nobody can read

## What the check cannot see

Say so rather than implying otherwise:

- Whether the kind is a *kind* at all, or should have been a field on an
  existing one. The test: does anything point AT it, and does it have a life of
  its own? A color is a field. A fixture is a kind.
- Whether the default views read well, and the plural in a sentence ("3
  Fixtures", never "3 Person"). Run the app and look.
