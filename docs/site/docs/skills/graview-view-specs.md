# graview-view-specs

`graview-view-specs` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Say how a Graview kind's card, row and page read, as data — blocks from a closed set bound by {field} templates and rule-language conditions, headlines, figures and lists of related records — and the values worked out from others (computed) that they show, verified by graview check and the page rather than by assuming the spec drew.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## A kind's views, as data

A kind declared is drawn already: a card, a row, a page. When that default is wrong but a component would be too much, say the card, the row and the page as data. Nothing in a spec runs, so a chat can write one as safely as a person, and every face draws the same words from it. The kind itself — fields, edges, label, roles — is `graview-node-kind`.

### Do this

1. **Say the card, the row and the page** in `defineApp({ viewSpecs })` — blocks from a closed set, bound by `{field}` templates and rule-language conditions:

```ts viewSpecs: { fixture: { card: [{ title: "{name}" }, { badge: "{status}", tone: { expr: "if(status == 'fitted', 'good', 'neutral')" } }, { field: "cost", as: "money" }], row: [{ title: "{name}" }, { badge: "{status}" }], page: [{ progress: { value: "done", max: "total" }, label: "Fitted" }], } } ```

In a document the same is the top-level `views.<kind>`, and the edit is `{ "op": "set-view", "kind": "fixture", "slot": "card", "blocks": [...] }` (`null` gives the default back).

`card` is drawn beside the focus and on the home's gallery, `row` as the one line a member is among many (a focused group, the list page), and `page` above the default record. Tones are `good`, `warn`, `bad`, `neutral` and `accent`, the theme's own. A card shows three lines of a `text` block and a row one; `{ text: "{awards}", lines: 6 }` shows six, `lines: 0` the text whole (`view-lines` refuses past 12). `mono: true` sets a text or a field in the brand's mono face (a path, a version), shown whole whatever `lines` says. In an `as: "row"` list of one kind on the home or a blocks place, wide enough, a row's top-level blocks are columns every row shares, a figure on the right and the field's name said only to a screen reader unless the block writes `label`; a kind's own list page and the scene draw the row as a line. Nothing in a spec runs: no CSS, no markup, and the only link drawn is an http(s) `url` field's own value, or a listed record. The scaffold's `views()` draws them (`registerViewSpecs`); so does the embed, by itself.

A row is a link to its record, so it is always named: one whose blocks show no `title`, no `headline` and no words holding the record's whole name (`{severity} · {status}` alone) is drawn with the name first, and `describe_place` says it so. Lead with `{ "title": "{name}" }` to choose how the name reads.

A kind that also has a worker view of one record draws, on its record page, the view, then the `page` blocks, then the facts they did not say. A view whose manifest says `replaces: "page"` is the whole page: the `page` blocks are never drawn, and `describePlace`, told the host's views, says so as a problem (`shadowedPageSlots`, `@graview/core/describe`). Draw what they said in the view, or leave `replaces` out.

1. **Say more with three blocks** (FR-81, FR-82): `{ headline: "{count(out('includes'))} offers" }`; `{ figure: "net", as: "money", label: "{name}, net" }` (`number`, `money`, `percent`; the label is a template; `figure: true` is still the picture); and

```ts { list: "out('includes')", as: "row", sort: { by: "net", direction: "desc" }, limit: 5, group: { by: "type", headings: { pain: "What hurts" } }, empty: "None yet." } ```

— records by a walk or `all('kind')`, each drawn by its own card or row and a link; `direction: "choices"` is a choice's declared order. Lists show only what the seat sees, and nest three deep, then say names. The same blocks write the home (`views.home`) and a blocks place (`graview-shipped-lens`).

1. **Give a block a name a face can claim.** Any block may say `key: "fixtures"` (unsaid, its sort and place: `list.2`): the name a face claims it by (`BlockSlots`, see `graview-pages`), never its words.

1. **Work a value out; never store it.** A value that follows from others is declared once as `computed`, in the rule language, and every template, view spec, rule, sum and sort reads it like a field (`{ field: "net", as: "money" }`): `examples/computed-values.md`. A card flags a value nothing cites (a field that says `cites`, graview-node-kind) with `when: "uncited('population')"`, or `uncited()` for any of the record's cited fields.

1. **Say counts and times in words.** Templates say counts in words: `{n | words}` ("three"), `{n | plural: 'offer'}` ("offers"), `{out('includes') | and}` ("A, B and C"), `{n | words | capital}` ("Three"), `{at | time}` ("10:47 AM"). A field's label, a group's heading and what an empty list says are words, not templates: braces there would be drawn as typed, and `view-braces` warns of them. A `describe` or `label` written in code is not a template either: say the value in code (`momentAsRead(node.startsAt)`), and `describe-template-in-code` warns of `{field}` returned there.

