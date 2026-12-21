---
id: "c8661196-738b-4875-b166-2a82aa376ada"
type: "change"
title: "The port keeps only the strings that can name a record, caps what a count leaves out, and reads a seat's links in the order of their far ends"
slug: "f-port-name-keys-and-link-order"
intent: "From HQ feature:f-port-name-keys-and-link-order, the second slice of 0.4.0's larger apps (docs/larger-apps.md, D3 and D6), after the tracer bullet (f-tracer-bullet-one-kind-at-a-million). The tracer bullet kept every required string as a key, so an act wrote six rows and the million-task app took 1,958 s to build; it read what a count leaves out whole; and a staff seat's page read every link of its record, 60.5 ms against D6's 10 ms slice. This slice brings the writes back, caps the read, and reads a seat's links from its cursor."
acceptanceCriteria:
  - "Only the strings that can name a record are kept beside a record (shaped as an id, in a required field, not one of the field's choices); the rule is said in docs/storage-port.md, and a record whose id a string that is not kept may hold makes the count of a kind that may hold it judge each record"
  - "An act that sets a task's state, or renames it in words, writes four rows; building the million-task app is back near 600 s"
  - "What a count leaves out is read no further than the count's budget, with a kept count of what may be left out; past the budget the count is never more than what the seat is served and says it is not exact"
  - "A people kind's links are kept in the order of the records at their far ends (E, format 2), with a count of the live records each kind's links reach and of those each seat made, kept as records are linked, unlinked, set aside, change kind or are taken out"
  - "A staff seat's list page reads rows in proportion to the page, and meets D6's 10 ms read slice at 1,000,000 tasks, measured by scripts/tracer-bullet.mjs"
  - "The differential oracle holds for every seat, and edge rows that failed on the tracer bullet's code hold the new behavior"
priority: "high"
tags:
  - "core"
  - "storage"
  - "larger-apps"
  - "hq:feature:f-port-name-keys-and-link-order"
source: "Graview HQ feature:f-port-name-keys-and-link-order"
---

# The plan

Three changes to the port store (`packages/core/src/storage/`), each held to
the memory store by the oracle, then measured again at a million tasks.

1. **Keep only what can name a record.** The seat lens withholds a record
   whose required field holds a string that is the id of a record the seat may
   not see. A string can be a record's id only where it is shaped as one (1 to
   200 characters, no space or control character, as an act asks for an id and
   as every id core mints is). A choice field's options are declared, so a
   choice names a record only where a record's id is one of them. So only
   id-shaped strings outside a field's choices are kept. A record whose id is
   not id-shaped, or is a required choice's option, is kept as such
   (`["meta", "unkept", id]`), and a count of a kind that may hold it judges
   each record, under the budget.
2. **A capped left-out.** A count of what may be left out per kind
   (`["meta", "names#", kind]`), so the read stops at the budget and the rest
   is left out unjudged, and the count says it is not exact.
3. **E in the far record's order.** At a people kind's record, each link is
   kept again under the far record's kind, rank and id
   (`layout.E.far`), with a count of the distinct live records of each kind
   the links reach and of those each seat made. An `own` seat's page merges
   C and this stream from its cursor; its count is C's count plus the reached
   count less the made part, less what is withheld. A `via` seat alone, or a
   seat with two records of its own, counts by reading its streams under the
   budget. A seat whose own record is not a people kind's reads every link,
   as the tracer bullet did.

F for `where` sights comes after these, only if they are done, green and
measured.

# The plan as built

As planned, with what two cold reviews found:

- A link of a record to itself is unlinked once when the record is taken out.
- A window led by a seat's own records reads its page again when one of them is
  written (`PortWindow.selves`), whatever kind it is or becomes.
- The port keeps the declaration's shape as the kept indexes read it (people
  kinds, required fields and their choices), and `openPortStore` refuses a
  port written under another, or before it was kept.
- A group reads only what it holds for the links of a record it added where
  none stood, and a key's ASCII parts skip the encoder: the build's cost.

D6 at 1,000,000 tasks (1,515,152 records, node:sqlite, darwin arm64;
`docs/tracer-bullet.json`):

| Row | Target | Tracer bullet | This slice |
|---|---|---|---|
| open | head and formats | 7 rows, 0.4 ms | 8 rows (and the shape), 1.0 ms |
| act service p95 | 5 ms | 2.4 ms | 2.3 ms |
| act latency p95, alone | 20 ms | 2.4 ms | 2.3 ms |
| list page p95, worst seat | 100 ms | 60.5 ms (staff) | 3.6 ms (admin); staff 2.4 ms |
| 10 ms read slice | 10 ms | 60.5 ms, missed | 3.6 ms, met |
| heap after a collection | 64 MB | 31.7 MB | 27.4 MB |
| matching an act at 100 windows (0.4.2's row) | 1 ms | 1.31 ms | 1.01 ms, missed by a hair |
| rows written per act, median and p95 | measured | 6 and 6 | 4 and 4 |
| building the file | measured | 1,958 s, 29.8 M rows | 660 s, 33.5 M rows |

Left: F leading `where` sights; a `via`-only seat, or one with two records of
its own, is counted by reading its links under the budget; an app with an
imported id that has a space in it counts every kind by judging each record
(the unkept keys are never taken out); a declaration change needs the port
built again from the log, with no rebuild in code yet (D10).
