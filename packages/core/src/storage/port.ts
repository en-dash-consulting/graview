import { compareKeys, decodeKey, decodeNumber, encodeKey, prefixRange, type Bytes, type Key } from "./key.js";

/**
 * THE STORAGE PORT (docs/larger-apps.md, D1 and D2): the small ordered-key
 * store a host implements, and over which core keeps records, the log and
 * every index. It is synchronous: a server's store reads it inside a step and
 * never waits (D1). A page never holds one; it holds windows the wire fills.
 *
 * Keys are bytes compared byte by byte (`compareKeys`), written by core's
 * codec (`encodeKey`), so an index's order is core's on every host. Values
 * are bytes the port stores and gives back unread. A port holds one app.
 *
 * `conformanceSuite` from `@graview/core/storage/conformance` is what a port
 * is: a host's port that passes it is one core can run over.
 */
export interface StoragePort {
  /** The value at each key, in the order asked; `undefined` where none is kept. */
  get(keys: readonly Key[]): (Bytes | undefined)[];
  /**
   * The entries whose keys lie in `[from, to)`, ascending, or descending
   * when `reverse`; at most `limit` of them (a whole number, 0 answers none).
   * An empty range (`from` at or past `to`) answers none. Core reads a
   * scan's answer whole before its next `batch`, so a port may answer a
   * lazy cursor over its store.
   */
  scan(range: ScanRange): Iterable<readonly [Key, Bytes]>;
  /**
   * Applies every write in order, all or none. With `expect`, it is refused
   * (`StorageHeadMovedError`, nothing written) unless the head kept at
   * `HEAD_KEY` is `expect.head` when the batch begins; a batch that commits
   * the log writes the next head there itself, as an ordinary put.
   * A write that is not one (a key or a value not bytes, an empty key)
   * refuses the whole batch: it throws, and nothing of it is kept. The head
   * is read inside the same transaction as the writes, so no other writer
   * commits between the check and the batch; a failure part way through
   * applying (the store's own) keeps nothing of the batch either.
   */
  batch(writes: readonly Write[], expect?: BatchExpect): void;
  /** The version of each index core wrote, by index name (`INDEX_FORMATS`), as kept at `formatKey`. */
  formats(): Record<string, number>;
}

/** A scan's bounds: `from` included, `to` not; descending when `reverse`. */
export interface ScanRange {
  readonly from: Key;
  readonly to: Key;
  readonly reverse?: boolean;
  readonly limit: number;
}

/** What a batch holds the port to: the head it must find, or nothing is written. */
export interface BatchExpect {
  readonly head: number;
}

/** One write in a batch: a key put, a key deleted, or every key in `[from, to)` deleted. */
export type Write =
  | { readonly put: Key; readonly value: Bytes }
  | { readonly delete: Key }
  | { readonly deleteRange: { readonly from: Key; readonly to: Key } };

/** Where the log's head is kept: the seq the next op takes, as `encodeNumber`. Absent is 0. */
export const HEAD_KEY: Key = encodeKey(["meta", "head"]);

/** Where the version of one index's format is kept, as `encodeNumber`. */
export function formatKey(index: string): Key {
  return encodeKey(["meta", "format", index]);
}

const FORMATS = prefixRange(["meta", "format"]);

/**
 * ANOTHER WRITER GOT THERE FIRST. The head the batch expected is not the
 * head the port keeps; nothing of the batch was written. The store hearing
 * this is no longer the app's one writer (D4) and reopens from storage.
 */
export class StorageHeadMovedError extends Error {
  constructor(
    readonly expected: number,
    readonly found: number,
  ) {
    super(`The port's head is ${found}, not ${expected} as this writer last knew it: another writer committed, and nothing of this batch was written.`);
    this.name = "StorageHeadMovedError";
  }
}

/** The head a port keeps, read through its own `get`: what a host's `batch` compares `expect.head` with. */
export function keptHead(port: Pick<StoragePort, "get">): number {
  const kept = port.get([HEAD_KEY])[0];
  return kept === undefined ? 0 : decodeNumber(kept);
}

/** How many batches this process has begun on any port: what a head read earlier in a turn is read again after (`PortStore`). */
let BATCHES = 0;
/** @internal A batch begun on a port, by a store or by a port's own `batch` (`holdExpect`). */
export const batchBegun = (): void => void BATCHES++;
/** @internal How many batches this process has begun on any port. */
export const batchesBegun = (): number => BATCHES;

/** Refuses a batch whose expected head is not the port's: call it inside the batch's transaction, before any write. */
export function holdExpect(port: Pick<StoragePort, "get">, expect: BatchExpect | undefined): void {
  BATCHES++;
  if (expect === undefined) return;
  const found = keptHead(port);
  if (found !== expect.head) throw new StorageHeadMovedError(expect.head, found);
}

/** The formats a port keeps, read through its own `scan`: what a host's `formats()` answers. */
export function formatsOf(port: Pick<StoragePort, "scan">): Record<string, number> {
  const formats: Record<string, number> = {};
  for (const [key, value] of port.scan({ ...FORMATS, limit: Number.MAX_SAFE_INTEGER })) {
    const name = decodeKey(key)[2];
    if (typeof name === "string") formats[name] = decodeNumber(value);
  }
  return formats;
}

function isBytes(value: unknown): value is Uint8Array {
  return value instanceof Uint8Array;
}

function key(value: unknown, what: string): Key {
  if (!isBytes(value)) throw new TypeError(`A ${what} is bytes (a Uint8Array).`);
  if (value.length === 0) throw new RangeError(`A ${what} is at least one byte.`);
  return value;
}

/**
 * Every write of a batch checked before any is applied, copied so a caller
 * that changes its arrays afterwards changes nothing kept: a port applies
 * what this answers, and a batch that holds one bad write is refused whole.
 */
export function checkedWrites(writes: readonly Write[]): Write[] {
  if (!Array.isArray(writes)) throw new TypeError("A batch's writes are a list.");
  return writes.map((write, i) => {
    if (write === null || typeof write !== "object") throw new TypeError(`Write ${i} is not a write.`);
    if ("put" in write) {
      if (!isBytes(write.value)) throw new TypeError(`Write ${i} puts a value that is not bytes (a Uint8Array).`);
      return { put: Uint8Array.from(key(write.put, "key")), value: Uint8Array.from(write.value) };
    }
    if ("delete" in write) return { delete: Uint8Array.from(key(write.delete, "key")) };
    if ("deleteRange" in write && write.deleteRange !== null && typeof write.deleteRange === "object") {
      if (!isBytes(write.deleteRange.from) || !isBytes(write.deleteRange.to)) throw new TypeError(`Write ${i} deletes a range whose bounds are not bytes.`);
      return { deleteRange: { from: Uint8Array.from(write.deleteRange.from), to: Uint8Array.from(write.deleteRange.to) } };
    }
    throw new TypeError(`Write ${i} is not a put, a delete or a deleteRange.`);
  });
}

/** A scan's bounds checked: keys are bytes, the limit a whole number. Answers whether the range holds nothing. */
export function checkedScan(range: ScanRange): { readonly empty: boolean } {
  if (!isBytes(range.from) || !isBytes(range.to)) throw new TypeError("A scan's bounds are bytes (Uint8Arrays).");
  if (!Number.isInteger(range.limit) || range.limit < 0) throw new RangeError(`A scan's limit is a whole number, not ${String(range.limit)}.`);
  return { empty: range.limit === 0 || compareKeys(range.from, range.to) >= 0 };
}
