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
