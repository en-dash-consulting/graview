---
id: "bc7f448b-b193-45a8-b9f6-afd9552de52c"
type: "change"
title: "Windows of a hundred different asks cost a commit under a millisecond more at a million records"
slug: "f-windows-with-different-asks-share-work"
intent: "From HQ feature:f-windows-with-different-asks-share-work, after f-window-matching-under-a-millisecond (D6 and D7, docs/larger-apps.md). Windows alike share their work, but 100 windows of 100 different asks (page sizes, cursors, seats) cost about 1.1 ms more at the median and 8 to 11 ms more at p95 for each commit, because a window led by F read its page again whenever a commit moved entries inside its range, and a sight clock that moves every instant read every window again on each commit. This change serves such a page from the records the commit wrote, takes a shorter window from the longest of its list, and reads a window again for the clock only past the first instant a judgment it holds can flip."
acceptanceCriteria:
  - "An act's latency p95 with 100 windows of 100 different asks open, including windows led by F, is under 1 ms more than without them at 1,000,000 tasks, as scripts/tracer-bullet.mjs measures it"
  - "A window led by K or F is not read again when a commit moves a record between values its seat sees, out of them or into them inside its page; it is placed from the records the commit wrote"
  - "Where a sight clock moves every instant, a window is read again only once the clock passes the first instant a judgment it holds can flip, or moves back"
  - "A window never shows or counts a record its seat may not see, nor misses one it may: the oracle and every window edge row hold, with rows for moves within, out of and into a `where`, a page's edges, cursors and the clock"
priority: "high"
tags:
  - "core"
  - "storage"
  - "larger-apps"
  - "hq:feature:f-windows-with-different-asks-share-work"
source: "Graview HQ feature:f-windows-with-different-asks-share-work"
---

# Where the time went

Profiled with `node --cpu-prof` over 300 acts against 100 windows of 100
different asks (each seat of the large app, page sizes 10 to 109, every
fourth read on from a cursor) at a million tasks, before changing anything:

- 87% of the match (764 of 877 ms) was windows led by F reading their page
  again from their ranges, 888 times, almost all of it `readField`: a
  set-status act moves a task's F entry from one value to another, and both
  entries lie inside the reader's ranges.
- The rest was the same work once for each window: comparing pages as JSON,
  what each page's records name, and the step around them.
- Under a sight clock read at each instant, every window held another
  instant than the commit's, so every window read its page again.

# The plan as built

1. **A page placed from the records a commit wrote.** A page read from K, or
   from F where a `where` leads and F's counts are its count, keeps the
   entries it was read from (`Entries`: the streams from its start to its
   end, the entries it judged, each record's K key). Where a commit's index
   writes fall in those streams and are the written records' own, each
   written record is placed from what it is now: served again in place,
   taken out, or put in at its K key; the records past the end read on from
   there where records left, and the last goes past the end where one came
   in. It is read again instead where a record's rank moved past what the
   page can place, the budget would be passed, or a key is not a written
   record's.
2. **Shorter windows from the longest of one list.** Windows of one seat and
   kind read on from one cursor read one list, each to its own limit. Where
   a commit moves the longest one's page and it is whole and counted
   exactly, each shorter one is its first records, with what they name.
3. **What a page names, worked out for what moved.** The records a placed
   page drew, what each names and what the seat sees of those are worked
   out again only for the records written or new to it.
4. **The clock's next flip.** Each window keeps the first instant past its
   own at which a time test of any record its reads and matches loaded can
   flip (`flipOf`); a commit or `followClock()` reads it again only past that
   instant, or where the clock moved back before the instant it was judged
   at. A condition other than a time test that reads the clock flips at
   every instant, so such a window is read again as before. The instant is
   known from the records each window loaded, within its budget, with no
   kind read whole.
5. **A page's end and `moved`.** Where a commit wrote past a page's end and
   the page keeps "more" from before, a written record shown there settles
   it; otherwise the exact count does, or one read back from the end of the
   seat's streams (the last record it is shown), once a commit for each
   seat and kind. A page read on from a cursor says it moved once its kind
   changed, as a fresh read does.
6. **Fewer reads around them.** A seat's binding and where its reads start
   are kept until a commit writes a seat's binding, not only until the next
   commit; a page compares its records as JSON only where they moved.

Reviewed cold twice. The first review found cases where a window parted
from a fresh read — among them a page keeping a cursor past its last record
or missing `moved`, which predate this change — and the second one more of
a page read on from a cursor keeping a cursor past its last record; all
fixed and held by rows that fail before. The port's on-disk format does not
change. No byte budget moved (0 of 25 entries).

D6 at 1,000,000 tasks (node:sqlite, darwin arm64, a loaded machine;
`docs/tracer-bullet.json`; the file #1075 built, with acts since):

| Row | Target | #1075 | This change |
|---|---|---|---|
| open | head and formats | 9 rows, 1.1 ms | 9 rows, 3.3 ms |
| act service p95 | 5 ms | 3.3 ms | 4.2 ms (machine load 8; the act's path is unchanged) |
| act latency p95, alone | 20 ms | 3.3 ms | 4.2 ms |
| list page p95, worst seat | 100 ms | 1.7 ms | 1.7 ms (admin) |
| the `where` seat (reader), first and next p95 | 100 ms | 1.5 and 0.8 ms, 104 rows, F | 0.9 and 1.0 ms, 104 rows, F |
| heap after a collection | 64 MB | 25.6 MB | 32 MB |
| matching an act at 100 windows alike (0.4.2's row) | 1 ms | 0 ms | 0 ms (3.11 with, 4.21 alone) |
| **matching an act at 100 windows of 100 different asks, p95** | 1 ms | 7.6 to 10.7 ms (measured with the profile) | **0.89 ms** (4.10 with, 3.21 without; medians 1.84 and 1.24) |

Over 300 acts measured beside the tracer, the match itself costs 0.7 to
0.8 ms at the median and about 2.2 ms at p95 across the hundred windows,
with no window's page read again; the rest is placing pages (0.15 ms),
filling a page records left from past its end, recounting, and what pages
name.

Left: a page whose "more" came from before and whose seat's reads are led
by C and E (a staff seat's own records and links) keeps a cursor past the
last record when the one record past its end leaves its sight; a cursor's
`asOf` stays at the head it was read at until its page changes; a page its
budget cut short (`partly`) can part from a fresh read where a commit past
the cut moves where the cut falls, as it did before this change.
