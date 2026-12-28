import type { AnySchema } from "../schema/schema.js";
import { decodeRecord, dropFarEnds, FAR_ENDS_STOPPED_KEY, keepFarEnds, linksOf, makerKept, Pending } from "./kept.js";
import { encodeNumber, prefixRange } from "./key.js";
import { INDEX_FORMATS } from "./layouts.js";
import { formatKey, keptHead } from "./port.js";
import { openPortStore, type PortStoreOptions } from "./port-store.js";

/*
 * E'S FAR ENDS BUILT AGAIN, IN STEPS (docs/storage-port.md, D10). Each
 * people kind's record keeps its links a second way, in the order of the
 * records at their far ends (`layout.E.far`), with their counts, and a
 * seat's `own` and `via` lists are read from them. A port written with E in
 * format 4 opens, and those lists are read from the records' links
 * themselves (`keepsFarEnds`) until this builds every
 * people kind's record's far ends again from its links and writes E's
 * format 5.
 *
 * Each step reads up to `limit` records in id order (one at least, with
 * every link it has: a record of many links is one step's whole work), from where the last
 * step stopped, and builds again the far ends of those that are a people
 * kind's, in one batch held to the head it read, with where it stopped. A
 * record is read by its id, which no change moves, so one written between
 * two steps is either built in a later step or kept by the writes that
 * changed it. Other writers may commit between steps; a step whose head
 * moved while it read throws `StorageHeadMovedError`, writing nothing, and
 * is asked again. A step moves no head, so a writer's batch held to the
 * head it read may commit after a step it read before: while E is in format
 * 4, every group that reads a far end writes E's format and where the steps
 * stopped back as it read them (`Pending.readingFarEnds`), so such a step
 * is undone in where the steps stopped, the last one's format 5 included,
 * and its records are built again from what the writer left.
 */

/** How many records a step reads unless asked otherwise. */
const PAGE = 1000;

/** What one step did: the records read and the people kind's records among them built again, the entries written, and whether every record has been. */
export interface FarEndsRebuilt {
  readonly done: boolean;
  readonly records: number;
  readonly built: number;
  readonly entries: number;
}

/**
 * ONE STEP OF BUILDING E'S FAR ENDS AGAIN, for a port written with E in
 * format 4. Call it until `done`; then E is in format 5, unless a writer in
 * another process that read before the last step committed after it and
 * put format 4 back: a host that writes from several processes asks again
 * after their next commits, and a call is `done` at once only where E is in
 * format 5. A port that already
 * keeps format 5, or holds nothing yet, is `done` at once. Throws, writing
 * nothing, on a port with E in a format before 4 (build the port again from
 * the app's log), on one `openPortStore` refuses, and where another writer
 * moved the head while it read (`StorageHeadMovedError`: ask again).
 */
export function rebuildFarEnds<S extends AnySchema>(options: PortStoreOptions<S>, { limit = PAGE }: { readonly limit?: number } = {}): FarEndsRebuilt {
  const { port } = options;
  const store = openPortStore<S>(options);
  const head = keptHead(port);
  const format = store.formats()["E"];
  if (format === undefined && head === 0) return { done: true, records: 0, built: 0, entries: 0 };
  if (format !== undefined && format >= INDEX_FORMATS.E) return { done: true, records: 0, built: 0, entries: 0 };
  if (format === undefined || format < 4) throw new RangeError(`This port keeps E in format ${format ?? "none"}, which lacks more than its far ends: build the port again from the app's log.`);
  const shape = store.shape;
  const pending = new Pending(port, shape);
  const stopped = port.get([FAR_ENDS_STOPPED_KEY])[0];
  // Every record, read a page at a time by its own range, never whole.
  const all = prefixRange(["records"]);
  const from = stopped === undefined ? all.from : Uint8Array.from([...stopped, 0]);
  const page = [...port.scan({ from, to: all.to, limit: Math.max(1, Math.floor(limit)) })];
  let built = 0;
  let entries = 0;
  for (const [, value] of page) {
    const record = decodeRecord(value);
    // Whatever a record kept by its far ends goes; a people kind's record keeps them again from its links.
    dropFarEnds(pending, record.node.id);
    if (!shape.people(record.node.kind)) continue;
    built++;
    entries += keepFarEnds(pending, record, makerKept(pending, record.node.id), linksOf(pending, record.node.id));
  }
  const done = page.length < Math.max(1, Math.floor(limit));
  if (done) {
    pending.delete(FAR_ENDS_STOPPED_KEY);
    pending.put(formatKey("E"), encodeNumber(INDEX_FORMATS.E));
  } else pending.put(FAR_ENDS_STOPPED_KEY, page.at(-1)![0]);
  port.batch(pending.writes(), { head });
  return { done, records: page.length, built, entries };
}
