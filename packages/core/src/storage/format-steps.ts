import { isArchived } from "../graph/archived.js";
import type { GraphEdge } from "../graph/types.js";
import { decodeRecord, decodeTotals, fieldEntries, json, KEPT_INDEXES, makerKey, parsed, Pending, text } from "./kept.js";
import { decodeKey, decodeNumber, encodeKey, encodeNumber, prefixRange, type Bytes, type Key, type KeyRange } from "./key.js";
import { INDEX_FORMATS, layout, type IndexName } from "./layouts.js";
import { formatKey, keptHead, type Write } from "./port.js";
import type { PortStore } from "./port-store.js";
import { PortNotReady } from "./not-ready.js";
import { holdMigrationWritesOver } from "./migration-hold.js";

/*
 * HOW EACH KEPT INDEX IS READ IN THE FORMAT BEFORE THIS VERSION'S
 * (docs/storage-port.md, D10). A version that bumps an index's format
 * (`INDEX_FORMATS`) says here how a port written in the format before it
 * still opens: read as it was, and what the store does meanwhile without
 * what the new format adds. Where the new format's part can be built from
 * what the port already holds, it says how, a page at a time, and
 * `stepIndexRebuild` builds it in steps a host takes between requests,
 * resumable from wherever the last one stopped; once it is whole, the
 * index's format is written, and the store reads it as this version keeps
 * it. Until then the old format's reads answer, so a read is the same
 * mid-way as before the first step.
 *
 * A path is kept for the format right before the current one only: a port
 * two formats behind is built again from the log. Bumping an index means
 * moving its path to the format it bumps from
 * (`tests/every-kept-index-format-says-how-the-one-before-it-is-read.test.ts`
 * fails until it does). A path with steps holds the new format's part apart
 * (`added`), under keys the old format's reads never read, and the store's
 * writes keep that part in the old format too, so what the steps have
 * built stays right while they go on.
 */

/** How the new format's part is built from what a port written in the format before holds. */
export interface IndexSteps {
  /** The range the steps read, in key order, a page at a time. */
  readonly over: KeyRange;
  /** The writes one entry of that range adds to the new format's part: puts, nothing else. */
  readonly entry: (pending: Pending, key: Key, value: Bytes) => readonly Write[];
  /** The ranges only the new format keeps: what a port written in the format before lacks, and what the steps build. */
  readonly added: readonly KeyRange[];
}

/** How a port written in the format before this version's is read. */
export interface FormatPath {
  /** What the store does meanwhile, without what the new format adds. */
  readonly meanwhile: string;
  /** How that part is built in steps; none where only the log builds it. */
  readonly steps?: IndexSteps;
}

/** A table no host changes at run time: what `openPortStore` opens turns on it. */
function deepFrozen<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const one of Object.values(value)) if (!(one instanceof Uint8Array)) deepFrozen(one);
  }
  return value;
}

const PUT_EMPTY = (key: Key): Write => ({ put: key, value: new Uint8Array(0) });

/** A record set aside, read from its entry of `records`; none where it is live. */
function asideRecord(value: Bytes) {
  const record = decodeRecord(value);
  return isArchived(record.node) ? record : undefined;
}

/** The records set aside, read from `records`, each kept apart in K, C or F. */
/** What the steps read a page at a time, never whole: every record, and every link from its ends (`layout.records`, `layout.E`). */
const EVERY_RECORD: KeyRange = prefixRange(["records"]);
const EVERY_LINK_END: KeyRange = prefixRange(["E"]);

const ASIDE_FROM_RECORDS = (entry: IndexSteps["entry"], added: readonly KeyRange[]): IndexSteps => ({ over: EVERY_RECORD, entry, added });

/**
 * THE PATH FROM EACH KEPT INDEX'S FORMAT BEFORE THIS VERSION'S, by index and
 * by that format. An index at its first format has none.
 */
