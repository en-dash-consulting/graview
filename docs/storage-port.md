# Writing a storage port

From 0.4 a Graview app's records, its log and every index live in its host's
storage, reached through a **storage port** (`docs/larger-apps.md`, D1, D2
and section 2). In 0.3.x the port, the key codec, the index layouts and the
conformance suite are published as code, `@graview/core/storage` and
`@graview/core/storage/conformance`, so a host can write and prove its port
before the store reads through one. Nothing in the store uses a port yet.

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
read back whole and in pages, every byte round-tripping in a key, and copies
on the way in and out. Without a test runner, `checkStoragePort(makePort)`
answers which claims held and which broke, with why.
