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

(Filled in with the measurements once the slice is measured.)
