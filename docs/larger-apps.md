# Larger apps: the 0.4 design

**Status:** a draft for review. No 0.4 code starts until it is agreed. 0.3.x
ships the priming in section 7 that breaks no host.

Today every Graview app is one store held whole in memory: the graph, and the
log since the horizon. A host caps it (Graview Cloud at 20,000 records and a
32 MB tail in a 128 MB process). 0.4 lets an app reach 100,000 to 1,000,000
records. A **storage port** keeps records, indexes and the log in the host's
storage, and the store holds only a bounded working set. Every surface that
reads the whole app today must keep working, and each must say honestly when
it shows part of the app.

This document lists every place that reads the whole app, and what each does
in 0.4. It pays most attention to three areas:
- the scene, the map and Nearby;
- relations;
- the Graverse and search across apps.

It was read from `main` at 0.3.13.

## 1. What shapes the design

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

## 2. Indexes the port keeps

| Index | What it holds |
|---|---|
| **K** kind scan | The ids of a kind in fold order (the kept rank), with a cursor. |
| **E** edges in and out | `(id, relation, direction) → ids`, with a count. |
| **EP** kind-pair counts | `(fromKind, relation, toKind) → n`. |
| **F** field index | `(kind, field, value) → ids` by rank, with a count per value. It covers state, lifecycle, enum, date (range), external id (prefix) and geo (tile) fields. |
| **C** creators | `seat → ids made`, for `own` sight and `mine`. |
| **T** tokens | Posting lists per `(kind, field)`, so field sight can drop a field's words. |
| **R** order | The rank column, and an `updatedAt` order. |
| **P** positions | `(kind, lane) → slot` for each record, assigned in the fold (section 4). |
| **X** far references | A linked field's far key → the ids that link it. |
| **V** violations | Rule → subject ids, kept as the store judges. |
| **N** counters | Per kind; per kind and lifecycle; records with no links; last change per kind; touch weight per record. |

## 3. Inventory

### 3.1 Core: graph, store, rules, computed values, sight

| Consumer | Reads whole, and why | Surface | 0.4 | Risk |
|---|---|---|---|---|
| `Graph.applyPrimitives` and `preview` | a snapshot as rollback; preview copies the graph | every write, plan previews | (f) a journal of what was touched; preview over an overlay | |
| store write path (acts, undo, adopt) | a rollback snapshot | every act and undo | (f) the same journal | |
| `violations` and `invariants/engine.evaluate` | every record per rule, cached by revision, which every write changes | problem counts, flags, an act's `when` | (f) judge touched records and the records that read them (computed values already record their reads); rules over `all()` become a sweep; results kept in V | D: violation order |
| `validateGraph`, `integrity.verify` | hashes the whole snapshot and folds the whole log | open with verify, health | (e) a rolling hash kept per page; verify as a job | |
| `countPast`, declines, binding (log walks) | `log.all()` at open and on some acts | open, binding, declines | (b) facts kept at the horizon checkpoint plus the tail page | |
| seat view `count`, `size`, `allNodes`, `snapshot` (`seen.ts`) | the whole kind, filtered by sight | every count a restricted seat sees | (b)+(c): exact from N only when the seat sees every record of the kind; otherwise from C (own), E (via) or F (where); `follows` and `reachedFrom` say "at least n" | **S** central |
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
| `layout` | every record, twice: focus groups, districts' members, retired counts | the scene at every level | (f) districts from N (current and retired from F), with the first few per lane from P | D, S |
| `relatedNodes` | every link, to find one focus's neighbors; a raised kind reads every record | Nearby | (a) E for neighbors, capped per relation, "+n" from E's count; a raised kind is a K page (c) | S on +n; D: which link names a neighbor needs a link rank |
| `connectorsFor` | every link, bundled per district pair | connectors | (d) EP between drawn districts, E for drawn records | S |
| ribbons, record links, scene lines, emphasis | every link per selection or draw | ribbons, links, emphasis | ribbons (d) EP; a record's links (a) E on chosen ids | S: ribbon widths |
| `plots.tsx` | every member's id and value in its cache key; lanes over every member | villages and lanes | (f) lanes from F counts, blocks from P, "+n" exact or "at least" | S, D |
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

## 4. The scene, the map, Nearby and the lenses at 100,000 records