export const FORMAT_PATHS: Readonly<Partial<Record<IndexName, Readonly<Record<number, FormatPath>>>>> = deepFrozen({
  records: {},
  log: {},
  K: {
    1: {
      meanwhile: "A sight that follows a record set aside is judged whole (`keepsAside`).",
      steps: ASIDE_FROM_RECORDS((_pending, _key, value) => {
        const record = asideRecord(value);
        return record ? [PUT_EMPTY(layout.K.aside(record.node.kind, record.rank, record.node.id))] : [];
      }, [layout.K.allAside()]),
    },
  },
  C: {
    1: {
      meanwhile: "A sight that follows a record set aside is judged whole (`keepsAside`).",
      steps: ASIDE_FROM_RECORDS((pending, _key, value) => {
        const record = asideRecord(value);
        const maker = record ? pending.get(makerKey(record.node.id)) : undefined;
        return record && maker !== undefined ? [PUT_EMPTY(layout.C.aside(text(maker), record.node.kind, record.rank, record.node.id))] : [];
      }, [layout.C.allAside()]),
    },
  },
  E: {
    3: {
      meanwhile: "An act that makes a link carrying its own id is refused as not ready (`PortNotReady`) until E is built, since only E built says whether another link holds that id (`keepsLinkIds`).",
      steps: {
        over: EVERY_LINK_END,
        // Each link once, from the end it is made from.
        entry: (_pending, key, value) => {
          const tuple = decodeKey(key);
          if (tuple[3] !== "out") return [];
          const edge = parsed<GraphEdge>(value);
          return edge.id === undefined ? [] : [{ put: layout.E.linkId(edge.id), value: json([tuple[4], edge]) }];
        },
        added: [layout.E.linkIds()],
      },
    },
  },
  F: {
    2: {
      meanwhile: "A sight that follows a record set aside is judged whole (`keepsAside`).",
      steps: ASIDE_FROM_RECORDS((pending, _key, value) => {
        const record = asideRecord(value);
        return record ? [...fieldEntries(pending, record).values()].map((one) => PUT_EMPTY(one.key)) : [];
      }, [layout.F.allAside()]),
    },
  },
  S: { 1: { meanwhile: "The log is trimmed only once every seq S names is pinned, which the first trim does in steps (`trimLog`)." } },
  // The totals move with every write, which a port in format 1 does not make: only the log builds them.
  N: { 1: { meanwhile: "The app is not held to limits (`keepsTotals`): a host that asks for them is refused." } },
});

/** The path a port written in `format` of `index` opens by, where it has one. */
export function formatPathOf(index: string, format: number): FormatPath | undefined {
  const paths = (FORMAT_PATHS as Readonly<Record<string, Readonly<Record<number, FormatPath>> | undefined>>)[index];
  return paths !== undefined && Object.hasOwn(paths, format) ? paths[format] : undefined;
}

/** Where the steps of an index's build into `format` (this version's, by default) stopped: the last key they read. Named by the format, so what a build into another left behind is never resumed. */
export const rebuildCursorKey = (index: IndexName, format: number = INDEX_FORMATS[index]): Key => encodeKey(["meta", "rebuilt", index, format]);

/** The indexes a port keeps in the format before this version's whose new part is built in steps, in the order they are built. */
export function indexesToRebuild(store: Pick<PortStore, "formats">, formats: Record<string, number> = store.formats()): readonly IndexName[] {
  return KEPT_INDEXES.filter((index) => {
    const format = formats[index];
    return format !== undefined && format < INDEX_FORMATS[index] && formatPathOf(index, format)?.steps !== undefined;
  });
}

/** What a step reads and writes of a store opened through its port, of any schema. */
export type SteppedStore = Pick<PortStore, "port" | "formats" | "shape" | "formatsMoved" | "keepsTotals">;

/** What one step of building an index again did. */
export interface IndexRebuildStep {
  /** The index the step built; none where nothing was left to build. */
  readonly index?: IndexName;
  /** The entries it read. */
  readonly read: number;
  /** Whether that index is now kept in this version's format. */
  readonly done: boolean;
  /** The indexes still to build, this one among them where it is not done. */
  readonly left: readonly IndexName[];
}

/** How many entries a step reads at most, and how long it reads, unless the host says: short enough that a step, which holds the port while it runs, keeps a request waiting no longer than a moment. */
export const STEP_ROWS = 1000;
export const STEP_WALL_MS = 1000;
/** How many entries a step reads at a time, between looks at the clock. */
const STEP_PAGE = 100;

/** @internal How many entries the steps of an index have read so far. */
export const rebuildReadKey = (index: IndexName, format: number = INDEX_FORMATS[index]): Key => encodeKey(["meta", "rebuilt-read", index, format]);

