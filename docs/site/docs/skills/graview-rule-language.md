# graview-rule-language

`graview-rule-language` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Write a value or a condition in Graview's rule language — fields and hops, counts and sums over related records, sets that meet and join, words and dates in the app's locale — for a rule's require, a computed field, an act's sets or condition, or a view's when, and let graview check type it rather than finding out on a page.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Say it in the rule language

One small language is read wherever a declaration says something about the graph: a rule's `require` (`graview-invariant`), a kind's or the graph's `computed` (`graview-computed-values`), what an act `sets` and when it is `allowedWhen` (`graview-acts`), and a view block's `when`. It is data, so the studio, a document, an agent and the checker all read the same text, and it says nothing a seat may not see: every step reads only what that seat is served.

### Do this

1. **Read a record.** Fields and one-edge hops by name: `net > 0`, `owner.name`. `out('edge')` and `in('edge')` are the records an edge reaches from this one and the records that reach it; `all('kind')` is every record of a kind; `S where cond` narrows a set, a member's own field coming first inside it. `$subject` is the record itself, even inside `where`; `$arg` an act's arguments.

1. **Count and add.** `count`, `exists`, `every`/`some(S, cond)`; `sum`/`min`/`max(S, expr)` with an expression per member (`sum(out('includes'), list * units)`); `sort(S, key, 'asc'|'desc')` (a list key sorts by its first value, then its next), `first(S)` for one record, `either(a, b)` for the first that is something; `if(cond, a, b)`, which works out only the branch it takes; `round(x, places)`; `present`, `len`.

1. **Walk from a set.** `out(S, 'edge')` and `in(S, 'edge')` walk from every member of a set and give each record reached once; sets meet with `&`, join with `|` and part with `-`. LifeLogics' coverage is one figure, `count(out(out('includes'), 'answers') & out(client, 'needs'))`, each step read from what the seat may see. (Inside a template's braces, a `|` within brackets joins; the last bar outside them is the formatter's.)

1. **Say words and moments.** `concat(name, ' · ', place)`; `format(start, 'EEE d MMM · h:mm a')` by a closed pattern (`EEE`, `EEEE`, `d`, `MMM`, `MMMM`, `yyyy`, `h:mm a`, `HH:mm`, quoted words) in `brand.locale` on `brand.timeZone`; `datetime(due, '09:30')` (or `at`); `addMinutes`; `weekday` (`mon`…`sun`); `startOfWeek`; `today()` and `now()`, in the app's zone; `uncited('f')` for a value that says `cites` and has no citation (`graview-node-kind`).

1. **Say a fact once.** A kind's `computed` fields read like stored ones, and `fact('name')` reads a fact of the whole graph — a document's top-level `computed`, like `"mapProposed": "every(all('area'), proposed)"` — so a rule over the graph, a block and a face's own screen say it once (`factValues` from `@graview/core/blocks`; `describe_place` on the home lists them).

1. **Keep it cheap.** Every evaluation has a step budget: an expression that reads too much is `over-budget`, never a hang. A rule that looks at every record of one kind for every record of another grows with the app squared: walk a relation with `out()` and `in()` instead of `all()`, and for "every candidate has a stance on every issue" declare coverage (`covers`, in `graview-invariant`).

### Worked examples

- `packages/core/tests/document/fixtures/lifelogics.gdd.json` — the coverage figure, computed fields walking sets
- `packages/core/tests/document/fixtures/proposal.gdd.json` — computed values and rules over a proposal's records

### Then find out whether it worked

```sh
npx graview check --document app.json
pnpm build && npx graview check ./dist/domain/app.js
```

The checker parses and types every expression where it stands, and says each finding at its JSON path. What it catches here:

- `expr-type` — a value of the wrong type for what reads it: a date function handed words, a sum over something that is not a number
- `format-pattern` — a pattern piece the closed list lacks, or a time of day asked of a date that has none
- `rule-cost` — a rule that looks at every record of a kind for every record it is over
- `rules-read-the-clock` — a note for each rule that reads the day, judged again only when the store is ticked

**And evaluate it on records.** Seed two records the expression should tell apart, and read the value where it is shown: `graview describe

--document app.json --place home --seed seed.json` lists a computed fact, and a rule that should break shows in `store.violations()`.

### What the check cannot see

- Whether the expression says what you meant. A typed expression can still count the wrong relation; only records that should differ prove it.
- Whether what it reads is what the seat should be told. It reads only what the seat may see, so to a seat kept from a record it is as if that record were not there: test it as the seat that will read it.

---

Write a value or a condition in Graview's rule language — fields and hops, counts and sums over related records, sets that meet and join, words and dates in the app's locale — for a rule's require, a computed field, an act's sets or condition, or a view's when, and let graview check type it rather than finding out on a page.

The page: https://graview.dev/docs/skills/graview-rule-language.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