### What a large app looks like

The map stays the declaration's map. `cityMap` places kinds from the schema,
and counts change a plot's size, never its column or row. That already holds,
and it is the most important stability property. There are three levels. Each
record is one element, morphing continuously between them.

- **The city.** Each district is drawn from counts.
  - Its lanes come from F on the kind's state field.
  - Up to the plot's cap, one block is one record.
  - Past the cap, a lane's last cell becomes a **stack**: tiers by
    `log10(lane count)`, labeled with the exact number ("+99,984"), or
    "at least 2,000" for a seat whose sight is restricted.
  - A block never stands for an unstated number; the stack says what it holds.
  - The district's count is the seat's count. Ribbons come from EP.
- **Nearby.** The camera frames the record and its neighbors, read from E.
  - At most a set number per relation is drawn (24, say).
  - The rest are a "+n via *relation*" chip. n is exact only where the seat
    sees the far kind whole; otherwise it says "at least".
  - Every framed neighbor has a building. It stands at its **home slot**
    when that slot is in the drawn window. Otherwise it is drawn rising out
    of its lane's stack, one continuous morph from the stack to its slot.
- **A record's page** reads one record (a), with paged relation lists (0.4.1).

### Positions that hold without the whole app

Today a record's place is its rank in id order among current members. That
shifts when a smaller id arrives, and a record past the cap has no place at
all.

The proposal is the **P index: slots kept in the port.**
- In the fold, each record gets a `(lane, slot)` in its kind: the smallest
  free slot in its lane, taken in log order.
- A removed record frees its slot. A state change moves the record to a slot
  in its new lane: an honest, animated move.
- Slots come from the fold in log order, so every replica and every replay
  agrees, and each costs what it touches.
- A lane's drawn window is slots `[0, cap)` plus the stack. Deeper in, the
  tile at `(lane, slot / 64)` pages in.
- A building's id is the record's id at every level, so every morph is one
  element.

Placing by a hash of the id was considered. It needs collision probing that
depends on the other records, so it isn't independent after all, and it
clumps. A hash seeds only the order of slots inside a fresh tile.

The same slots carry the map panel, board columns (a slot is the order in its
column) and the Graverse's points.

### Lenses

Every lens takes `{page, total, exact}` and draws "+n" honestly.

| Lens | Reads |
|---|---|
| Calendar | F date range for the visible weeks, with a count per day |
| Status board | F lane counts and a lane page with a cursor |
| Coverage | a page of rows by columns, with E counts per cell |
| Timeline and history | log pages |
| Plan | reach from roots under a budget, the cut said |
| Geo map | tiles: clusters with counts per tile, records when zoomed in |
| Blocks and board | pages |

### Risks

- **S:** any count a seat sees that came from a counter rather than its
  sight. That means district numbers, stacks, "+n via", tile clusters,
  ribbon widths and the relation legend. Also a line's reason that names a
  hidden neighbor.
- **D:** slots must be part of the fold and kept, never recomputed per client.
  "The first link to reach a record names the relationship" needs a link rank.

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
  - Showing one to a seat requires that the seat sees every record of the far
    kind and that no field sight hides the relation. Otherwise the count runs
    over the seat's page and says "at least".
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
  page, placed by the app's P slots or by R.
- **S risks:**
  - totals and counts per kind for a restricted seat;
  - sketch labels, which must come from the seat's view;
  - changes by kind, which reveal activity on hidden records unless read from
    the seat's own log;
  - the cloud's `beyond` count.

## 7. Priming in 0.3.x, with no break for a host

Already filed: 0.3.14 makes a fold and a checkpoint cost what they touch.
`feature:f-live-write-costs-what-it-touches`, `feature:f-limits-as-data` and
`feature:f-large-app-suite` follow.

1. **Named seams with a census.** Route every `allNodes`, `allEdges`,
   `nodesOfKind`, `snapshot` and `log.all` through these seams, each call
   with a `reason`:
   - `scanKind(kind, {budget, order, reason})`
   - `countKind(kind, {seat})`
   - `edgesOf(id, relation, direction, page)`
   - `logPage(from, n)`

   A test counts the direct calls left per package, and the count may only go
   down.
