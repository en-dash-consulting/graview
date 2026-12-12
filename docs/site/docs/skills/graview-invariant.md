# graview-invariant

`graview-invariant` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Write a Graview invariant that judges the graph and NAMES the mutations that would repair it, in the rule language a computed field, an act's condition and a view's when share, then verify it with graview check and by making it actually fire.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Write a rule that names its own repairs

An invariant is not a validator. A validator says no; an invariant says what is wrong, which nodes are implicated, and **which mutations would fix it** — and that last part is the seam the whole affordance system rides on. A repair naming a mutation is why selecting an out-of-balance set of duties surfaces "rebalance" without anyone writing a rule to produce that suggestion.

### Do this

1. **Scope it to a kind, or to the graph.** `scope: { kind: "session" }` runs it once per session; `scope: "graph"` runs it once. Use `match` to narrow further — the worked examples scope to a `rule` kind and match on the rule node's own `spec.type`, so the rules a domain enforces are *data* rather than code, and a coach can be told which rule fired by name.

1. **Declare `repairs` statically.** The array of mutation names this rule may propose. `graview check` verifies every one exists, so a repair pointing at a renamed mutation is a build failure rather than a surprise the first time the rule fires.

1. **Return violations that carry their implications.**

```ts export const sessionFits = defineInvariant("session-fits", { scope: { kind: "rule", match: (node) => node.spec.type === "session-fits" }, repairs: ["cut-drill"], evaluate({ graph, subject }) { // ... find the session and its drills ... if (planned <= budget) return []; return [{ invariant: "session-fits", subjectId: subject.id, label: subject.label, // In the app's own words. This is shown in the strip verbatim. message: `${session.label} plans ${planned} minutes into ${budget} — ${planned - budget} over`, // Every node this is ABOUT. Views light these wherever they are // drawn, and selecting the rule lights them — which is the only // reason selecting a rule changes the picture at all. nodeIds: [session.id, ...drills.map((d) => d.id)], repairs: drills.map((drill) => ({ mutation: "cut-drill", args: { sessionId: session.id, drillId: drill.id }, label: `Cut "${drill.label}" — ${drill.minutes} minutes back`, })), }]; }, }); ```

