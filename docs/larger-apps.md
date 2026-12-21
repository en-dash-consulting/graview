# Larger apps: the 0.4 design

**Status:** a draft for review, second cut, after the first review on #1040.
No 0.4 code starts until it is agreed. 0.3.x ships only the priming in
section 7, which breaks no host and adds no memory.

Today every Graview app is one store held whole in memory: the graph, and the
log since the horizon. A host caps it (Graview Cloud at 20,000 records and a
32 MB tail in a 128 MB process). 0.4 lets an app reach 100,000 records
comfortably and 1,000,000 records as a stated target. A **storage port** keeps
records, indexes and the log in the host's storage, and the store holds only
a bounded working set. Every surface that reads the whole app today must keep
working, and each must say honestly when it shows part of the app.

Section 0 makes the decisions that are hardest to reverse. Section 3 lists
every place that reads the whole app, and what each does in 0.4. Sections 4
to 6 go deeper on three areas:
- the scene, the map and Nearby;
- relations;
- the Graverse and search across apps.

It was read from `main` at 0.3.13.

## 0. Decisions that are hardest to reverse

### D1. Reads stay synchronous; storage is reached at a boundary

`GraphReading.node(id)` returns a value at once, and so do the rule language,
computed values, sight and every one of the ~170 `nodesOfKind` callers.
`PersistenceAdapter.load` and `save` return Promises. The three ways out:

| Option | Cost | Verdict |
|---|---|---|
| A synchronous port | Rules out IndexedDB as a port on a page | **Taken for the server.** Durable Object SQLite (`ctx.storage.sql`), `node:sqlite` and the memory port are all synchronous. |
| Async through every reader | ~170 call sites, the rule language and sight made async | Rejected: it changes every surface for one host shape. |
| Miss, then preload, then run again | A read that misses throws a `NeedRecords` naming what it needed; the boundary fetches it and runs the step again | **Taken for the page**, at one boundary: the window the wire fills. |

So: the server's store runs over a synchronous port and never misses. The
page never holds a port. It holds windows the wire sends (0.4.2), in memory,
and its kept copy in IndexedDB is loaded before a window is used. A read on
the page outside its windows throws `NeedRecords`; the face's boundary asks
the wire and draws again. Act legality the page can't judge is answered by
the server (D7). Nothing in the rule language changes.

### D2. Core owns the indexes; the port is small

A host implements a **small ordered-key port** and core owns every index's
encoding:

```ts
interface StoragePort {
  get(keys: readonly Key[]): (Bytes | undefined)[];
  scan(range: { from: Key; to: Key; reverse?: boolean; limit: number }): Iterable<[Key, Bytes]>;
  batch(writes: readonly Write[], expect?: { head: number }): void; // atomic, refused if the head moved
  formats(): Record<string, number>; // the version of each index core wrote
}
```

Every index (section 2) is core's key layout over `scan`, so its order and
its answers are identical on every host, and a host writes about five methods
that one **conformance suite** proves. Records, every index entry they touch
and the log entry commit in one `batch`. Core can later push a hot index into
a host's native feature (SQLite's FTS, say) behind the same answers, proved
by the same suite. This is the least reversible decision here.

### D3. Every read leads with the seat's sight

Paging an index and filtering by sight afterwards starves a restricted seat:
a seat that sees 10 of 1,000,000 records gets empty pages marked `partly`
while its own record matches. So every read (K, F, T, E, R), and every count,
starts from the index sight itself names:

