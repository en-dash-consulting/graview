---
id: "e0c286a1-f382-4edb-95df-23449b286f93"
type: "change"
title: "A large-app suite runs nightly at 100,000 and 1,000,000 records, and a differential oracle holds each surface to one answer over a store rebuilt from its log"
slug: "f-large-app-suite"
intent: "The first priming step for 0.4's larger apps (docs/larger-apps.md, PR #1040, section 7 item 1): measure before building anything that holds memory, and give every inventory row a machine-checked definition of done. A seeded generator makes a made-up app (seven kinds, one-to-many and many-to-many links, a state field with a lifecycle, dates, long text, computed fields, a rule, records published and not, every sight variant D3 leads with: the role sees the kind, own, via, where, a union, follows, reachedFrom, field sight) at 1k, 20k, 100k and 1M records with logs to 1M ops, names never equal to ids. The differential oracle holds search, a kind's sighted count, logSeenBy, a list's arrange, describePlace and describeApp, the hub's in-app facts and find, and relatedNodes to one answer for every seat over the app as a host keeps it (snapshot, checkpoint, tail, live acts) and over the same log folded from the checkpoint and from the first op; a sight check holds that no count, total or search fragment names a record or field a seat may not see. A census counts the whole-app reads per package and may only go down; the inventory of section 3 is data. Nightly times open, fold, checkpoint, a stepped compaction, an act, a find, a list, a count and the heap at 100k and 1M, and records D6's targets main misses as known. No package changes, no port, no index, no new memory: the design's decisions are not agreed yet."
acceptanceCriteria:
  - "The generator is deterministic from a seed, names no record by an id, and declares every sight variant with a seat for each (tests/the-large-app-suite-runs-nightly-and-never-per-pull-request.test.ts)"
  - "The oracle finds no surface answering a seat differently over the store rebuilt from its log, at 400 and 1,000 records, and would catch a rebuild that lost any one live act on every surface it holds (tests/every-surface-answers-the-same-over-a-store-rebuilt-from-its-log.test.ts)"
  - "No seat of a restricted sight variant is told of a record or a field it cannot see on any surface the oracle holds, and every count it is shown is exactly what it may see (tests/no-seat-is-told-of-a-record-or-field-it-cannot-see.test.ts)"
  - "The census of whole-app reads per package is read from the syntax, kept in docs/larger-apps-census.json, and fails when a package's count rises (tests/the-whole-app-reads-only-go-down.test.ts)"
  - "docs/larger-apps-inventory.json holds section 3's rows and the census's, each pointing at code that is there and an oracle surface that is there (tests/the-larger-apps-inventory-is-current.test.ts)"
  - "nightly.yml's large-apps job runs scripts/large-apps.mjs at 100k and 1M and keeps docs/large-apps.json; no other workflow runs it"
priority: "high"
tags:
  - "larger-apps"
  - "0.4"
  - "performance"
  - "hq:feature:f-large-app-suite"
source: "Graview HQ feature:f-large-app-suite; docs/larger-apps.md (PR #1040) section 7 item 1"
---

## The first numbers

Main at 0.3.13, before #1042, on an Apple M2 Max (2026-12-21), the app kept
as a host keeps it: a snapshot, a checkpoint at the horizon, and 1,000 ops
after it. Milliseconds unless said; a staff seat (own and via, a union) for
the seat's reads.

| | 100,000 records | 1,000,000 records |
|---|--:|--:|
| Open from a snapshot | 633 | 10,245 |
| Fold the 1,000-op tail | 16,280 | 167,769 |
| `checkpoint` half way along the tail | 25,757 | 273,084 |
| A stepped compaction of 50 ops | 18,769 | 209,032 (197,829 again) |
| A live act, median of five (slowest) | 41 (50) | 439 (441) |
| A find, median of three | 297 | 5,467 |
| A seat's list, arranged | 18 | 176 |
| A seat's count, first / again / after an act | 204 / 4 / 164 | 3,828 / 49 / 3,303 |
| Heap once open | 205 MB | 1,791 MB |
| Most heap held / resident | 334 MB | 3,485 MB / 9.5 GB |

With a long log held (100,000 records, 1,000,000 ops, 900,000 of them
after the horizon, as a host that never compacts keeps it): open 4,464 ms,
a seat's `logSeenBy` 7,970 ms, a find 2,020 ms (against 297 with a short
tail: search weighs every op it holds), 3 GB resident.

Against D6's 0.4.0 targets at 1,000,000 records, every one is missed today
and recorded `known` in docs/large-apps.json: an act 439 ms against 20, a
find 5,467 against 100, a list 176 against 100, a checkpoint step 209,032
against 50, the working set (the most heap held) 3,485 MB against 64.

What the numbers say: a fold and a checkpoint cost about 0.17 ms per op per
thousand records (each op copies the graph as its rollback), which #1042 is
written to remove; a restricted seat's first count, and every count after a
write, walks the kind (3.3 s at 1M); open is linear and fine at 100k.

## Found on the way

- Search's ranking and the hub's `changedByKind` read the whole log a store
  holds (touch weights, the last 512 ops), so a store answers differently
  once a checkpoint moves its horizon: the same app folded from its first op
  and opened from a checkpoint ranked two hits apart and said different
  last-changed times. The oracle compares stores holding the same log; a 0.4
  row for search and facts should decide whether that is intended (D).
- Before the generator stamped ops 15 s apart, a million ops a minute apart
  ran past the store's clock and `store.checkpoint({ keepOps })` returned no
  checkpoint: the 90-day `keepDays` held it back. Not a fault, but a host whose
  ops carry future times would never compact.
- The census, read from the syntax, counts 558 whole-app reads (core 281,
  ship 52, tools 89, primitives 49, pages 30, react 17, studio 16, guest 13,
  hub 6, layout 5). It cannot count a method read into a variable as a plain
  property, a key built at run time, a wrapper's callers, or the log's other
  doors to every op (`batches()`, `opsFrom(0)`, `opsInBatch`, `get(id)`):
  44 of the design's 87 rows match no census row, some for that reason and some because they read through a wrapper. The 0.4
  seams (`scanKind`, `countKind`, `edgesOf`, `logPage`, each with a reason)
  are what makes those countable.

## Follow-ups

- Measure again once #1042 lands: fold, checkpoint and compaction should
  fall far below their budgets (twice main's numbers before it), and the
  budgets come down to twice the new numbers, or a regression back to
  today's cost would pass.
- Take `continue-on-error` off the nightly job once it has run green on
  a runner (its first numbers there, and whether 1,000,000 records fit a
  16 GB runner, are not known yet). Then decide the pace: deadlines stretch
  up to twice and budgets up to four times, so on a runner past about 1.65
  the 1M checkpoint meets its deadline before its budget.
- Decide, in the 0.4 rows for search and facts, whether an answer may move
  when a checkpoint moves the horizon (pinned by the oracle's known test).