1. **Say when a record changed from what it keeps.** Every record holds `createdAt`, `createdBy`, `updatedAt` and `updatedBy`, written by every change that touches it (a field, a file, a link at either end, an import, tidying, an undo) and by no act. Read them as fields: `"Changed {updatedAt | relative}, on {updatedAt | date}"` (in the app's `brand.timeZone`), `when: "present(updatedAt)"`, a computed `format(updatedAt, 'MMM d')`. `…By` is who acted, said as their record where the seat is bound to one, as an act's `$me` names them. They are kept as each seat may see them: a seat from whom a sight keeps anything is told none, so a view says "—" there, and a rule or act in the rule language that read them is not judged for it (an invariant written in TypeScript reads what its code reads). Declare no field of those names: `touched-field-taken` refuses one, and a hand-kept "last touched" date misses links and imports.

### When a person makes a page better

A right-click anywhere on a page the app draws by itself — a row, the heading, a record's page, the home — offers Better UI to a seat that may change the app. It tries the spec first: a draft of the spec's own edits only (set-view, set-glance, set-page-fields, arrange-pages' sort, group and filters, set-label, set-format), compiled by the checker and drawn on that page before anyone keeps it. A list groups only by a choice or a yes-or-no field. What the spec cannot say, or a page your own design draws without reading the spec, is offered as a new design (a worker view), judged against the page before it is shown; `?drawn=built-in` still reaches the page the app draws. A host lends `composeChange`, `onProposeChange` and `onDraftChange` for the first and `KeptViews.fork` for the second (`checkViewForkHost` checks it). The host says what Better UI does with `ai.betterUi`: `"inline"` (unsaid) is all of the above; `"prompt"` makes its panel a prompt naming the page and the part, to copy into the person's own AI, no model asked and none needed; `"off"` takes the button away. The part is outlined only while Better UI is hovered or focused.

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
npx graview check --document app.json   # a document
```

Report **the actual output**, including warnings. What it catches here:

- `view-field`, `view-name`, `view-tone` — a view spec naming a field the kind lacks, or a tone outside the kit; `view-key` — two blocks under one key; `view-template`, `view-expression` — a template or a condition it cannot read; `view-depth` — lists nested past three
- `view-whole-text` — a card or row putting a long `text` field whole in a text block, unless it says `lines` (`graview-lists` says how a card shows its start)
- `view-headline-long` — a headline bound to a long `text`, Markdown or long string field whole, which a focus card drew at display size: say it in a `text` block, or head it with `{call|excerpt: 60}` (a headline past about 90 characters is drawn a step smaller and clamped to four lines)
- what a computed value is found wanting by (`computed-cycle`, …) is `examples/computed-values.md`'s

Then look: `graview describe <entry> --place <slug>` says each record's card and row as the page draws them, and the page itself shows the blocks in both schemes. Open it as a seat that may not see a listed record: the list is shorter, and the computed value is worked out without it.

### What the check cannot see

- Whether the card says what a person glancing at it needs. The check holds a spec to the vocabulary; only reading the cards on a full list says whether they are the right few facts.
- Whether a list shows the records a person means. The check proves the walk reads; open the page as two seats and count.

### A value worked out, never stored

A value that follows from others — what a package costs after the client's discount, the hours a week holds, a shift's title — is declared once and worked out wherever it is read. **Never store it and keep it in step by hand**: a stored copy is wrong the moment one of its inputs changes through a path you did not think of (an import, a link made from the other end, an undo). The kind itself is `graview-node-kind`; how its cards and pages show the value is `graview-view-specs`.

#### Do this

1. **Name it and say it in the rule language**, on the kind:

```ts computed: { net: { expr: "sum(out('includes'), list * units) * (100 - either(first(all('party') where role == 'client').discount, 0)) / 100", label: "After the discount" }, } ```

In a document the same is the kind's `computed`, changed with `set-computed`. A document's top-level `computed` holds facts of the whole graph, read as `fact('name')`.

1. **Read it like a field.** Every template, view spec, rule, sum and sort reads `net` as it reads a stored field (`{ field: "net", as: "money" }`, `sort(all('package'), [standing, net], 'desc')`). No act or edit form offers it, and an act that sets one is refused (`computed-written`). A worker view finds it on the record (`node.net`), never sums it again.

1. **Say how it reads.** `{ expr, format: "percent" }` (or `"money"`, `"duration"`, a `unit`; `set-format` sets it) says it so on its page, cards and CSV; `round(x, 3)` rounds. `hidden: true` keeps a helper off its page, cards and CSV while lists, lenses, rules and views still sort and read by it.

1. **Words and moments, not only numbers.** A computed value may be words or a moment: `heading: "concat(name, ' · ', format(day, 'EEE d MMM'))"` and `startsAt: "datetime(day, '09:30')"` build a title and a start time (with `addMinutes`, `weekday`, `startOfWeek` beside them), said in the app's `brand.locale` on its `brand.timeZone` — `graview-invariant` has the pattern pieces and what `graview check` refuses.

#### Who it is worked out for, and what it costs

It is worked out over the graph the reader holds, so a seat is served one from what it may see — a hidden record is left out of the sum, not leaked through it — and it reads the same on a row as on the page: a card's smaller budget holds only walks its template writes itself, and `count(in('inGenre'))` is read from the links whatever their number.

A glance may name one (`set-glance` takes it, not one kept `hidden`). A kind works out at most 60. A `label` or `describe` may use only one worked out from the record alone, since no graph is in hand there.

#### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
npx graview check --document app.json   # a document
```

Report **the actual output**, including warnings. What it catches here:

- `computed-cycle` — values worked out from each other in a circle
- `computed-clash` — a computed name that is already a field or relation
- `computed-cost` — work that grows with the cube of the graph (an error), or reads every record of one kind for each of another (a warning): walk a relation with `out()`/`in()` instead of sweeping with `all()`
- `computed-written` — an act that sets a computed value

Then work one record out by hand and compare it with its page. Open it as a seat that may not see one of the records it sums: the value is worked out without it.

#### What the check cannot see

Whether a computed value is the RIGHT sum. The check proves it terminates, is named apart and is affordable; it cannot know the discount applies after the units, or that a canceled item should not count. Work one record out by hand, including an edge case — no client, a zero, an empty list — and compare.

*From `examples/computed-values.md`.*

---

Say how a Graview kind's card, row and page read, as data — blocks from a closed set bound by {field} templates and rule-language conditions, headlines, figures and lists of related records — and the values worked out from others (computed) that they show, verified by graview check and the page rather than by assuming the spec drew.

The page: https://graview.dev/docs/skills/graview-view-specs.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