/**
 * ONE STEP OF BUILDING AN INDEX AGAIN IN THIS VERSION'S FORMAT: the next
 * entries the first index left to build reads (`indexesToRebuild`), from
 * where the last step stopped, at most `limit` of them and for no longer
 * than `wallMs` (it looks at `now` between pages), and what they add to its
 * new part, written in one batch held to the head the step read, with where
 * it stopped; or, at the end of what it reads, the index's format. Beside
 * the entries it reads, it reads one key for each record set aside that
 * names who made it, and the key it stopped at. A step moves no head, so a
 * host takes one between acts, in another invocation as well. Throws
 * `StorageHeadMovedError`, writing nothing, where another writer committed
 * while it read: take the step again.
 */
export function stepIndexRebuild(store: SteppedStore, { limit = STEP_ROWS, wallMs = STEP_WALL_MS, now = Date.now }: { readonly limit?: number; readonly wallMs?: number; readonly now?: () => number } = {}): IndexRebuildStep {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError(`A step reads at least one entry, not ${String(limit)}.`);
  if (!(wallMs > 0)) throw new RangeError(`A step reads for some time, not ${String(wallMs)} ms.`);
  const port = store.port;
  // Nothing is built over a port while a change to the app holds its writes.
  holdMigrationWritesOver(port);
  // The formats read once: the index and its path are those of one reading.
  const formats = store.formats();
  const index = indexesToRebuild(store, formats)[0];
  if (index === undefined) return { read: 0, done: true, left: [] };
  const steps = formatPathOf(index, formats[index]!)!.steps!;
  const started = now();
  const head = keptHead(port);
  const [cursor, readBefore] = port.get([rebuildCursorKey(index), rebuildReadKey(index)]);
  let from = cursor === undefined ? steps.over.from : past(cursor);
  const pending = new Pending(port, store.shape);
  const writes: Write[] = [];
  let read = 0;
  let last: Key | undefined;
  let done = false;
  while (read < limit) {
    const ask = Math.min(STEP_PAGE, limit - read);
    const page = [...port.scan({ from, to: steps.over.to, limit: ask })];
    for (const [key, value] of page) writes.push(...steps.entry(pending, key, value));
    read += page.length;
    if (page.length > 0) from = past((last = page.at(-1)![0]));
    if (page.length < ask) {
      done = true;
      break;
    }
    if (now() - started >= wallMs) break;
  }
  const total = (readBefore === undefined ? 0 : decodeNumber(readBefore)) + read;
  if (done) writes.push({ put: formatKey(index), value: encodeNumber(INDEX_FORMATS[index]) }, { delete: rebuildCursorKey(index) }, { delete: rebuildReadKey(index) });
  else if (last !== undefined) writes.push({ put: rebuildCursorKey(index), value: last }, { put: rebuildReadKey(index), value: encodeNumber(total) });
  port.batch(writes, { head });
  store.formatsMoved();
  // One stepper at a time is what a host runs; two side by side write the same entries, and a cursor one leaves behind after the other finished names a format no later build reads.
  return { index, read, done, left: indexesToRebuild(store) };
}

/** The first key past `key` in key order. */
const past = (key: Key): Key => Uint8Array.from([...key, 0]);

/**
 * REFUSE WHILE AN INDEX IS BUILT AGAIN: for a host that would rather say an
 * app is not ready than serve it from an index in the format before while
 * the steps go on. Throws `PortNotReady` naming the index, the entries its
 * steps have read and, for those read from the records, how many the app
 * holds where the port keeps its totals; nothing where every index is built.
 */
export function holdIndexesBuilt(store: SteppedStore, { retryAfter = STEP_WALL_MS }: { readonly retryAfter?: number } = {}): void {
  const formats = store.formats();
  const index = indexesToRebuild(store, formats)[0];
  if (index !== undefined) throw notReady(store, index, formats, retryAfter);
}

/** @internal That `index` is being built in steps, with how far along it is. */
export function notReady(store: SteppedStore, index: IndexName, formats: Record<string, number> = store.formats(), retryAfter = STEP_WALL_MS): PortNotReady {
  const steps = formatPathOf(index, formats[index] ?? 0)?.steps;
  const readSoFar = store.port.get([rebuildReadKey(index)])[0];
  const fromRecords = steps?.over === EVERY_RECORD;
  const of = fromRecords && store.keepsTotals() ? decodeTotals(store.port.get([layout.N.totals()])[0]).records : undefined;
  return new PortNotReady({ phase: `index ${index}`, done: readSoFar === undefined ? 0 : decodeNumber(readSoFar), ...(of === undefined ? {} : { of }), retryAfter });
}