2. **Writes cost what they touch.** A journal replaces snapshot rollbacks in
   the graph and in the store's apply, undo and adopt. An optional
   `saveTouched(scope, diff, ops)` on adapters, which ship uses when present.
3. **Rules judged where a change reached.** Judge touched records and the
   records that read them, keep V, and run rules over `all()` as sweeps.
4. **Ranks kept.** Ranks are written into the snapshot format, in a stamped
   format change as checkpoints had. Every "first N" breaks ties by rank, then
   by id.
5. **Position slots.** `(lane, slot)` as an index the graph keeps, set by the
   fold. Villages and lanes draw from slots, and plots' "first" becomes the
   set brought forward. The picture moves once when this ships, with a note.
6. **Relation counters.** E counts and EP in the graph. `count(in())`, the
   relation key, connectors, ribbons, record facts and the hub's unlinked fact
   read them.
7. **Field-value counters** for state, lifecycle and enum fields, so lanes and
   current and retired counts need no walk. Date lifecycles keep a sorted list.
8. **Log counters** kept on append: touch weights, the last change per kind,
   field revisions per record. `log.all()` leaves search, home and the wire.
9. **The far-reference index X** in the graph.
10. **A sighted count**, returning `{count, exact}` and gated by whether the
    seat sees every record of the kind. Hub facts, page counts, districts and
    Nearby's chips use it.
11. **React:** `useRevision`, `useKind` and `useRecord`, with the 25
    `useGraph` callers moved over. Plots' cache key stops listing members.
12. **The wire:** sighted changes computed from the touched ids through the
    seat's lens, not from a rebuilt snapshot; a digest per kind for kept
    copies.
13. **Guest:** `total` and `cut` in a "many" view's props now, and an
    optional `more` ask.
14. **Limits as data:** one `limits` object (scan budget, page size,
    neighbors per relation, stack cap, cloud points, find records), surfaced
    in describe and in check.
15. **The nightly large-app suite:**
    - synthetic apps at 100,000 and 1,000,000 records, with sight variants
      (own, via, where, follows);
    - no whole-app read per act, and bounded reads per open, find, scene and
      Nearby;
    - p95 time and bytes per op, and a heap ceiling;
    - layout and wire bytes per window;
    - a sight check comparing counters with sighted answers.

## 8. The order for 0.4.x

| Version | What lands |
|---|---|
| **0.4.0** the port and the paged graph | Records and links; the R, E/EP, K, F, C, X, P, N and V indexes; the log tail by seq. A bounded working set behind `GraphReading` and `GraphReader`. The seams from section 7 become budgeted scans. A SQLite adapter, with the memory adapter as the reference. Writes touch only rows. |
| **0.4.1** paged seat reads | Find and search on T. Lists, arrange, history and the log with totals and cursors. Sight filtered before counting, and `{exact or at least}` everywhere. Hub facts, find, route and cloud on indexes. Agent reads and the catalog paged. |
| **0.4.2** the live wire on windows | The open declares windows: scene tiles (kind, lane, slot range), a list page, a record with capped neighbors, a host window. Catch-up from a seq and a digest per window. The browser holds a working set; guest views get `more`. |
| **0.4.3** the scene and lenses in levels | Stacks, tiles that page in as you zoom, Nearby's "+n via" chips, geo tiles, calendar, board and coverage pages, every morph per element on P. Its window shape is designed with 0.4.2, so the scene's tiles are the wire's windows. |
| **0.4.4** sweeps and jobs | App-wide computed facts as of a seq. Rules over `all()`, tidy candidates, the sitemap, static pages, export, migrations and health as resumable jobs. |

## Questions for review

1. **Position slots.** A record keeps a home slot in its lane, set by the
   fold, so the picture is stable at any size. The picture moves once when
   slots ship in 0.3.x. Is that acceptable, or should slots wait for 0.4?
2. **Stacks.** Past a lane's cap, its last cell becomes a stack labeled with
   its number. Is that the right honest shape for "and 99,984 more"?
3. **"At least" counts.** Where a seat can't see a whole kind, a count it is
   shown says "at least n", never an exact number that a counter kept over
   records it can't see. Is "at least" acceptable on the map, in lists and in
   the Graverse?
4. **Rules over the whole app** (a graph-scoped invariant that declares no
   reads) are judged on open and in a sweep, not on every act, from 0.3.15.
   The checker says so.
