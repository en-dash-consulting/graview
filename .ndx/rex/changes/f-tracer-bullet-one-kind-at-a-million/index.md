---
id: "2be6dc6a-5751-4fbe-a3c0-414483d1940c"
type: "change"
title: "One kind at a million records is served through the storage port: a seat's list page and a live window, equal to the memory store's answers"
slug: "f-tracer-bullet-one-kind-at-a-million"
intent: "From HQ feature:f-tracer-bullet-one-kind-at-a-million, 0.4.0's tracer bullet in the agreed design (docs/larger-apps.md, section 8 and 'How many builders work on it', item 5). One kind at 1,000,000 records through the storage port, a list page and a wire window, end to end, proving D1, D2 and D3 together and measuring D6's 0.4.0 column on the tracer kind; if a number cannot be met, the design comes back before the breadth work starts."
acceptanceCriteria:
  - "An app opened over a storage port (memoryPort or sqlitePort over node:sqlite) reads only the head, the formats and the limits on open"
  - "Records, the log, K, C and E (with their counts) and N (a kind's count, its last change) are written through the port, every op of a group in one batch held to the head (D2, D4)"
  - "A seat's list page over the port (the first page, the next by cursor, the count with exact) leads with the seat's sight (D3) and equals the memory store's answer for every seat of every sight variant, under the differential oracle, at 400 and 1,000 records"
  - "Every page, count and cursor says the seq it is as of, and a later page says moved when an op touched the kind after its cursor (D5)"
  - "An act run through the port commits the op the memory store commits, and is refused where the memory store refuses it, for every seat"
  - "A list window registers the key ranges it was read from; an act by another seat that moves a record into, within or out of it reaches it, and a catch-up from a seq answers what changed; each equal to the memory store's pages"
  - "D6's 0.4.0 numbers are measured at 1,000,000 records over node:sqlite (open, an act's service time p95, a list page p95, the working set) and each is reported against its target, misses named"
  - "A browser harness opens a list window over the port, pages it, sees another seat's act arrive and catches up after a reload"
priority: "high"
tags:
  - "core"
  - "storage"
  - "larger-apps"
  - "hq:feature:f-tracer-bullet-one-kind-at-a-million"
source: "Graview HQ feature:f-tracer-bullet-one-kind-at-a-million"
---

# The plan, as agreed with the design

Today's in-memory `Store` stays the default and changes for no app. The
port-backed path is opt-in and is its own opener, `openPortStore({ port,
app })` on `@graview/core/storage` (on no page), rather than a `Store`
option: the store's ~170 whole-kind reads are not converted yet (0.4.1), and
a `Store` option would promise a store that is not there. The oracle compares
the two.

## What the port keeps, and what stays in memory

- **In the port** (core's key layouts, section 2): each record (its fields,
  its rank, who made it, the seq that last changed it), the log by seq, the
  head, the formats, **K** (a kind's ids in rank), **C** and its counts (the
  records each seat made, by kind), **E** and its counts (each link at both
  ends, in link rank), **N** (a kind's live count, the seq of the last op
  that touched it). EP, F, T, R, X and V keep their layouts and are not
  maintained by this slice.
- **In memory**: a working set of records read, let go least recently used
  by bytes under a ceiling, pinned while a group commits. The open reads the
  head, the formats and the limits, and nothing whole (D6).
- **An act** runs on its own working set: the records it names, their links,
  the records at their ends and the seat's own record, opened as a `Store` of
  that size and judged by the store's own code, so the op it writes is the
  op the memory store writes. What the act read is checked against what was
  loaded (`Graph.readsOf`); a record it read and was not loaded is loaded and
  the act run again, at most twice, and an act that still reads past its
  working set is refused and says so, never judged on part of the app.

## The seams the list page and the window read through

`scanKind` (K), `countKind` (N), `edgesOf` (E) and `logPage` (the log),
each called with a `reason` and counted per reason, so the census of reads
left over a whole kind is a number the port store answers.

## Writes in groups (D4) and `asOf`/`moved` (D5)

- Acts that arrive together are applied in order, each on its working set,
  and every op of the group is committed in one `batch` with
  `expect: { head }`; one refused act refuses only itself, and an act is
  answered after its group commits. A group has a size limit and seats take
  turns in it. An act may say `ifUnchangedSince: seq` for the records it
  names.
- Every page, count and cursor carries `asOf`. A cursor is the rank key it
  ended after and its `asOf`; the next page says `moved: true` when N says an
  op touched the kind after the cursor's seq.

## Sight leads (D3)