1. **Keep `evaluate` pure.** Same graph and context in, same violations out. No clock, no random source, no DOM. That purity is what lets the whole tier run headlessly, and what lets `preview` say what a change *would* break before it happens. A rule about the day ("overdue") reads its `today` argument (absent, the date in `brand.timeZone`, else UTC's) and says `readsTheClock: true`. It is judged again when the day turns only if the store is ticked: `@graview/ship`'s `openStore` and `openRemote` tick at each midnight, the app's (`brand.timeZone`) else UTC's; a host that keeps a store another way calls `store.tick(now)` once a day, which answers what `appeared` and `cleared`. `graview check` notes each such rule (`rules-read-the-clock`).

1. **Fill in `missing` for a repair that cannot be complete.** A repair still needing an argument lists it, and the framework offers real candidates for it — the interface never wires up a picker per mutation.

### A rule said in words

When what must hold is a sentence about the graph, say it in the rule language instead of a function — `expressionRule` from `@graview/core/document` makes the invariant, and the studio and a document can read it:

```ts
export const pricedPackages = expressionRule("priced-packages", {
  over: "package",
  require: "net > 0",
  says: "{name} costs nothing after the discount",
  repairs: ["edit-package"],
});
```

Each repair is handed the record the rule judged, so it must be an act ON that kind: a rule over `task` repaired by an act on `module` could only refuse, and `graview check` says `repair-wrong-kind` (a function rule names its repairs' arguments itself, so it may act elsewhere).

In a document (`app.json`, a graview-document) the same rule is `rules.priced-packages`: `{ "over": "package", "require": "net > 0", "says": "…", "repairs": [{ "act": "edit-package" }] }`; `graview check --document app.json` says each finding at its JSON path (`rules.priced-packages.repairs.0`).

A document's repair may also be an act from the OTHER end of the rule's relation. A rule over `finding` requiring `exists(in('resolves'))` is repaired by `resolve-finding`, declared `on: "initiative"`, `connects: "resolves"`, `fromTheOtherEnd: "Name the work that fixes it"`: the rule hands it the finding as the far end (`to`), labels the repair with those words, and leaves the initiative for the person to choose (`missing: ["id"]`), as the finding's own page offers it. Without `fromTheOtherEnd`, or without a relation between the two kinds, it is still `repair-wrong-kind`.

A rule in the rule language is drawn as its shape, in the declaration's labels: "◆ Scenario margin ≥ target margin, when plan's price > $0", and broken, with the record's values: "A club on Team — margin 44% < target margin 50%". Its title is a second line under that, so keep it short ("Margin above target") or leave it out; "A scenario keeps the target margin" only says the shape again, less clearly. Label a field that reads badly when spoken (`display.labels`) rather than writing round it.

What `require` may say — fields and hops, counts and sums, sets, words and dates, `fact('name')`, and what `graview check` refuses in it — is `examples/rule-language.md`.

### A rule that covers every record

"Every candidate has a stance on every issue", counted in the rule language, is `rule-cost`. Declare it as coverage instead:

```json
"stance-on-every-issue": {
  "over": "candidate",
  "covers": { "every": "issue", "through": "stances", "via": "issue" },
  "says": "{candidate} has no stance on {issue}"
}
```

`covers` replaces `require`: each `over` record must reach every live `every` record `through` a relation (then `via` one more). The store judges it in one pass over the links; each missing pair is one problem, and `says` names either record by its kind. `rule-covers-relation` refuses a walk that does not get there; `coverageRule` is the TypeScript twin.

A repair can be one declared act that makes the whole change — links it replaces, values it sets, the records at the other end — and previews and undoes as one: `graview-node-kind/examples/acts.md`.

### The horizon

A scoped invariant judges only CURRENT subjects — nodes retired under their kind's declared `lifecycle` are skipped, because a rule about last term's agreement is noise, not a violation. An invariant that genuinely audits history says so with `judgesPast: true`.

So a rule about the past and the present — "nothing closed may still depend on something open" — is written from the side that is still current: the subject is the OPEN thing, the violation names what closed against it, and the repair acts on the subject, because that is the node a person can still act on. Judging the closed one would put the violation behind the horizon and the repair on a thing that has already left the picture.

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

The checker catches `repair-unknown-mutation`, `repair-wrong-kind`, `invariant-scope-undeclared` and `required-invariant-unregistered`. Report the real output, warnings included.

**And make it fire.** A rule that never returns a violation passes every check and does nothing. Write a test that builds a graph which breaks it:

```ts
it("catches an over-long session and offers a way back", () => {
  const store = createStore({ snapshot: overbooked });
  const violation = store.violations().find((v) => v.invariant === "session-fits")!;
  expect(violation.nodeIds).toContain("s-tue");
  // And the repair actually resolves it, which is the claim that matters.
  const repair = violation.repairs[0]!;
  store.apply({ name: repair.mutation, args: repair.args! });
  expect(store.violations().some((v) => v.invariant === "session-fits")).toBe(false);
});
```

### What the check cannot see

Say so rather than implying otherwise:

- Whether the message reads as something a person would say.
- Whether `nodeIds` names everything the rule is genuinely about. Too few and the picture does not change when you select the rule; too many and it lights the whole screen.
- Whether the repair is one a person would actually want. A technically resolving repair nobody would choose is worse than no repair at all.

### Say it in the rule language

One small language is read wherever a declaration says something about the graph: a rule's `require` (`graview-invariant`), a kind's or the graph's `computed` (`graview-view-specs/examples/computed-values.md`), what an act `sets` and when it is `allowedWhen` (`graview-node-kind/examples/acts.md`), and a view block's `when`. It is data, so the studio, a document, an agent and the checker all read the same text, and it says nothing a seat may not see: every step reads only what that seat is served.

#### Do this

1. **Read a record.** Fields and one-edge hops by name: `net > 0`, `owner.name`. `out('edge')` and `in('edge')` are the records an edge reaches from this one and the records that reach it; `all('kind')` is every record of a kind; `S where cond` narrows a set, a member's own field coming first inside it. `$subject` is the record itself, even inside `where`; `$arg` an act's arguments.

1. **Count and add.** `count`, `exists`, `every`/`some(S, cond)`; `sum`/`min`/`max(S, expr)` with an expression per member (`sum(out('includes'), list * units)`); `sort(S, key, 'asc'|'desc')` (a list key sorts by its first value, then its next), `first(S)` for one record, `either(a, b)` for the first that is something; `if(cond, a, b)`, which works out only the branch it takes; `round(x, places)`; `present`, `len`.

1. **Walk from a set.** `out(S, 'edge')` and `in(S, 'edge')` walk from every member of a set and give each record reached once; sets meet with `&`, join with `|` and part with `-`. LifeLogics' coverage is one figure, `count(out(out('includes'), 'answers') & out(client, 'needs'))`, each step read from what the seat may see. (Inside a template's braces, a `|` within brackets joins; the last bar outside them is the formatter's.)

1. **Say words and moments.** `concat(name, ' · ', place)`; `format(start, 'EEE d MMM · h:mm a')` by a closed pattern (`EEE`, `EEEE`, `d`, `MMM`, `MMMM`, `yyyy`, `h:mm a`, `HH:mm`, quoted words) in `brand.locale` on `brand.timeZone`; `datetime(due, '09:30')` (or `at`); `addMinutes`; `weekday` (`mon`…`sun`); `startOfWeek`; `today()` and `now()`, in the app's zone; `uncited('f')` for a value that says `cites` and has no citation (`graview-node-kind`).

1. **Say a fact once.** A kind's `computed` fields read like stored ones, and `fact('name')` reads a fact of the whole graph — a document's top-level `computed`, like `"mapProposed": "every(all('area'), proposed)"` — so a rule over the graph, a block and a face's own screen say it once (`factValues` from `@graview/core/blocks`; `describe_place` on the home lists them).

1. **Keep it cheap.** Every evaluation has a step budget: an expression that reads too much is `over-budget`, never a hang. A rule that looks at every record of one kind for every record of another grows with the app squared: walk a relation with `out()` and `in()` instead of `all()`, and for "every candidate has a stance on every issue" declare coverage (`covers`, in `graview-invariant`).

#### Worked examples

- `packages/core/tests/document/fixtures/lifelogics.gdd.json` — the coverage figure, computed fields walking sets
- `packages/core/tests/document/fixtures/proposal.gdd.json` — computed values and rules over a proposal's records

#### Then find out whether it worked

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

#### What the check cannot see

- Whether the expression says what you meant. A typed expression can still count the wrong relation; only records that should differ prove it.
- Whether what it reads is what the seat should be told. It reads only what the seat may see, so to a seat kept from a record it is as if that record were not there: test it as the seat that will read it.

*From `examples/rule-language.md`.*

---

Write a Graview invariant that judges the graph and NAMES the mutations that would repair it, in the rule language a computed field, an act's condition and a view's when share, then verify it with graview check and by making it actually fire.

The page: https://graview.dev/docs/skills/graview-invariant.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
