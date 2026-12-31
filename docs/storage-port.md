# Writing a storage port

From 0.4 a Graview app's records, its log and every index live in its host's
storage, reached through a **storage port** (`docs/larger-apps.md`, D1, D2
and section 2). In 0.3.x the port, the key codec, the index layouts and the
conformance suite are published as code, `@graview/core/storage` and
`@graview/core/storage/conformance`, so a host can write and prove its port
before the store reads through one. Today's `Store` holds an app in memory
and stays every app's default; an app a host says is large can be served
through a port by `openPortStore` (0.4.0's tracer bullet, below).

## What a port is

```ts
import type { StoragePort } from "@graview/core/storage";

interface StoragePort {
  get(keys: readonly Key[]): (Bytes | undefined)[];
  scan(range: { from: Key; to: Key; reverse?: boolean; limit: number }): Iterable<readonly [Key, Bytes]>;
  batch(writes: readonly Write[], expect?: { head: number }): void;
  formats(): Record<string, number>;
}
```

- **Synchronous.** A server's store reads the port inside a step and never
  waits (D1). Durable Object SQLite, `node:sqlite` and better-sqlite3 are
  synchronous; IndexedDB is not, and a page never holds a port.
- **One app per port.** Deleting an app is one range delete over
  `EVERY_KEY`.
- **Keys are bytes, ordered byte by byte**, shorter first where one begins
  the other (`compareKeys`). Core writes every key with its codec
  (`encodeKey`), so an index's order is core's on every host. Store keys as
  BLOBs, never as text, and let the store compare them as bytes: SQLite's
  BLOB order is already this one.
- **Values are bytes** the port stores and gives back unread. An empty value
  is a value, not an absence. Give back copies: a caller that changes what it
  got must not change what is kept.
- **`scan`** answers keys in `[from, to)`, ascending or descending with
  `reverse`, at most `limit` (a whole number; 0 answers none). A range whose
  `from` is at or past its `to` answers none.
- **`batch`** applies its writes in order, all or none: a put, a delete, or
  a `deleteRange` over `[from, to)`. A write that is not one (a key or a
  value that is not a `Uint8Array`, an empty key) refuses the whole batch.
  With `expect`, the batch is refused as `StorageHeadMovedError` unless the
  head kept at `HEAD_KEY` is `expect.head`; read it with `keptHead(port)`
  inside the batch's transaction, or call `holdExpect(port, expect)` there.
  Core writes the next head in the same batch, as an ordinary put.
- **A scan may answer a lazy cursor.** Core reads a scan's answer whole
  before its next `batch`.
- **The head is checked inside the batch's transaction**, before any write,
  so no other writer commits between the check and the writes; a failure of
  the store's own part way through keeps nothing of the batch.
- **`formats()`** answers the version of each index core wrote, kept at
  `formatKey(index)`; `formatsOf(port)` reads them through your `scan`.

Core owns every index (K, E, EP, F, C, T, R, X, V, N: `layout` in
`@graview/core/storage`). Do not hand an index to a native feature of your
store, such as a full-text index: its tokenizer and order are not core's, and
the answers would stop being the same on every host.

## The two ports core ships

- `memoryPort()`: keys kept sorted in memory. For tests, and a page with no
  server.
- `sqlitePort({ database, table? })`: one `WITHOUT ROWID` table of
  `(k BLOB PRIMARY KEY, v BLOB)` over any synchronous client with `exec` and
  `prepare` (`node:sqlite`'s `DatabaseSync`, better-sqlite3). A batch is a
  savepoint, so it holds inside a host's own transaction too.

## A Durable Object's port

`sqlitePort` needs `prepare` and a savepoint, and a Durable Object's
`ctx.storage.sql` has neither, so a Durable Object host writes its own port
over `ctx.storage.sql.exec`, with the same one table of BLOB keys and
values. Its `batch` runs inside `ctx.storage.transactionSync(() => …)`:
`checkedWrites(writes)` first, then `holdExpect(port, expect)`, then the
writes; a throw inside rolls the whole batch back. Run `checkStoragePort`
inside the object (for example within `runInDurableObject` in a Workers
test) and fail the test on any claim it reports broken. A trim of the log
(`trimLog`) asks nothing more of it: each step is one `batch` of
`deleteRange` writes, each one `DELETE … WHERE k >= ? AND k < ?` through
`exec`, and a few puts, in that one transaction.

## Proving a port

Run the conformance suite in your own tests. It takes a function that makes
a fresh, empty port, and your runner's `it`:

```ts
import { it } from "vitest";
import { conformanceSuite } from "@graview/core/storage/conformance";

conformanceSuite(() => myPort(), it);
```

Each claim is a sentence: the byte order (0x00 and 0xFF, a key and its
extensions, core's tuples), scan bounds, reverse and limit, empty ranges,
puts over kept keys, deletes and range deletes, writes applied in order, a
batch with a bad write keeping nothing, `expect.head` committing and
refusing, `formats()`, a megabyte value and an empty one, ten thousand keys
read back whole and in pages, every byte round-tripping in a key, copies
on the way in and out, and core itself over the port: a seat acting on a
record it sees by `follows` or `reachedFrom` many records down a chain, and
refused one it may not see, as the store in memory does. Without a test runner, `checkStoragePort(makePort)`
answers which claims held and which broke, with why.

## An app served through its port

`openPortStore({ port, app })` serves an app through a port. It is opt-in:
nothing changes for an app opened as a `Store`. It reads the head and the
formats when it opens and nothing whole, and holds what it reads in a working
set it lets go of, least recently used first, by bytes (`workingSetBytes`,
16 MB unless said).

```ts
import { DatabaseSync } from "node:sqlite";
import { openPortStore, sqlitePort } from "@graview/core/storage";

const store = openPortStore({ port: sqlitePort({ database: new DatabaseSync("app.sqlite") }), app });
const page = store.listPage(seat, { kind: "task", limit: 50 }); // { items, cursor, count: { count, exact, asOf }, asOf, moved, partly }
const next = store.listPage(seat, { kind: "task", limit: 50, after: page.cursor });
store.apply({ name: "set-status", args: { id, status: "done" } }, { author: seat });
```

`@graview/core/storage` is what a host serving an app loads: the store, and
what opening, paging, counting, acting and undoing through it needs. Every
other part of the port is an entry of its own, so a Worker that only serves
parses none of it on a cold start. Each takes the store it works on first:

| Entry | What it adds |
|-------|--------------|
| `@graview/core/storage/windows` | `portWindows(store)` (`openWindow`, `openRecordWindow`, `catchUp`, `followWindow`, `followClock`, `closeWindow`, `onWindow`, `onRecordWindow`, `onMatched`, `openWindows`), `windowAskOf` and the live protocol's types |
| `@graview/core/storage/history` | `find(store, seat, words)`, `historyPage(store, seat, ask)`, `momentsFrom(store)` |
| `@graview/core/storage/preview` | `mayRun(store, seat, asks)`, `preview(store, acts, by)` |
| `@graview/core/storage/suggestions` | `voteSuggestion`, `acceptSuggestion`, `declineSuggestion`, `withdrawSuggestion`, `propose` |
| `@graview/core/storage/fill` | `fillFromCheckpoint(store, ask)`, `checkpointGaps(store)` |
| `@graview/core/storage/trim` | `trimLog(store, ask)` |
| `@graview/core/storage/migrate` | the migration jobs (`beginPortMigration`, `stepPortMigration`, `applyPortMigration`, `undoPortMigration`, …) and `comparePortShapes`, `portShapeOf` |
| `@graview/core/storage/rebuild` | `stepIndexRebuild`, `holdIndexesBuilt`, `indexesToRebuild`, `FORMAT_PATHS`, `rebuildFieldIndex`, `rebuildFarEnds`, `stepHistoryRebuild(port, { limit, wallMs })` |

What only some apps declare is a part the host hands `openPortStore` in
`parts`, each from an entry of its own:

| Entry | Part | What it serves |
|-------|------|----------------|
| `@graview/core/storage/arranged` | `arrangedLists` | a list asked in its declared arrangement (`listPage(seat, { kind, limit, arrangement: "declared" })`, and a window on one) |
| `@graview/core/storage/unique-within` | `uniqueWithin` | a field held unique within a seat's sight or a relation (`unique: { within: "sight" }`, `unique: { within: "team" }`), judged on every act that changes it |

```ts
import { openPortStore } from "@graview/core/storage";
import { arrangedLists } from "@graview/core/storage/arranged";
import { uniqueWithin } from "@graview/core/storage/unique-within";

const store = openPortStore({ port, app, parts: [arrangedLists, uniqueWithin] });
```

A store opened without a part fails closed: a list asked in its declared
arrangement is refused rather than served in rank order, and every act a
value held within sight or a relation judges is refused, nothing written
(`PortPartNotLoaded`, whose message names the part and its entry). What the
port keeps for such a field is written on every write either way; only the
judging is apart, so a host may load a part later on the same port. A host
that serves apps it does not know hands every part.

The store alone still refuses what it no longer carries the means to serve,
in the same words: a port a change to the app applies on (`PortNotReady`),
one half filled from a checkpoint, one written by an earlier version without
its declaration or by a later one in a format it does not read. An act that
votes on a suggestion, applied as any act, is answered by the store alone.
Its bytes are a budget ("a host serving through its storage port",
`scripts/lib/bundle-budget.mjs`) that fails if any of these parts, or the
rebuilds' steps and the comparing of two declarations' shapes, is in it
(`STORAGE_PARTS`).

It takes every option a `Store` takes, as the host would hand the memory
store: talk, chat, publishing, tidying, votes, modules, the time zones,
`mayAttach`, `refusesLinkTo`, `intelligence`, `readOnly` and the rest, each
reaching the store every act runs on (`STORE_OPTION_ROUTES` names each one,
and a field added to `StoreOptions` and named nowhere fails the build). The
host's rooms are folded into the app the port reads, so a port written
without `talk` is built again from its log to be opened with it. A kind whose
module the log last turned off is kept from every seat but the system, as the
memory store keeps it, and every open window is read again when the log says
another set (the port keeps the last set said under a key of its own). An act
runs where nothing waits, so a link `refusesLinkTo` answers with a promise is
refused through the port. `limits` is held by the port itself, against
the whole app rather than an act's working set: a change over `perOp`, or
one that would take the app past `records` or `graphBytes`, is refused whole
with a `LimitError` in the memory store's words, judged from totals the port
keeps in N (format 2: every record, set-aside ones among them, the bytes its
records and links take as JSON, and its log's bytes), and
`store.limitsUsage()` answers what the app holds from the same totals. A port
written with N in format 1 keeps no totals: it opens as before, but is
refused `limits` until it is built again from its log; an earlier version
refuses a port in format 2, since it would write without keeping the totals.
Only `records`, `graphBytes` and `perOp` are judged through a port. Ops committed as they
were made (`commitOps`) are counted, not judged. One option is refused when
handed: `hostLinksJudgedByServer`, a page's own store's. Under `publishing: { mode: "on-publish" }` a reader, who is served
what was published, is refused rather than served the head: the port keeps
the head alone.

`store.applyAll(acts, { author, via?, batch? })` and `store.undo(batches,
{ author, via?, batch? })` take what the change came through (`via`, the
host's word, recorded on each op) and a batch its asker names. A page names
the batch each of its changes lands in, so one it sends again after the
answer was lost is answered as it was made rather than made twice: the port
keeps the name beside its ops in its meta, `store.namedBatch(batch)` answers
who made it and the ops of it the log still keeps, and a second gesture
under a name the port holds is refused (`BatchNamedRefused`) with nothing
written. The name is let go of with its ops when the log is trimmed past
them. A host that lets pages name batches hands the port batch ids of its
own that no page can name (`serverBatchIds()` from `@graview/ship`), as
`portLiveProtocol`, which accepts only `batch:<tag>:<n>` and
`undo:<tag>:<n>` from a page, expects.

`store.undo(batches, { author })` takes a change back as the memory store's
own undo does, on a store of the act's size whose log is the port's from
core's undo horizon to the head: what the seat may do now judges it, over the
log as the seat sees it. The horizon is where `store.checkpoint` puts it,
the last 1,000 ops or the last 90 days, whichever keeps more (`undoHorizon`
says otherwise), and a batch behind it is refused in the same words a
compacted store uses. It reads the log back from the head that far, and no
further, and keeps what it read for the next undo. Where the port holds less
than a checkpoint would, it refuses rather than judge on less: an undo of an
undo whose first change is behind the horizon, and one that needs what a
checkpoint keeps of the ops behind it (what was declined, what stood
published).

`trimLog(store, { below, archived, pins?, step?, budgetMs?, steps? })` (`@graview/core/storage/trim`) drops
the log's ops before a horizon once the host's own archive holds them, so
the log stops growing with the app's whole history. The horizon is the
lowest of `below`, `archived` (the seq the archive holds every op before),
each pin (a seq somebody is served at or catches up from) and core's undo
horizon above, moved back to the start of a gesture it would split; the
answer says which held it (`heldBy`). It deletes in steps of at most `step`
ops (1,000), each one batch of range deletes held to the head and ending
where a gesture begins (a gesture longer than a step goes whole in one batch,
as large as when it was written), and
none past the first op kept for core's undo horizon by its days, takes at most `steps` (20) a call and starts none after
`budgetMs` (1 s; on a Worker, whose clock stands still in synchronous code,
`steps` is what bounds a call): where the log begins is kept in the port's meta
with each step, so a call stopped by its budget, a commit or a failure goes
on from there, from a host's alarm say. The log then begins there as a
compacted memory store's does (`store.horizon`, and `horizon` on every
`logPage`, which from before it answers from it): an undo of a batch before
it is refused in the horizon's words; a catch-up from before it serves every
record it held as changed; a seat's history before it is the archive's,
served through `HistoryHost.archived` (`archivedSeenBy`). Nothing else the
port keeps is the log's, so each seat is served what it was. Every op S names
(a suggestion's, a vote, a decline and the op it took back) is kept in place,
pinned under `Sp` (S's format 2), so what people declined still holds the app's
own actor and agents, in the form a store holding it behind its horizon is
handed it (its links made and broken and what it suggested, voted, accepted
or took back, not what it wrote to records). `logPage` asked from before
the horizon answers from it, so page on by `cursor` or by each op's `seq`.
Trim only once every writer of the port runs this version: an earlier one
still writing writes S's keys without their pins. Once trimmed, a port that
must be built again is built from the host's archive and the tail, not from
the port's own log. A port is written in S's format 1 and opens on an
earlier version until its first trim, which pins what S names, in steps, and
writes format 2: an earlier version refuses it from then on. A port that
keeps no suggestions by key is refused a trim; it is built again first.

`historyPage(store, seat, { before?, from?, limit?, archive? })` (`@graview/core/storage/history`) hands a seat
a page of its history, newest first back from `before` (the head unless
said) or oldest first on from `from`, as an export reads it, each change
judged for the seat where it stood, as the memory store serves the seat its
log (`logSeenBy`). Each change the port commits also keeps its moments
(`layout.H`): what it changed of each record it touches, enough to take it
back (a patch's values before it, a splice as it was made, a record it took
out), who had written what it touched, the links it made or broke, the ids
each version since has said, and its seq by its id; and now and then a copy
of a record as it stood, once its changes since the last copy hold as many
bytes as it does or 1,024 of them. So a change costs about
what it changed, a keystroke into a long text about the keystroke, and a
record as it stood is rebuilt back from the nearest copy, reading at most a
copy's worth of changes. A page is judged by key at any depth, reading a few
rows a record it touches and never the log between it and the head;
`momentsFrom(store)` says the first change kept so, and a port written
before them pages back `HISTORY_REACH` changes from the head, and a change
an earlier version wrote begins the moments again from the next. Every
change keeps its place, so a page is as long as asked wherever the log
holds it, and `earlier` and `later` are seqs alone; a page is held to the
app's `historyPage`, and one that would read more than 20,000 rows, 1,088 more
for each record or link its changes touch that the seat sees and 4 for any
other, is refused. `trimLog` takes the moments of the changes it trims after
them, in bounded steps of their own (a change that touched more records
than a step takes goes on in the next), and says `done` only once nothing
the log held of a change behind the horizon stays in the port, so a host
that trims to erase erases. Behind the
horizon a page stops there; handed the host's archive as
`archive: { ops(from, to) }`, the ops of seqs from `from` up to `to`, it
pages behind it as far as `HISTORY_REACH` changes from the head, judged
along the archive and the log as `archivedSeenBy` serves them.

Where the moments begin again above rows the port still holds — a version
that could not tell they were whole at the head (0.4.16 and older over a
port 0.4.17 wrote, which moves no mark with each change) begins them at its
own next change, and a build that keeps no history leaves its changes
without any — `stepHistoryRebuild(port, { limit, wallMs })`
(`@graview/core/storage/rebuild`) builds them again below, a step a call
between requests, as `stepIndexRebuild`'s: down from where they are whole,
at most `limit` rows (1,000) for no longer than `wallMs` (1 s), each
change's moments found kept by its trail or, for a change that kept none,
written again from the log as the store writes them, from the records it
touched as the moments above it say they stood just after it, and a copy
of a record a copy's worth of changes apart, so neither the steps nor a
page later read more than that of one record. It moves
where the moments begin down only to a change they are whole from, in
batches held to the head it read, so a step a change got ahead of throws
`StorageHeadMovedError` and is taken again, keeping what it wrote. It
answers `{ done, from, head, checked, rewritten, read, stopped? }`: `from`
is what `momentsFrom` says after it, and once `done`, `stopped` says where
the history stops short of the first change and why (`log-start`, where a
trim began the log; `change-missing`, a change the log does not hold;
`writers-unknown`, a change that kept no history and changed or took out
a record whose writers neither the port nor the log near it says), in words a host may show its staff.
A port whose history is whole from where its log begins is answered `done`
and written nothing. Where a change written again kept nothing of the order
a fingerprint reads, that order is said whole no further back than before:
`stepSnapshotOrder` builds it again before a fingerprint is taken.

`snapshotHashStep(port, { cursor?, entries? })` takes core's `snapshotHash`
of the graph a port holds a page of records and links at a time, handing
back a cursor that carries the hash's state until it is `done` with the
`hash`; `snapshotHashOf(port)` runs every step. A step refuses once the head
moved since the hash began. The port keeps its records and links in the
order the hash reads them (`layout.Z`); a port written before that builds
it with `stepSnapshotOrder(port)` in steps, as a trim's are, until
`keepsSnapshotOrder(port)`, and so does one an earlier version changed since.

`fillFromCheckpoint(store, { checkpoint, incomplete?, step?, steps?, budgetMs? })` (`@graview/core/storage/fill`)
fills a fresh port from a memory store's checkpoint (`store.checkpoint()`)
where the ops behind it are in the host's archive, or were written under an
older declaration and cannot be replayed; then the host commits the ops
after it (`commitOps`), a page at a time. The port then holds what a port
that replayed the whole log and was trimmed at the checkpoint's seq holds:
each record and link with every index entry and count, the records set
aside apart, who made each record, whom each seat is bound to (and, kept
apart, whom a seat was bound to before it where that binding has ended, so
who made or touched a record is said as that person), what each
record taken out was, the names a record's required fields hold, the
modules on, the head at the checkpoint's seq and the log beginning there
(`horizon`), and the same ops from there on. What only the archived ops
say is not the same bytes: a record's rank and a link's rank are their
places in the checkpoint's order, not the numbers the log drew (the same
order, so every list and cursor reads alike); a record keeps who wrote each
field naming a record, as the checkpoint keeps it, not the ops that wrote
it; the seq a record or a kind last changed at is the one before the
checkpoint's; and the ops a trim keeps in place behind its horizon for S,
S's keys for them and who wrote the fields of a record taken out are not
there. What people declined behind it
(`Epoch.declines`) is kept by what each decline means, under `meta`, and
handed to every act as its checkpoint's, so the app's own actor and agents
are held to it as a memory store opened on the checkpoint holds them; a
stop lifted after the checkpoint moves its decline aside, as the lift in a
memory store's log does. It
fills in steps of about `step` rows (1,000), each one `batch` held to head
0 (a record or a link never split), at most `steps` (20) a call and none
begun after `budgetMs` (1 s); where it stands is kept in the port's meta,
so a call stopped by its budget or by a failure goes on from there with
the same checkpoint. Until it says `done`, the port serves nothing and
commits nothing; a store opened on the port before it was filled, the
one that filled it included, says to open the port afresh, which serves it. Refused before anything is
written: a port that holds anything, and a checkpoint of kinds or links the
declaration does not have. A checkpoint `store.checkpoint` writes says it
keeps every part (`whole`); one that does not (written before it said so,
or handed over in part) is refused, naming the parts it lacks (`creators`,
`removed`, `writers`, `bound`, `declines`, `far`, `published`), unless the
host passes `incomplete: true`. Then the port knows only what the
checkpoint keeps, as a memory store opened on it does: without `removed`, a
string naming a record of a kind the app declares and no record the port
holds is judged as a record of that kind taken out, so a seat that may not
see the kind is not told of it; without `writers`, such a field is served
cleared to whoever wrote it; without `declines`, what people declined
before it does not hold the actor. The call that finishes says what is not
carried (`said`), the port keeps it in its meta, and `checkpointGaps(store)`
says it on every open after.

What Cloud keeps for it: the checkpoint whole, as `store.checkpoint` wrote
it (its graph, `creators`, `removed`, `writers`, `bound`, `declines`,
`far`, `published`, `enabledModules`, `whole`), and every op from its seq
on. The ops behind it are the archive's, served to a seat's history through
`HistoryHost.archived`; the fill reads none of them.

What it keeps in the port, as core's key layouts: each record (with its
rank, the seq that last changed it, and who wrote its fields), who made it, the log, the head and
the formats, and the indexes K, C, E and F with their counts, and N's count
of a kind and the seq that last changed it. E is kept a second way at a
people kind's records (format 3): each link in the order of the record at its
far end, by that record's kind and rank, with a count of the live records of
each kind the links reach (each once, however many links join them), of
those each seat made, and of those each relation joins; and from format 4
each link that carries its own id, under that id. E is in format 5 now: a
port written with E in format 4 opens, and a seat's `own` and `via` lists
are read from its records' links themselves until E's path from format 4
(`FORMAT_PATHS.E[4]`) has built every people kind's record's far ends
again, as any index one format back is built: `stepIndexRebuild` takes its
steps with the rest, and `rebuildFarEnds(options, { limit })` takes E's
alone, up to `limit` records in id order a step, each held to the head it
read (`StorageHeadMovedError`: ask again), which a host runs until it
answers `done` while other writers go on committing, in this process or
another. Unlike the steps of K, C and F, which only put what an entry
says, E's delete and write a record's far ends and their counts whole. A
step moves no head, so while E is in format 4 a group that reads a far end
writes E's format, where the steps stopped and how many entries they read
back as it read them (`rebuildCursorKey("E", 5)`, `rebuildReadKey`): a step
that committed between the group's read and its commit is undone in where
the steps stopped, format 5 included, and built again
from what the group left, so `done` holds once a call answers it with
nothing left to build and no such writer behind it: a host with writers in
other processes asks again after their next commits. The steps run only
once every writer runs a version that keeps E in format 5: one before it
keeps no such fence. A port with E in format 3 is two formats back, and is
refused until it is built again from its log. F holds every field a
sight's `where` tests with `is`, on the kinds the sight names (D10), and
every field a kind declares `unique` (D11), on that kind: each live
record under its value, then its rank, with a count per value. A text is
kept by its fold, then as written, so `"File"` and `"file"` are two values
read one at a time and side by side in the fold's order (the fold folds
case and marks, trims spaces and makes each run of them one, so two names
`nameKey` calls equal fold alike and a `unique` check is one read of the
fold's range); a number by value, a
boolean, and null as themselves; a list, an object, or a text past 512
characters is not kept. A record set aside is listed in none of K, C and F,
but beside each, apart and uncounted (K and C in format 2, F in format 3):
by its kind and rank, by who made it, and under each value F keeps of it, so
a sight that follows a record reads the records set aside among those it
follows in a read or two. A port written in the formats before keeps none
apart: it opens and acts as before, and such a sight reads the holders of a
value whole. EP, T, R, X and V keep their layouts, and this version does not
write them.

Beside them it keeps what a count needs to leave out what a seat is not
served, so a count does not read the kind: the strings in each record's
required fields that can name a record, which records those name, how many
such records each kind holds, and the kind of a record taken out.

- **A string can name a record only where it could be one's id**: 1 to 200
  characters with no space or control character (as an act asks for an id,
  and as every id core mints is), and not one of the choices its field is
  held to. A title or a note in words, a state, a region: none is kept, so
  an act that sets a state or renames a record in words writes four rows (the
  record, the log entry, the head, and the kind's last change).
- **A record whose id a string that is not kept may hold** (an id with a
  space, from an import; an id that is one of a required choice's options)
  is kept as such. A count of a kind that may hold that string judges each
  record as the page does, under the budget, and says "at least" where it
  is cut.
- **A port is read only under the declaration it was written under.** What
  is kept as naming a record turns on which fields are required, their
  choices, the people kinds, and the fields F keeps (a `where` sight's and
  a `unique` field's), so the port keeps them,
  and `openPortStore` refuses a port written under others: build it again
  from the log (D10). Where only the fields F keeps differ, or F is kept in
  an earlier format, `rebuildFieldIndex` writes F alone again from the live
  records of each kind it keeps a field of, read through the kind's seam,
  and from those set aside, as K lists them apart (on a port whose K is in
  format 1, which lists none apart, F stays in format 2), in one batch held
  to the head; it refuses, writing nothing, a declaration that differs in
  more. `portShapeOf(app)` says that shape from a declaration alone, and
  `comparePortShapes(written, now)` says, without opening a port, whether
  one written under the first opens under the second as it is, once F is
  built again alone, or only built again from the log, and what differs.
- **A port in the format right before this version's opens.** Each kept
  index says how its format before is read (`FORMAT_PATHS`): as it was,
  with what the store does meanwhile without what the new format adds, and,
  where that part can be built from what the port holds, how to build it a
  page at a time. `stepIndexRebuild(store, { limit, wallMs })` takes one
  step of the first index left (`indexesToRebuild`), at most `limit`
  entries (1,000) for no longer than `wallMs` (1 s), in one batch held to
  the head,
  with where it stopped kept in the port, so a host takes the steps between
  requests and across invocations; the index's format is written with the
  last. Until then the store reads the index as it was (`indexBuilt`), so reads stay right
  while an index is rebuilt; a host that would rather refuse meanwhile
  calls `holdIndexesBuilt(store)`, which throws `PortNotReady` with how far
  along it is and when to ask again. A port two formats behind is built again from
  the log. Bumping an index's format moves its path to the format it bumps
  from, and a test fails until it does.
- **A change to the app is migrated in steps** (`@graview/core/storage/migrate`).
  `beginPortMigration` and `stepPortMigration` plan it with writes open,
  as a preview. `applyPortMigration(port, { head, beforeApp, afterApp })` acknowledges
  it: from that batch to the flip the app's writes are held
  (`PortNotReady`), and the steps plan it again into rows of their own.
  Where that plan loses data the preview did not, or counts otherwise, the
  job stops, planned with the new preview, writes open. Otherwise it goes
  straight on to applying, and reads are not ready either. Each staged page
  goes through the host's `rewritePrimitives` and `judgeMisfits` and is
  committed as ops of at most `perOp.primitives`, `migration:v<version>:<n>`,
  all in batch `migration:v<version>`, the last one's intent the plan's
  words. Then what the shape changed is built again (`indexing`), and one
  batch writes the new shape, the host's `flipMeta` writes and lets the hold
  go. Every step is handed `afterApp` and the hooks, since they are
  functions and the port keeps none of them. A change is planned again with
  writes held at most `migrationReplans` times an hour (3), and the job's
  rows (`job`) are swept a step at a time where they are many. A store
  opened before the flip reads and writes nothing after it (the flip writes
  `["meta", "migrated"]`), and one opened under the declaration after is
  refused until the flip; after it, one under the declaration before is
  refused (`lastPortMigration` says what the flip wrote). The indexing
  phase builds what the change did to the shape again, through the steps
  that build an index's format, toward `portShapeOf(afterApp)`: each part
  of the kept indexes the two shapes say otherwise of (`comparePortShapes`)
  is cleared a page at a time and written again from every record and link
  the port holds, not only those the change wrote. F's fields kept under
  one shape and not the other (a `where` sight's, a `unique` field's,
  within a relation too); the names and their counts where the kinds,
  required fields or their choices differ; the people kinds' links by their
  far ends where which kinds are the people differs; and each id a required
  choice names under either shape. Seat bindings follow `$seat` alone, so
  the applied ops keep them. Reads stay not ready until the flip, so reads
  stay right while a change to the app is applied, and once flipped every
  key range is byte-equal to a port built under the new declaration from
  the first op. The hooks may be handed a page in parts, so they work
  primitive by primitive.
- **The last change to the app is taken back as a job**
  (`undoPortMigration(port, { batch, author, beforeApp, afterApp })`), for
  an app nobody wrote to since (a change that wrote no record is taken
  back by a change back, and refused here). It holds writes from the call to its flip,
  and counts among the plans made with writes held in an hour. Its steps,
  each handed `afterApp` = the app the undo gives back, read the change's
  ops from the log (`from` to `to`, as `lastPortMigration` says them), then
  every op since. Any op since (one that writes no record, a vote or a
  module turned on, among them) refuses the undo before it writes anything
  live: the job is abandoned, writes open, and its
  `refused` words say how many records changed and offer a new change back.
  Otherwise each op of the change is turned round and committed as one op
  that `undoes` it, `migration:v<version>:undo:<n>` in batch
  `migration:v<version>:undo`, with no host rewrite or judge, since what it
  puts back was there: the plan's parts last first, so what the change took
  out comes back listed in the order it was. What the shape changed is built
  again toward the app before, and the flip writes it back, with
  `["meta", "migrated"]` naming the undo, so the port then opens under the
  app before alone. The apps handed are held to the ones the change was made
  between, by what they name and the shape the port kept before it. A change
  whose ops are behind the log's horizon is refused when asked, in the
  horizon's words; `store.undo` refuses a change's batch with a pointer to
  the job; a version the app has had is never begun again (after an
  undo of version N, the next change is N+1 or later); what the change took
  out comes back after the records and links it kept, in its own order; a
  renamed kind's fields come back written by whoever wrote them before; and the trim is
  held while a change holds writes.
- **What a count leaves out is read no further than its budget.** The
  records past it are left out unjudged, as many as the kept count says, and
  the count is not exact.

- **A seat's list page leads with its sight** (D3). A seat that sees a kind
  whole reads K and is counted by N, exactly. A seat whose sights of the kind
  are only `own` and `via` reads what it made (C) and what its own record's
  links reach (E), merged in rank order, each read from the cursor: C by
  rank, and E at the seat's record by its far ends' rank. The rows a page
  reads are held to the budget, and a page cut there says `partly` and goes
  on from the last record read. The count of an `own` sight is three kept
  counts (what the seat made, the records its links reach, and the part of
  those it made) less what is withheld; a `via` sight of one relation is that
  relation's kept count less what is withheld. A seat with two records of its
  own is counted so where at most one of them reaches the kind; where both
  do, or a seat's sights name two relations, what they share is an
  intersection no count holds (D3), and it counts by reading what its streams
  reach, under the budget. A seat whose own record is not a people kind's
  reads every link of it, as before. A seat whose every sight of the kind
  carries a `where` with an `is` test F keeps reads F: the entries of each
  value its sights may show, merged in rank order from the cursor, each
  record judged by the seat's whole sight. Where each of its sights is one
  `where` test on one field and nothing else, its count is F's count of each
  value less what is withheld, exact at any size; otherwise it counts by
  reading those entries under the budget. Any other sight (an `empty` or a
  time test alone, `follows`, `reachedFrom`, sights of several shapes) reads
  the kind, each record judged by `sees`, under the budget, and answers "at
  least" (`exact: false`) and `partly` when it was cut. A count never holds a record the seat is not served; where
  judging that would read past the budget, it leaves the rest out and says
  it is not exact. Every record is served as the seat is served it: no field its
  sight keeps, and when and by whom it was touched only where nothing is
  kept from the seat, through the same steps as the memory store's seat
  lens, a field the seat wrote itself served as written (FR-55): on a page,
  in a count and in an act alike, from who wrote each field as the port
  keeps it (below).
- **Every answer says its seq** (D5). A cursor is the record's K key and
  that seq; a later page says `moved` when an op touched the kind after it.
- **Acts commit in groups** (D4). `commit(acts)` applies acts in order, seats
  taking turns, and writes every op of the group in one `batch` held to the
  head; a refused act refuses only itself. `ifUnchangedSince: seq` refuses an
  act whose records changed after that seq (`ChangedSince`). Each act runs
  on a working set of its own (the records it names, their links and the
  records at their ends, and the seat's own record), judged by the store's own
  code, so the op it writes is the op a `Store` writes. An act that reads a
  record or walks links outside its working set is run again with those
  loaded, up to 64 runs. A walk along one relation one way goes on along it
  from the records it reaches, while each holds 64 of its links or fewer, up
  to 128 records and 1 MB a chain, for the walks of an act's first two runs,
  so a record a seat sees down a chain of
  `follows` (up to 120 links, or sixty where each link is of another
  relation) is acted on in a few runs as in memory, and one it may
  not see is refused as an id nobody holds. A record whose sight is not
  settled within those is refused in the same words, seen or not: the port
  cannot tell them apart without reading further. Every store, in memory
  and over a port, judges a record's sight within 128 records asked of in
  turn; one past them is not shown, and an act on it is
  refused in the same words, seen or not. An act that lists a kind the working set does not
  hold whole is refused (`ReadsPastItsWorkingSet`). It is never judged on
  part of the app. What an act reads is read once for all its runs and held
  to `actBytes` (16 MB unless the host says): past them it is run no further
  and answered only where what it read settles it; otherwise it is refused
  (`ReadsPastItsWorkingSet`, its `actBytes` set) in words that name how much
  one act may read, so a host whose acts need more can raise it. The number
  said is the limit, never what the act read. Where its last run was itself
  refused, it is refused in that run's words. A
  record's links are read a relation one way at a time: one of 64 links or
  fewer when the record is first read, one of more only once a run walks it,
  and what was read of a record counts against `actBytes` once a run read it,
  what was read of its links once a run walked them. The first 64 strings an
  act carries are read as the records they may name; one further along once
  a run reads it. A link an act adds or takes out is judged by either end's
  links of the relation, the fewer read where neither is held, and both its
  ends are read. Links of a record no run has read yet are read ahead within
  64 KB a record, and are held for the act from its first run only for the
  record it is on; another's are held once a run reads that record or walks
  those links. `ifUnchangedSince` judges whether the seat sees
  each record the act names on the port as the group has written it, apart
  from the act's working set. A link that carries its own id is kept under it (E's
  format 4), so an act is refused an id another link holds anywhere in the
  app, and one that takes a link out by its id alone finds it, as in memory;
  a port written with E in format 4, whose far ends are still to build
  again, keeps them already. Each record keeps who wrote each of its fields (the last four writes
  of each, by op), so a seat acting on a record is served its own words as
  in memory, an undo's as the words of whoever wrote them before; a record
  written before this was kept is judged as before until it is written
  again.
- **A `unique` field is held by F** (D11). F learns which fields from the
  declaration: every field a kind declares `unique` is kept beside the
  fields `where` sights lead with, so declaring one changes what the port
  keeps, and a port written before is built again from the log. An act that
  makes a record with a value, changes it, or brings back or moves a record
  holding one is judged by the store's own code on its working set, and
  past the working set by one read of F: for a text compared as a name,
  the entries whose fold is the text's fold (`layout.F.alike`), since two
  names `nameKey` calls equal fold alike (the fold lower-cases a text
  whole first, as `nameKey` does, F's format 2); for `{ asWritten: true }`, the
  entries of the text as written; for a number, its entries. Each entry
  found is compared as the memory store compares it, so both refuse and
  allow the same acts. The group's earlier acts are read through what it
  has written so far. A `unique` text is at most 512 characters, the
  longest F keeps, and an act that writes a longer one is refused. The
  refusal (`NotUniqueError`) names the value the act wrote, never the
  record that holds it. A field held `within: "sight"` is held among the
  records the writer sees, with the field in sight, judged by the same
  sight a seat's pages are served by, as in memory. The holders it judges
  are read from where the seat's sights reach (a `where`'s values, what it
  made and what its own record links to, its credential, what links to or
  from the records of another kind it may reach, those set aside among the
  records it follows), so a write costs reads in
  what the seat may reach, not in how many records hold the value; where
  some sight has no part an index answers, the holders are read whole
  beside it and whichever ends first answers.
- **Windows** (D7, `@graview/core/storage/windows`). `portWindows(store).openWindow(seat, { kind, limit })` reads a page and keeps
  the key ranges it read it from, and the keys its count came from. A
  commit's index writes are matched against them: a window they reach reads
  its page again, one whose count alone they reach (a value's count, a
  kind's) is counted again without reading its page, and one whose drawn
  records alone were written serves those records again. A window also
  reads its page again when a commit writes a record its drawn records name,
  and, where its seat's sight turns on other records, when one they name is
  seen otherwise than it was. A window whose page was read from K, or from
  F where a `where` leads and F's counts are its count, is not read again
  when a commit moves only its own entries: each written record is placed
  from what it is now, kept where its value moved between values the seat
  sees, taken out where it left them (the records past the page's end read
  on from there), and put in at its place where it came in (the last record
  going past the end). Windows of one seat and kind read on from one cursor
  read one list, each to its own limit, so where a commit moves the longest
  one's page, each shorter one is its first records. A commit that binds a
  seat to a person, or lets one go, reads every window again; where the
  app's sights read the clock, a window is read again, on the next commit
  or when the host calls `followClock()` between commits, once the clock
  has passed the first instant at which a time test of a record its reads
  loaded can flip (or moved back). `onWindow` hears what entered, changed and
  left, and the count, and nothing when a read again moved none of them. `catchUp(seat, ask, { from, held })` answers the same for a
  page that held `held` at seq `from`.
  Windows that hold the same state (a seat's windows of one ask, opened at
  one head or read again by one commit) share it, and a commit judges that
  state once and tells each of them under its own id; each seat's binding
  is read once until a commit binds a seat, and a commit judges each
  written record once for each seat and reads a page again once for each
  seat and ask.
- **The seams** (`scanKind`, `countKind`, `edgesOf`, `logPage`) are counted
  by the reason each call names (`store.census`), as are the reads a list
  page makes.

`tests/the-tracer-bullet-answers-as-the-memory-store-does.test.ts` holds
each of these to the memory store's answer for every seat of the large-app
suite's sight variants. `scripts/tracer-bullet.mjs` measures them with a
million tasks (`docs/tracer-bullet.json`), and `pnpm verify tracer` drives a
list window in a browser.