For each seat and kind, the read starts from the index the seat's sight
names, and every record it finds is judged by core's own `sees` (field
sight applied) before it is counted or served:

| Sight | Leads with | Count |
|---|---|---|
| the role sees the kind whole | K | exact, from N |
| only `own` and `via` sights | C (what the seat made) and E from the seat's record, merged in rank order, deduped | exact when the union is read inside the budget, else at least n |
| anything else (`where`, `follows`, `reachedFrom`) | K under the budget (F is the next slice) | exact when read inside the budget, else at least n |
| no sight shows the kind | nothing | 0, exact |

## The wire window (D1, D7)

A list window is declared (`{ window: "list", kind, limit, after? }`) and
opened for a seat: its page and count, and the key ranges it was read from
(the K or C and E span it covered, and each drawn record's key). A commit's
index writes are matched against every open window's ranges; a window hit
re-reads its page and is handed what entered, changed and left, and its
count. A catch-up from a seq reads `logPage` from there and answers the same
shape for the records the ops touched. The transport is a small server the
harness runs; the live protocol onto windows is 0.4.2.

## What proves D6's 0.4.0 row

`scripts/tracer-bullet.mjs` builds the large app's tracer kind at
1,000,000 records into a node:sqlite file, then in a fresh process measures
the open, a list page (first and next, each seat), the count, an act's
service time p95 (CPU), a window's open, arrival and catch-up, rows written
per act, bytes per record and the heap after collection, and writes each
against its target into `docs/tracer-bullet.json`, saying each miss.

# As built

Built as planned, with these differences found on the way:

- An act's working set carries who made each record and the port's person
  bindings, because `own` sight and the touch-stamp rule read them; and the
  store's kept judgment is warmed before its reads are tracked, so a rule's
  first sweep is not taken as a read past the working set.
- A partial-field sight (staff's members, without email) leads with K, its
  fields kept as the memory store keeps them.
- Members of an `own`/`via` stream are not judged again: the stream is the
  judgment, and only a record set aside is left out.
- A window whose drawn records alone were written serves them again without
  reading its page again; a write to an index entry or a count it read reads
  the page again. That took matching at 100 windows from 39 ms an act to
  0.1 ms.

## D6 at a million tasks (1,516,152 records, node:sqlite, darwin arm64)

| D6 row | target | measured | |
|---|---|---|---|
| open reads nothing whole | head and formats | 7 rows, 0.5 ms | met |
| act service p95 (main thread) | ≤ 5 ms | 2.4 ms (process CPU p95, collector threads included, 7.2 ms) | met |
| act latency p95, alone | ≤ 20 ms | 2.4 ms (not under D6's stated load) | met |
| list page p95, first or next, every seat | ≤ 100 ms | 60.5 ms (staff, "C and E"); 3.7 ms (admin, K) | met |
| a read holds the thread ≤ 10 ms | ≤ 10 ms | 60.5 ms | **miss** |
| heap after a collection | ≤ 64 MB | 31.7 MB | met |
| match an act at 100 windows (0.4.2's row) | ≤ 1 ms | 1.31 ms (0.11 to 1.61 across seven runs: a difference of two p95s over fifty acts) | **miss, borderline** |

The miss: a staff page reads the whole E stream of the seat's record (about
10,800 rows at a million tasks) to put it in rank order and to count what
the seat is linked to and did not make. The next slice keys E by the far
record's kind and rank, so a stream is read from the cursor, and keeps the
count of records a seat both made and is linked to, so the count needs no
read. A window's open and a catch-up pay the same (about 53 ms).

A cold review found cases where sight turns on more than a kind; each is
now held against the memory store by a row of
`tests/the-port-store-serves-each-seat-as-the-memory-store-does-at-the-edges.test.ts`,
each red before its fix, and a second review of counts alone found one
more, fixed the same way. One difference remains, on the safe side: a field
a seat wrote itself is judged like any other, since the port does not keep
who wrote each field.

What a count leaves out costs writes: an act writes 6 rows, not 4, and
building the million-task file took 1,958 s, not 593 s (29.8 million rows
written, not 27.2 million), since every string a required field holds is a
key. The next slice keeps only what can name a record.

## Next slice

Who wrote each field (the difference above), F (a
`where` sight read through its field index, counted exactly), E in the
far record's rank order with the overlap count (the miss above), EP, T, R, X
and V, ref fields cleared for unseen ids in what is served, a time zone and
turned-off modules handed to sight, ended bindings kept, and the window
transport onto ship's live protocol (0.4.2).
