---
id: "c77cce21-85d7-499c-9f09-48054f56cea4"
type: "change"
title: "Matching a commit against 100 open windows at a million records takes under a millisecond"
slug: "f-window-matching-under-a-millisecond"
intent: "From HQ feature:f-window-matching-under-a-millisecond, D6's 0.4.2 row for windows (docs/larger-apps.md, D6 and D7), after the field index for `where` sights (f-port-field-index-for-where-sights). Matching an act against 100 open windows at 1,000,000 records was 1.01 ms after the tracer bullet and 2.1 ms after the field index, because an open window re-judges on each commit the records its drawn records name where its seat's sight turns on other records, and hears every kind's change where a count leaves something out. This change brings it under 1 ms without giving any of that up, and follows the two older window cases the field index left: a sight that turns on the clock, and a seat bound to another person while a window is open."
acceptanceCriteria:
  - "Matching an act against 100 open windows at 1,000,000 tasks costs under 1 ms p95, as scripts/tracer-bullet.mjs measures it"
  - "A window never shows or counts a record its seat may not see, nor misses one it may: the oracle and every window edge row hold, with rows for what changed"
  - "A commit that binds a seat to a person, binds it to another or lets it go leaves every open window as a fresh read serves it"
  - "Where the app's sights read the clock, a window read at another instant is read again on the next commit, and when the host asks between commits"
  - "A commit a listener makes while windows are told is matched after, in order, even when a listener throws; a window a listener closed is told nothing more"
priority: "high"
tags:
  - "core"
  - "storage"
  - "larger-apps"
  - "hq:feature:f-window-matching-under-a-millisecond"
source: "Graview HQ feature:f-window-matching-under-a-millisecond"
---

# Where the time went

Profiled with `node --cpu-prof` over the tracer's window phase (100 list
windows of tasks across the large app's six seats, acts setting a task's
state), before changing anything:

- About two fifths of the match was reading a seat's person binding: every
  judgment of a record (`seesRecord`, `served`, `seesId`) seated its seat
  again, and each seating scanned the port's seat range.
- Most of the rest was the same work done once for each window: the tracer
  opens about seventeen windows for each seat, alike, and each one read its
  page again, served the written record again, worked out what its records
  name and judged each named record again.
- A read again told its seat what moved by comparing every record of the
  page as JSON, once for each window.

# The plan as built

1. **A seat's binding is read once between commits.** The store is its
   port's only writer, so what each seat is bound to is kept until the next
   commit, which lets it go.
2. **Windows that hold the same state share it.** What a window holds (its
   page, ranges, counted ranges, drawn and named records, what the seat sees
   of them, and the sight clock's instant it was read at) is one value no
   one changes in place. A commit works out what becomes of each such value
   once and tells every window holding it under its own id. Windows opened
   with the same seat, ask and budget at one head and instant share their
   first read.
3. **Once a commit for each seat.** A page read again once for each seat
   and ask, a written record served once for each seat, whether a seat sees
   a named record once for each seat, what a page's records name once for
   each page, and a count read again once for each seat and kind.
4. **Rebinding.** A commit that writes any seat's binding reads every window
   again, and works out again whether its seat's sight turns on other
   records (it was kept from the open before).
5. **The clock.** Where the app's sights read the clock, a window read at
   another instant is read again on the next commit, and `followClock()`
   does the same between commits for a host's timer.
6. **Listeners.** Every window is brought to a commit before any listener
   hears of it; a commit a listener makes is matched after, in order, even
   when a listener throws; a window a listener closed is told nothing more.

Reviewed cold twice. The first review found that a commit made from a
listener could leave a twin window holding a record as the earlier commit
served it (now held by a row); the second found a listener that throws left
such a commit unmatched until the next, and a closed window still told;
both fixed and held by rows. The port's on-disk format does not change.

D6 at 1,000,000 tasks (1,515,152 records, node:sqlite, darwin arm64;
`docs/tracer-bullet.json`; main measured on the same file and machine):

| Row | Target | main (#1069) | This change |
|---|---|---|---|
| open | head and formats | 9 rows, 1.1 ms | 9 rows, 1.1 ms |
| act service p95 | 5 ms | 3.9 ms | 3.3 ms (3.6 and 6.4 ms on two more runs on a loaded machine) |
| act latency p95, alone | 20 ms | 3.9 ms | 3.3 ms |
| list page p95, worst seat | 100 ms | 10.8 ms (admin) | 1.7 ms |
| the `where` seat (reader), first and next p95 | 100 ms | 3.7 and 4.1 ms, 104 rows, F | 1.5 and 0.8 ms, 104 rows, F |
| the `where` seat's count | exact | 681,174, exact | 681,175, exact |
| 10 ms read slice | 10 ms | 10.8 ms, missed | 1.7 ms, met |
| heap after a collection | 64 MB | 28.8 MB | 25.6 MB |
| matching an act at 100 windows (0.4.2's row) | 1 ms | 3.19 ms, missed | 0 ms (3.17 ms with windows against 3.29 alone), met on three runs |
| opening a window p95 | measured | 2.9 ms | 0.07 ms (windows opened alike share their first read) |
| rows written per act, median and p95 | measured | 8 and 8 | 8 and 8 |
| building the file | measured | | 1,118 s, 36.7 M rows |

The tracer's row is one p95 less another, each over a few dozen acts, so it
moves with the machine; over 300 acts with and without the windows, the
median act costs 0.1 ms more with them (0.4 to 0.7 ms on main). Lists read
faster too, since a seat is seated once between commits rather than once a
record.

Left: windows whose asks differ (100 windows of a hundred page sizes) share
nothing, and cost about 1.1 ms more at the median and 8 to 11 ms at p95,
where a commit moves the reader's `where` entries inside their ranges and
each window reads its page again; a window led by F could serve a drawn
record whose value moved between values the seat sees in place instead.
With a sight clock that moves every instant (`Date.now`), every window is
read again on each commit; reading again only past the next instant an
answer flips, as the memory store does, needs that instant without reading
the kinds whole.
