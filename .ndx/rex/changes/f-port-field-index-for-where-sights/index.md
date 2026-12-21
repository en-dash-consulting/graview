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
