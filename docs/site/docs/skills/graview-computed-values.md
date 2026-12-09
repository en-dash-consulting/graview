# graview-computed-values

`graview-computed-values` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Declare a value a Graview kind works out from others — a total, a net after a discount, a title or a start time built from a day — once, in the rule language, so every card, page, list, rule, sort and CSV reads it like a field and no person or act keeps it in step by hand; verified by graview check and by working one record out by hand rather than by assuming the sum is right.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## A value worked out, never stored

A value that follows from others — what a package costs after the client's discount, the hours a week holds, a shift's title — is declared once and worked out wherever it is read. **Never store it and keep it in step by hand**: a stored copy is wrong the moment one of its inputs changes through a path you did not think of (an import, a link made from the other end, an undo). The kind itself is `graview-node-kind`; how its cards and pages show the value is `graview-view-specs`.

### Do this

1. **Name it and say it in the rule language**, on the kind:

```ts computed: { net: { expr: "sum(out('includes'), list * units) * (100 - either(first(all('party') where role == 'client').discount, 0)) / 100", label: "After the discount" }, } ```

In a document the same is the kind's `computed`, changed with `set-computed`. A document's top-level `computed` holds facts of the whole graph, read as `fact('name')`.

1. **Read it like a field.** Every template, view spec, rule, sum and sort reads `net` as it reads a stored field (`{ field: "net", as: "money" }`, `sort(all('package'), [standing, net], 'desc')`). No act or edit form offers it, and an act that sets one is refused (`computed-written`). A worker view finds it on the record (`node.net`), never sums it again.

1. **Say how it reads.** `{ expr, format: "percent" }` (or `"money"`, `"duration"`, a `unit`; `set-format` sets it) says it so on its page, cards and CSV; `round(x, 3)` rounds. `hidden: true` keeps a helper off its page, cards and CSV while lists, lenses, rules and views still sort and read by it.

1. **Words and moments, not only numbers.** A computed value may be words or a moment: `heading: "concat(name, ' · ', format(day, 'EEE d MMM'))"` and `startsAt: "datetime(day, '09:30')"` build a title and a start time (with `addMinutes`, `weekday`, `startOfWeek` beside them), said in the app's `brand.locale` on its `brand.timeZone` — `graview-invariant` has the pattern pieces and what `graview check` refuses.

### Who it is worked out for, and what it costs

It is worked out over the graph the reader holds, so a seat is served one from what it may see — a hidden record is left out of the sum, not leaked through it — and it reads the same on a row as on the page: a card's smaller budget holds only walks its template writes itself, and `count(in('inGenre'))` is read from the links whatever their number.

A glance may name one (`set-glance` takes it, not one kept `hidden`). A kind works out at most 60. A `label` or `describe` may use only one worked out from the record alone, since no graph is in hand there.

### Then find out whether it worked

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

### What the check cannot see

Whether a computed value is the RIGHT sum. The check proves it terminates, is named apart and is affordable; it cannot know the discount applies after the units, or that a canceled item should not count. Work one record out by hand, including an edge case — no client, a zero, an empty list — and compare.

---

Declare a value a Graview kind works out from others — a total, a net after a discount, a title or a start time built from a day — once, in the rule language, so every card, page, list, rule, sort and CSV reads it like a field and no person or act keeps it in step by hand; verified by graview check and by working one record out by hand rather than by assuming the sum is right.

The page: https://graview.dev/docs/skills/graview-computed-values.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