| Sight | Leads with | Count |
|---|---|---|
| the role sees the kind | K or the asked index | exact, from N or F |
| `own` | C (the seat's creations) | exact |
| `via` a relation from the seat's record | E from that record | exact, from E's count |
| `where` on a field | F on that field | exact, from F's count |
| a union of these | each stream merged in rank order, deduped | exact after dedupe, bounded by the union's size |
| `follows`, `reachedFrom` (a walk) | the walk under a budget | exact under the budget, else "at least n" |
| field sight | the same index; hidden fields' words and values never read | |

"At least n" is left only for walks past their budget.

### D4. Writes: one writer per app, committed in groups

The log has one head (`LogHeadMovedError`), and a Durable Object runs one
request at a time, so an app has one writer. Throughput comes from cost per
write, not parallel writers:
- a write costs what it touches (0.3.14, 0.3.15): no snapshot, no whole-app
  judging, rows written, not the graph;
- **group commit**: acts that arrive together are applied in order and
  committed in one `batch`;
- **an act may say `ifUnchangedSince: seq`** for the records it read, so an
  agent that read, thought and wrote is refused rather than overwrites;
- **batched acts** (`act_batch` already exists) commit as one group.

Target: 200 acts a second on one app at 1,000,000 records (section 0, D6).

### D5. Every answer says the seq it is as of

Every page, count and cursor carries `asOf: seq`. A cursor is a rank key plus
`asOf`, so it stays valid while the log moves. A later page says
`changedSince: n` when records in its range changed after the cursor's seq,
and the client may refresh or carry on. Exports and jobs read at a checkpoint
instead, so they see one consistent state.

### D6. Numbers

| Measure | 0.4.0 exit | 0.4.2 exit (an app is really large) |
|---|---|---|
| Records | 1,000,000 in the large-app suite | 1,000,000 on Cloud's harness |
| Server working set | ≤ 64 MB heap at 1,000,000 records | ≤ 64 MB |
| Eviction | records and index pages LRU by bytes; pinned: what the current batch touched | the same |
| An act, p95 | ≤ 20 ms at 1,000,000 records | ≤ 20 ms |
| Acts a second, one app | 200 | 200 |
| A page of find or a list, p95 | ≤ 100 ms | ≤ 100 ms |
| A checkpoint step | ≤ 50 ms of CPU | ≤ 50 ms |
| A page's open | (still the whole seat until 0.4.2) | first useful page ≤ 300 ms server time, ≤ 200 KB on the wire |
| Reconnect | | missed ops for held windows only |

100,000 records fits in memory once writes cost what they touch (0.3.x); the
port is what makes 1,000,000 possible. Each version's exit criteria are its
row in this table, held by the large-app suite.

### D7. A page judges only what it holds

A page holding windows can't judge an act's `when` beyond them, and offering
an act then refusing it is a fault the watch already forbids. So the wire
sends, with each window, the acts each record in it may run for the seat
(`mayRun`, judged on the server), and the page offers exactly those. An act
whose effect reaches outside the page's windows is previewed on the server.

### D8. Aggregates are an ask

An agent wants "count by state where region = X", not pages of records.
`aggregate(seat, { kind, where, groupBy, measure: count | sum(field) })`
answers from F's counts when `where` and `groupBy` are indexed and the seat's
sight leads with an index (D3), exactly; otherwise from a sight-led scan
under a budget, with `exact: false`. It is an MCP tool and a hub question.

### D9. Bulk load is one op

A million rows arrive by import or a connection. One op per row through every
index is not a plan. An **import op** names a batch of rows kept in storage
beside the log; folding it writes records and index entries in bulk, in
pages, as a resumable job; undoing it removes the batch as one. History shows
one import with its count. A connection's first sync is an import; later
syncs are ordinary ops.

### D10. Indexes have a lifecycle

- **Commit:** rows, index entries and the log entry in one `batch` (D2).
- **Format:** each index has a version (`formats()`); core reads only versions
  it knows, and a change rebuilds that index.
- **Rebuild and backfill:** a resumable job from the records. While it runs,
  a read of that index says `building` and falls back to a budgeted scan.
- **A declaration change** (a new indexed field, a changed state field)
  backfills only the affected index.
- **A sight change** needs no backfill: indexes are by kind, field, creator
  and link, and sight is judged when a read leads with them (D3), never stored.

### D11. Which indexes exist is declared

F covers fields an app declares as indexed, and arrangement sorts and groups
by any field or a far end's label. So:
- a kind declares `indexed: ["region", "due", ["state", "due"]]`; the
  checker suggests indexes for the fields its lists sort, group and filter by;
- a list ordered or grouped by an indexed field is exact at any size;
- otherwise it says honestly "sorted within the first n";
- a declared `unique` field is held by F exactly, judged on every act, never
  demoted to a sweep.

### D12. What search finds at size

Today's matcher matches a prefix of each word, a part of a word and near
words (`core/src/search.ts`). Over T:
- **whole words and prefixes:** an ordered term dictionary, read by `scan` —
  exact at any size;
- **near words:** terms sharing the first letters, within an edit distance,
  from the dictionary — bounded;
- **a part of a word** (an infix): only where a kind declares `search:
  "parts"`, which keeps a trigram index; elsewhere this match stops past
  100,000 records, and the release notes say so. **A behavior change.**

## How many builders work on it

With many build agents the limits are frozen contracts, hot files and
verification, not effort. So:
1. **Contracts first, as code:** the port's and seams' types, the conformance
   suite and the differential oracle land before any breadth work.
2. **A differential oracle:** for every row of section 3, the surface's answer
   over the paged graph equals its answer over the whole graph, at small sizes
   and across the sight variants (role, own, via, where, union, follows, field
   sight). That is each row's machine-checked definition of done.
3. **The inventory is data:** section 3's rows are `docs/larger-apps-inventory.json`,
   one row a unit of work one worker holds under a lease, with its answer code,
   its oracle test and its status.
4. **Hot files are split first:** `store.ts` and `live-protocol.ts` carry most
   snapshot calls; each is split by concern before work fans out.
5. **A tracer bullet before breadth:** one kind at 1,000,000 records through
   the port, a list page and a wire window, end to end (0.4.0).

## 1. What the census found

`GraphReading` (`core/src/graph/graph.ts`) is already narrow: `node`, `edge`,
`edgesAt`, `linkKey` and `seated`. The whole-app reads come through other
paths:
- the wider `GraphReader` (`allNodes`, `allEdges`, `nodesOfKind`, `edgesOfKind`);
- `Graph.snapshot()`;
- `OperationLog.all()`.

Calls outside tests:

| Call | Files | Calls |
|---|--:|--:|
| `nodesOfKind(` | ~90 | ~170 |
| `allNodes(` | ~50 | |
| `allEdges(` | ~30 | |
| `.snapshot()` | 26 | (21 in `store.ts`, 11 in `live-protocol.ts`) |
| `log.all()` | ~40 | |

Five findings shape the rest:

1. **Writes cost the whole app today.**
   - `Graph.applyPrimitives` copies the graph as its rollback.
   - The store takes another copy and judges every invariant over every record.
   - Ship saves the whole snapshot on every write.
   - The live protocol rebuilds each seat's snapshot to digest a kept copy.

   0.3.14 and 0.3.15 start here.
2. **A sighted count walks the kind.** The seat's view counts by filtering
   every record of the kind, so every number a restricted seat sees costs the
   kind's size. This covers totals, Graverse facts and district numbers. A
   kept counter can't simply replace it: the counter would count records the
   seat can't see.
3. **The scene holds every member of every kind.** It draws only the first 12
   to 16 per district, so it needs counts, lane counts and the first few ids
   per lane, not every member.
4. **Positions come from id order.** That is stable while the drawn records
   keep the smallest ids. It gives no home position to record #50,000, and
   Nearby needs exactly that.
5. **The hub already thinks in budgets** (`Spent`, `MOST`, `partly`). But its
   record budget assumes a 500,000-record scan is acceptable, and `cloud`
   sorts every record by `updatedAt`.

**Answer codes used below:**

| Code | Meaning |
|---|---|
| (a) | Works over the paged graph unchanged. |
| (b) | Needs an index the port keeps. |
| (c) | Becomes a budgeted read that says it was cut. |
| (d) | Comes from a kept counter. |
| (e) | Moves to a sweep or a job. |
| (f) | Needs a redesign. |

**Risk tags:** **S** is a sight or privacy risk, **D** is a determinism risk.


## 2. Indexes core keeps over the port

Each is a key layout core writes through the port's `batch` and reads with
`scan` (D2). An app's working set holds the index pages it touched.

| Index | What it holds |
|---|---|
| **K** kind scan | The ids of a kind in fold order (the kept rank), with a cursor. |
| **E** links in and out | `(id, relation, direction) → ids` by link rank, with a count. |
| **EP** kind-pair counts | `(fromKind, relation, toKind) → n`. |
| **F** field index | `(kind, field, value) → ids` by rank, with a count per value, for declared indexed fields (D11), state and lifecycle fields, and `unique` fields. Dates by range, external ids by prefix, places by tile. |
| **C** creators | `seat → ids made`, for `own` sight and `mine`. |
| **T** terms | An ordered term dictionary and posting lists per `(kind, field)`, so field sight drops a field's words (D12). |
| **R** order | The rank column, and an `updatedAt` order. |
| **X** far references | A linked field's far key → the ids that link it. |
| **V** violations | Rule → subject ids, kept as the store judges, with each subject's reads. |
| **N** counters | Per kind; per kind and lifecycle; records with no links; last change per kind; touch weight per record. |

There is no slot index. Section 4 says why.

## 3. Inventory

### 3.1 Core: graph, store, rules, computed values, sight

| Consumer | Reads whole, and why | Surface | 0.4 | Risk |
|---|---|---|---|---|
| `Graph.applyPrimitives` and `preview` | a snapshot as rollback; preview copies the graph | every write, plan previews | (f) a journal of what was touched; preview over an overlay | |
| store write path (acts, undo, adopt) | a rollback snapshot | every act and undo | (f) the same journal | |
| `violations` and `invariants/engine.evaluate` | every record per rule, cached by revision, which every write changes | problem counts, flags, an act's `when` | (f) judge touched records and the records that read them (computed values already record their reads); rules over `all()` become a sweep; results kept in V | D: violation order |
| `validateGraph`, `integrity.verify` | hashes the whole snapshot and folds the whole log | open with verify, health | (e) a rolling hash kept per page; verify as a job | |
| `countPast`, declines, binding (log walks) | `log.all()` at open and on some acts | open, binding, declines | (b) facts kept at the horizon checkpoint plus the tail page | |
| seat view `count`, `size`, `allNodes`, `snapshot` (`seen.ts`) | the whole kind, filtered by sight | every count a restricted seat sees | (b) sight-led (D3): exact from N where the seat sees the whole kind, from C (own), E (via) or F (where), deduped for a union; "at least n" only for a walk past its budget | **S** central |
| `logSeenBy` | the whole log, redacted per seat | history, the wire's tail, the hub's `changedByKind` | (b) the log paged by seq, redacted per page | S |
| computed values: `all('k')`, `count(in())` | kind sweeps; `in` and `out` built whole | computed fields, figures, headlines | `in`/`out` (a) via E; `count(in())` (d) from E only where the seat sees the far kind whole, else a walk; `all()` (c), and an app-wide fact (e) as of a seq | **S**: counters skip sight |
| label index | every record, archived included | names in acts, `route`, plans | (b) T on the label field | D: duplicate names |
| `uncitedValues` | every record | check | (e) | |
| roles held, field sight | the membership kind per judgment | roles from records, field sight | (b) E and F on membership | S |
| `nextFlipOf` (sight that reads the clock) | whole kinds, to find the next change | timed sight | (b) F date range, the first value after now | |
| `search` | each kind under a budget; touch weights from `log.all()`; violations | the Find box, list filters, the hub's find | (b) T, with F for conditions; flags from V; weights from N; (c) cut and `partly` kept | **S** fragments and why-it-matched from served fields only; totals; D: ties by rank |
| linked: `recordsLinking`, a picker with no words, `hostIdsLinkedFor` | every record of each kind with a linked relation | far changes in history, link pickers, host windows | (b) X; a picker's first page from K | S: far ids are questions, not answers |
| `walkLinkedRecord`, `readHostWindow` | already capped or windowed | linked records, host-kept kinds | (a), and the model for 0.4 | |
| `pastOf`, history ticks and words | `log.all()`, folded from an epoch or a mark | the past bar, history | (b) the paged log; fold from the nearest kept mark; (c) a far past opens as a job | D: mark trust |
| `catalogOf`, `aiContextOf` | far kinds and every message | inline AI, agent context | (c) a capped first page from K and T; messages from F (room, rank) | S |
| tidying `suggest`, tools' tidy | whole kinds, compared in pairs | tidy suggestions | (e) a sweep with a cursor; candidate pairs from T | D: pair order |
| jobs, workflow policies | a kind filtered and sorted | job lists, workflows | (b) F and R; (c) paged | |
| subscriptions | ops only | notifications | (a) | |
| rooms, mentions, unread | every message | chat, unread counts | (b) F (room) and R, paged | S: room sight |
| publishing | `log.all()`, a snapshot at a seq | publish, readers served at a seq | (b) the paged log; the published base kept per epoch | |
| CSV import | the whole kind, to match rows | import | (b) F on the match key | |
| sync connections | every record, to match external ids | Todoist, calendar, Notion | (b) F on external ids; the log page since the cursor | |
| arrangement, coverage, covers | every link, whole kinds | coverage, filters through links | (b) E | |
| `describe_place`, existing views | whole kinds per lens | agents | (c) a page with counts from N and F | S |
| `sceneDistricts`, `sceneThumbnail` | counts already | app pictures, cards | (d), fed sighted counts | S |
| `cityMap`, roads | the declaration | the map | (a) | |
| `placesOf`, JSON Schema, compose, revisions | the declaration or one list | places, exports | (a); a list's CSV becomes (e) a streamed job | |

### 3.2 Layout, react and render: the scene

| Consumer | Reads whole, and why | Surface | 0.4 | Risk |
|---|---|---|---|---|
| `layout` | every record, twice: focus groups, districts' members, retired counts | the scene at every level | (f) districts from N (current and retired from F), with the records brought forward per lane (section 4) | D, S |
| `relatedNodes` | every link, to find one focus's neighbors; a raised kind reads every record | Nearby | (a) E for neighbors, capped per relation, "+n" from E's count; a raised kind is a K page (c) | S on +n; D: which link names a neighbor needs a link rank |
| `connectorsFor` | every link, bundled per district pair | connectors | (d) EP between drawn districts, E for drawn records | S |
| ribbons, record links, scene lines, emphasis | every link per selection or draw | ribbons, links, emphasis | ribbons (d) EP; a record's links (a) E on chosen ids | S: ribbon widths |
| `plots.tsx` | every member's id and value in its cache key; lanes over every member | villages and lanes | (f) lanes from F counts, blocks brought forward, "+n" from the sighted count | S, D |
| `useGraph` (25 files) | every record on every change | everything React draws | (f) `useRevision`, `useKind(kind, page)`, `useRecord(id)` | |
| menus, the selected link | `allEdges().find(id)` | menus | (a) a link by id | |
| view moves, rank | the schema | | (a) | |
| render (GPU) | layout's output | | (a), bounded by what layout emits | |

### 3.3 Primitives, pages, tools, embed and guest

| Consumer | Reads whole | Surface | 0.4 | Risk |
|---|---|---|---|---|
| calendar lens | whole kinds, then a date filter | calendar | (b) F date range for the visible weeks; "+n more" per day | S |
| board and status board, arranging | whole kinds and every link | boards | (b) F lane counts and a lane page with a cursor | S |
| coverage lens | whole rows and columns, every link | coverage | (b) E and EP for the visible rows; (c) | S |
| plan lens | every record and link | plans, dependencies | (c) reach from roots under a budget | D |
| geo map lens, map panel | whole kinds, every link | map | (f) geo tiles from F: clusters with counts per tile; the panel's links from E | **S** tile counts |
| horizon filter | every record | every lens | (b) F lifecycle | |
| workbench activity, timeline, past bar | `log.all()` | activity, timeline | (b) the paged log | S |
| relation and line keys, quick relations, connections | every link | legends, quick relations | (d) EP; quick relations (a) E for the focus, capped | S |
| page "Make this better", arrange, menus, seeding | whole kinds | lists, arrange, menus | (b) K and F pages; counts from N | |
| quick ask | every record, the snapshot | the bar's find and ask | (b) T | |
| the one face (home, list, record, Nearby) | a count per district, a focus's neighbors, the first record's name | home, list, record, Nearby | counts (d), S; Nearby (a) E, capped; the first name from K | **S**, D |
| a kind's list page | the whole kind, then sort, group and filter | lists | (b) F and R page with a total (0.4.1) | S totals |
| home's Recently, the gallery | the log and whole kinds | home | (b) R by `updatedAt` | S |
| record facts | every link, kind sizes | relation counts on a page | (d) E counts and N | S |
| found pages: sitemap, `llms.txt` | every public record | search engines | (e) a generated job with paged sitemap files | S: public sight only |
| static pages, device face, visitor form | whole kinds | static export, devices, forms | static (e); device and form (b) a page | |
| tools: derive, edit, plan, providers, inline AI, suggest | every record and link, to find by name, offer acts, count | the several bar, inline AI, agents | (b) T for names; legality over the selection only (a); counts (d); insight (e) | S |
| agent reads | the whole seat snapshot, then a page of it | agent reads | (b) a K page directly | S |
| workflow runs | `log.all()` filtered by cursor | workflows | (a) a log page from the cursor | |
| guest: records handed to a "many" view | whole declared kinds | frame and script views | (f) the first page with `total`, `cut` and a `more` ask; the records boxes in sight drive the window | S totals |
| offline embed | the whole snapshot baked in | embeds | (c) a declared window, the cut said | |

### 3.4 Ship, hub, Graverse and studio

| Consumer | Reads whole | Surface | 0.4 | Risk |
|---|---|---|---|---|
| save on each write | the whole snapshot | persistence | (f) the port writes touched rows; a whole save only at a checkpoint | |
| persistence adapters `load`/`save` | the whole snapshot | every adapter | (f) becomes the storage port | |
| live protocol open | the whole seat graph and tail | a page opening | (f) 0.4.2: windows, and a seq to catch up from | S |
| kept-copy digests | the rebuilt seat snapshot | reconnect | (f) a digest per window | S |
| field revisions, presence | the whole log, every record | typing, presence | (b) revisions kept per record; presence by id | |
| the page's kept copy | the whole seat copy | offline, fast reopen | (f) a working set of windows | S |
| export, health, migrations | the whole graph and log | export, `/health`, migrations | (e) a streamed export; health from counters; migrations as paged, resumable jobs | |
| hub `factsOf` | counts, a 2,000-label sketch, neighbors per record, the last 512 ops | `describeUniverse`, the Graverse | counts (d)+S; the sketch from a K page; unlinked from N; changes by kind from N or the seat's log page | **S** counts, sketch labels, change times |
| hub in-app `find` and its summary | search, then up to 500 hits' neighbors | find everywhere | (b) a T page; the summary over the page (a) | S |
| hub `route` | every record, scored by label and date | `route` | (b) T and F date | S |
| hub `cloud` | every record of the seen kinds, sorted by `updatedAt` | Graverse points | (b) R, the first `most`; `beyond` from the count | S: beyond |
| hub `linked` | capped at 100 | far links | (a) | |
| hub shapes, the Graverse layout | the declaration and facts | the universe page | (a); an app's size from the cube root of the sighted count | S |
| studio | the declaration (small) | studio | (a), except the place preview, which becomes (c) | |


## 4. The scene, the map, Nearby and the lenses at 1,000,000 records

### What a large app looks like

The map stays the declaration's map. `cityMap` places kinds from the schema,
and counts change a plot's size, never its column or row. That already holds,
and it is the most important stability property. There are three levels. Each
record is one element, morphing continuously between them.

- **The city.** Each district is drawn from the seat's counts (D3).
  - Its lanes come from F on the kind's state field.
  - A lane draws the records **brought forward** for this seat, up to the
    plot's cap, then a **stack** labeled with the rest ("+99,984").
  - A block never stands for an unstated number; the stack says what it holds.
  - Ribbons come from EP, gated by sight as counts are.
- **Nearby.** The camera frames the record and its neighbors, read from E.
  - At most a set number per relation is drawn (24, say), chosen by the same
    bringing forward.
  - The rest are a "+n via *relation*" chip, exact by D3.
  - A neighbor not drawn at the city level rises out of its lane's stack, one
    continuous morph from the stack to its place.
- **A record's page** reads one record (a), with paged relation lists (0.4.1).

### Which records are drawn: brought forward, not frozen

The first cut froze a slot per record into the fold. The review showed why
that is wrong: the drawn window would be the oldest records for ever, a slot
number leaks a lane's hidden size, a studio change to the state field would
re-slot a whole kind, and history would need slots as they stood. So the
fold keeps no view state. Instead:

- **Brought forward** is a ranking the seat's read answers, from indexes the
  seat may read: the focus and its neighbors; the seat's own records (C);
  flagged records (V); recently changed (R by `updatedAt`); then rank. The
  lane draws its first `cap` of that ranking, and the stack holds the rest.
- **A position within the drawn lane** comes from the record's place in that
  ranking, with a stable hash of its id breaking ties, so a record that stays
  drawn keeps its place between draws.
- **Continuity:** a building's identity is the record's id at every level, so
  a record entering the drawn set rises from the stack, and one leaving sinks
  into it: one element, one morph.
- **No count leaks:** positions are ranks among what the seat is drawn, never
  a global number. The stack's label is the seat's count.
- **History** draws the past the same way from the state as it stood; there is
  no slot state to version.
- **Board columns** keep their arrangement's order (D11), not a fold order.

### Lenses

Every lens takes `{page, total, exact, asOf}` and draws "+n" honestly.

| Lens | Reads |
|---|---|
| Calendar | F date range for the visible weeks, with a count per day |
| Status board | F lane counts and a lane page in the board's arranged order, with a cursor |
| Coverage | a page of rows by columns, with E counts per cell |
| Timeline and history | log pages |
| Plan | reach from roots under a budget, the cut said |
| Geo map | tiles: clusters with counts per tile, records when zoomed in |
| Blocks and board | pages in arranged order |

### Risks

- **S:** any count a seat sees that came from a counter its sight doesn't
  lead with: district numbers, stacks, "+n via", tile clusters, ribbon widths
  and the relation legend all go through the sighted count (D3). A line's
  reason that names a hidden neighbor.
- **D:** "brought forward" must be deterministic for a seat at a seq (ties by
  id hash). "The first link to reach a record names the relationship" needs a
  link rank, which E keeps.

## 5. Relations

- **Links.** E keeps `(id, relation, direction)` with counts. `out`, `in`,
  `neighbors` and `edgesAt` page by link rank. The working set holds the links
  of touched ids.
- **Reverse relations** come from E (in). Relation lists on pages and Nearby's
  chips become pages with counts.
- **Relation counts.**
  - Per record from E; per kind pair from EP, which serves roads, ribbons,
    legends and connectors; records with no links from N.
  - All are kept on write.
  - A count shown to a seat goes through the sighted count (D3): exact from E
    where the seat sees the far kind whole or its sight leads with E, never
    from a counter over records it can't see, and never where field sight
    hides the relation.
- **Computed fields and rules that walk relations.**
  - A walk from one record stays (a) under its budget.
  - `count(in('r'))` uses E's count under the same sight gate.
  - `all('kind')` stays budgeted (c), and an app-wide fact becomes a job
    "as of seq".
  - Rules: judging only what changed needs a reverse map from a record to the
    records whose rule read it. Computed values already record their reads;
    keep them in V.
- **Links to other apps and to any record.**
  - The far value lives in a field, so X keeps far key → linking ids.
    `recordsLinking`, far changes in history and the host's linked ids read
    X, then filter by sight.
  - Far reads stay questions asked as the seat, under the existing caps.
  - The port never caches a far record's fields, only the reference.
- **Host windows** are already the right shape: windowed, with a deadline,
  read as the seat. 0.4 generalizes `readHostWindow` into the wire's window.

## 6. The Graverse and search across apps

What each app answers per question, at the cost of one page:

| Question | Answered from | Never |
|---|---|---|
| `facts` | counts per kind (N, gated by sight, else "at least"); a sketch from a K page of labels the seat may read; unlinked from N; changes by kind from N or the seat's log page | walk a kind or the whole log |
| `find` | a T page with F conditions; counts by kind (exact where the seat sees whole kinds, else "at least"); the summary over the page; a cursor | read 500,000 records |
| `route` | T on labels with F dates, the top `most` | scan every record |
| `cloud` | R by `updatedAt`, the top `most`; `beyond` = count − most | sort every record |
| `linked` | up to 100 references, as now | |

- **Budgets.** The hub's record budget drops from 500,000 to about 20,000,
  since an index read counts postings, not records. `more` and `partly` stay
  as the honest cut.
- **Search across apps** keeps its shape: prune by shape, fan out, cursor.
  Each app's part of it costs one page.
- **What Cloud keeps.**
  - Shapes, cached by the declaration's hash.
  - Facts per app and sight key, with the seq they're as of and a short life.
  - The Graverse app's own records: bookmarks, saved searches, plans.
  - Never another app's records, labels or words. The sketch stays a hash.
- **The Graverse's layout.** An app's size comes from the cube root of the
  sighted count, its clusters from `cityMap`, and its points from the cloud
  page, placed by what each app brings forward, or by R.
- **S risks:**
  - totals and counts per kind for a restricted seat;
  - sketch labels, which must come from the seat's view;
  - changes by kind, which reveal activity on hidden records unless read from
    the seat's own log;
  - the cloud's `beyond` count.


## 7. Priming in 0.3.x: no break for a host, no added memory

The first cut built most of the indexes in memory in 0.3.x and again in the
port in 0.4, raising memory before lowering it. This cut primes only what is
needed whatever the port looks like, and measures before building anything
that holds memory.

1. **The large-app suite and the differential oracle**, first
   (`feature:f-large-app-suite`). Synthetic apps at 100,000 and 1,000,000
   records with every sight variant; the oracle compares each surface's answer
   with the whole-graph answer at small sizes; time, heap and bytes budgets.
   It is the fitness function for everything after it.
2. **A fold and a checkpoint cost what they touch** (0.3.14).
3. **A live write costs what it touches**
   (`feature:f-live-write-costs-what-it-touches`): a journal for undo and
   adopt too, rules judged where a change reached, `saveTouched` on adapters.
4. **Named seams with a census.** `scanKind`, `countKind`, `edgesOf` and
   `logPage`, each call with a `reason`. A test counts the direct whole-app
   reads left per package, and the count may only go down.
5. **The port, seams and window types published as code**, with the
   conformance suite and the memory port, unused by the store yet.
6. **`store.ts` and `live-protocol.ts` split by concern**, so 0.4's work fans
   out without collisions.
7. **The sighted count**, `{count, exact, asOf}`, sight-led (D3), over today's
   memory graph: hub facts, page counts, districts and Nearby's chips use it,
   so their answers stop depending on where records live.
8. **Guest views get `total`, `cut` and `asOf`** in a "many" view's props, and
   an optional `more` ask.
9. **Limits as data** (`feature:f-limits-as-data`).
10. **Declared indexes and `unique`** in the declaration and the checker
    (D11), read by nothing yet but the checker.
11. **The inventory as data:** `docs/larger-apps-inventory.json`, one row per
    consumer, with its answer code and oracle test.

Measured before deciding, at today's 20,000-record cap: what relation and
field counters (old items 6 and 7) would cost in memory and per write. They
come into 0.3.x only if they pay for themselves at today's sizes; otherwise
they are built once, in the port.

## 8. The order for 0.4.x

| Version | What lands | Exit |
|---|---|---|
| **0.4.0** the port, and a tracer bullet | The port (D2) with SQLite and memory adapters, the conformance suite green on both. Records, links, the log and K, E, F, C, R, N over it. **One kind at 1,000,000 records through the port, a list page and a wire window, end to end**, proving D1, D2 and D3 together. Writes in groups (D4); `asOf` everywhere (D5). | D6's 0.4.0 row on the tracer kind |
| **0.4.1** paged seat reads | Every read sight-led. Find and search on T (D12). Lists, arrange, history and the log with totals and cursors; `aggregate` (D8). Hub facts, find, route and cloud on indexes. Agent reads and the catalog paged. The oracle green on every section 3 row marked (b) or (c). | the oracle, and D6's read rows at 1,000,000 |
| **0.4.2** the live wire on windows | The open declares windows: a list page, scene lanes, a record with capped neighbors, a host window. Catch-up from a seq, a digest per window, `mayRun` per record (D7). The browser holds a working set; guest views get `more`. | D6's 0.4.2 row: an app is really large |
| **0.4.3** the scene and lenses at size | Brought forward and stacks, lanes that page as you zoom, Nearby's "+n via" chips, geo tiles, calendar, board and coverage pages, every morph per element. | the scene's harnesses at 1,000,000, frame budgets held |
| **0.4.4** imports, sweeps and jobs | Import as one op (D9); index rebuild and backfill (D10); app-wide computed facts as of a seq; sweeps for rules over the whole app; sitemap, static pages, export, migrations and health as resumable jobs. | a 1,000,000-row import inside its budget and undone as one |

## Questions for review

1. **D1, sync and async:** a synchronous port on the server, and on the page a
   read that misses asks the wire at one boundary and draws again. Agreed?
2. **D2, the port's shape:** core owns every index over a small ordered-key
   port proved by one conformance suite, rather than each host implementing
   the indexes. Agreed?
3. **D6, the numbers:** are 1,000,000 records, a 64 MB working set, 20 ms per
   act and 200 acts a second on one app the right targets?
4. **D12, search:** matching a part of a word stops past 100,000 records
   unless a kind declares `search: "parts"`. Acceptable as a stated change?
5. **Section 4, stacks and bringing forward:** a lane draws the records that
   matter to this seat, then a labeled stack. Is that the right shape?
6. **Section 7, rules over the whole app:** a graph-scoped invariant that
   declares no reads is judged on open and in a sweep from 0.3.15; `unique`
   stays exact on every act. Agreed?
