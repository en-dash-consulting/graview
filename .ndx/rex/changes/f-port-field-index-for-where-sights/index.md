---
id: "33beda32-427f-442e-9960-9e2165a9acc1"
type: "change"
title: "The port leads a seat whose sight is a where with the field index, and counts via seats from kept counts"
slug: "f-port-field-index-for-where-sights"
intent: "From HQ feature:f-port-field-index-for-where-sights, the third slice of 0.4.0's larger apps (docs/larger-apps.md, D3, D10 and D11), after the tracer bullet (f-tracer-bullet-one-kind-at-a-million) and name keys and link order (f-port-name-keys-and-link-order). A seat whose sight is a `where` read the whole kind, each record judged, under the budget, and its count said at least n once the kind outgrew the budget; a `via`-only seat, or one with two records of its own, was counted by reading its links under the budget. This slice leads a `where` with F, counts it from F's counts, and counts those seats from kept counts where that is sound."
acceptanceCriteria:
  - "Every field a sight's `where` tests with `is` is indexed (F) on the kinds the sight names, keyed by the fold and then the text as written, with a count per value, kept for live records as they are added, changed, set aside, change kind or are taken out; the choice of what is kept and how text is keyed is made in one place (`field-index.ts`)"
  - "A seat whose every sight of a kind carries a `where` F can lead reads its page from the entries of the values it may see, merged in rank order, each record judged by its whole sight; its count is F's counts less what is withheld where each sight is one `where` test on one field, else read under the budget"
  - "A `where` F cannot lead falls back as before, saying `partly` and `exact: false` where the budget cuts it"
  - "A seat whose sight is `via` one relation is counted from a kept count per relation; a seat with two records of its own is counted from kept counts where at most one of them reaches the kind, and read under the budget otherwise"
  - "A count, a page or a window never tells a seat of a record it may not see: the oracle holds for every seat, the large app gains a `where`-sighted seat of the tracer kind, and edge rows that fail on the code before hold the new behavior"
  - "Measured at 1,000,000 tasks by scripts/tracer-bullet.mjs with the `where` seat: list page p95 first and next, rows read, count exactness, and the 10 ms read slice"
priority: "high"
tags:
  - "core"
  - "storage"
  - "larger-apps"
  - "hq:feature:f-port-field-index-for-where-sights"
source: "Graview HQ feature:f-port-field-index-for-where-sights"
---

# The plan

1. **F for `where` sights.** Every field a sight's `where` tests with `is`
   is indexed implicitly (D10), on each kind the sight names, for live
   records: `["F", kind, field, value, rank, id]`, with `["F#", kind, field,
   value]`. A text is keyed by its fold, then as written (open point P2),
   a number by value, a boolean as a byte, null as itself; a list, an
   object, a text past 512 characters or one UTF-8 cannot hold is not kept,
   and a `where` that tests for one is not led by F. The fields are said
   with the declaration's shape, so a port written under other `where`
   sights is refused.
2. **The lead.** Where every sight that shows a seat the kind has such a
   test, the seat's page merges the entries of each value from its cursor,
   in rank order, each record judged by the seat's whole sight. Its count is
   F's counts less what is withheld, where each sight is one test on one
   field and nothing else; otherwise read under the budget.
3. **Kept counts for `via` and two records.** A count per relation of a
   people kind's far ends (E, format 3) counts a seat `via` one relation.
   A seat with two records of its own is counted from kept counts where at
   most one reaches the kind; where both do, what they share is an
   intersection no count holds (D3), and it is read under the budget.
4. **Then**, if green and measured: drop the ids recorded as colliding
   once no record holds them.

# The plan as built

As planned for 1 to 3, with what the cold review found:

- A count that falls back to judging each record hears every kind's change,
  as the kind's own lead does, so a window is never left holding a record a
  fresh read would not serve.
- A text whose compatibility form is long is not kept, so an F key stays a
  few kilobytes.
- A window hears every kind's change wherever what a count leaves out may
  turn on it, whether or not its own read reached those records, and a
  window's record is served again when a record it names in any field is
  written, or, where the seat's sight turns on other records, when one it
  names is seen otherwise; a record written in place is followed too, and
  a read again that moved nothing tells the seat nothing (these held
  before this slice for no lead).
- The fold trims spaces and makes each run of them one (P2.3), and a test
  holds that every two names `nameKey` calls equal fold alike.
- A window whose count alone a commit moves (a value's count, a kind's) is
  counted again without reading its page, once for every window of the same
  seat and kind; each value's range ends where the page did.

D6 at 1,000,000 tasks (1,515,152 records, node:sqlite, darwin arm64;
`docs/tracer-bullet.json`):

| Row | Target | Name keys and link order | This slice |
|---|---|---|---|
| open | head and formats | 8 rows, 1.0 ms | 9 rows, 1.0 ms |
| act service p95 | 5 ms | 2.3 ms | 2.8 ms |
| act latency p95, alone | 20 ms | 2.3 ms | 2.8 ms |
| list page p95, worst seat | 100 ms | 3.6 ms (admin) | 3.5 ms (admin) |
| the `where` seat (reader), first and next p95 | 100 ms | (no sight of tasks) | 2.8 and 2.8 ms, 104 rows, F |
| the `where` seat's count | exact | | 681,175, exact |
| 10 ms read slice | 10 ms | 3.6 ms, met | 3.5 ms, met |
| heap after a collection | 64 MB | 27.4 MB | 28.7 MB |
| matching an act at 100 windows (0.4.2's row) | 1 ms | 1.01 ms | 2.1 ms, missed |
| rows written per act, median and p95 | measured | 4 and 4 | 8 and 8 (a task's state is now a `where` field) |
| building the file | measured | 660 s, 33.5 M rows | 736 s, 36.7 M rows |

Matching costs more than before because a window now also judges again,
on each commit, the records its records name where its seat's sight turns
on other records, and hears every kind's change where a count leaves
something out; both keep an open window served as a fresh read serves it.

Left: dropping the ids recorded as colliding once no record holds them. A
record taken out still withholds what names it, judged as the kind it was,
and knowing that no record holds a string the names index does not keep
needs an index of those strings, which this slice does not keep. Also left:
rebuilding F alone when the fields a `where` leads with change (the port is
built again from the log today, D10); `unique` held by F (P2 as settled on
#1064: compare by `nameKey` within one read of the fold's range, which the
fold now allows since it trims and collapses spaces as `nameKey` does;
`unique: { asWritten: true }` to opt out; a new `unique` over existing
near-duplicates a checker finding); a `where` with an `empty` or a
time test, a seat whose sights name two relations or whose two records both
reach the kind, still counted by reading under the budget; matching an act
against 100 windows is over 0.4.2's 1 ms (2.1 ms); an open window whose
seat's sight turns on the clock, or whose seat is bound to another person
while it is open, is not yet followed in every case (both older than this
slice).
