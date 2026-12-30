import { isArchived } from "../graph/archived.js";
import { bytesOf, decodeRecord, decodeTotals, dropFarEnds, wordsKept, WORDS_KEY, EVERY_NAMES, EVERY_NAMES_COUNT, EVERY_VAL, farSide, fieldEntries, fieldsKept, goneKey, idShaped, json, keepFarEnds, KEPT_INDEXES, linksOf, makerKept, makerKey, namingKept, Pending, rebuildCursorKey, rebuildReadKey, rebuildUnderKey, text, unkeptKey, type KeptShape, type LinkDirection } from "./kept.js";
import { splitShape } from "./port-shape.js";
import { decodeKey, decodeNumber, encodeNumber, prefixRange, type Bytes, type Key, type KeyRange } from "./key.js";
import { INDEX_FORMATS, layout, type IndexName } from "./layouts.js";
import { formatKey, keptHead, type StoragePort, type Write } from "./port.js";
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
 *
 * A step moves no head, so a writer that read before a step may commit
 * after it. A path whose steps only put what an entry says (K, C, F) stays
 * right: the writer's own writes to those keys are of what it changed, and
 * a step that would commit after a writer's change finds the head moved.
 * A path whose steps delete and write counts whole (E from format 4) is not
 * safe so: its writers read where the steps stand first and write it back
 * as they read it (`Pending.readingFarEnds`), so a step such a writer did
 * not see is taken again.
 */

/** How the new format's part is built from what a port written in the format before holds. */
export interface IndexSteps {
  /** The range the steps read, in key order, a page at a time. */
  readonly over: KeyRange;
  /**
   * The writes one entry of that range adds to the new format's part: puts,
   * nothing else, unless the path writes through `pending`, which the step
   * commits in the same batch: a path that deletes and writes counts whole
   * (E from format 4), whose writers fence the steps (`Pending.readingFarEnds`).
   */
  readonly entry: (pending: Pending, key: Key, value: Bytes) => readonly Write[];
  /** The ranges only the new format keeps: what a port written in the format before lacks, and what the steps build. */
  readonly added: readonly KeyRange[];
  /** Where what the steps build may hold entries already that no record holds now (T written under other words): cleared whole by a first step of its own, before any is read. */
  readonly clears?: boolean;
  /** About how many rows one entry read writes, where it writes many (a record's words): a step unasked reads as many fewer. */
  readonly perEntry?: number;
  /** What the last step writes beside the format, from the declaration: what the built part was built under. */
  readonly finish?: (shape: KeptShape) => readonly Write[];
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

/** About how many rows a record's words take in T: a posting and a dictionary entry for each. */
const WORDS_A_RECORD = 64;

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
    4: {
      meanwhile: "A seat's `own` and `via` lists are read from its records' links themselves (`keepsFarEnds`) until E's far ends are built again, a people kind's record at a time.",
      steps: ASIDE_FROM_RECORDS((pending, _key, value) => {
        const record = decodeRecord(value);
        // Whatever a record kept by its far ends goes; a people kind's record keeps them again, whole, from its links.
        dropFarEnds(pending, record.node.id);
        if (pending.shape?.people(record.node.kind)) keepFarEnds(pending, record, makerKept(pending, record.node.id), linksOf(pending, record.node.id));
        return [];
      }, [layout.E.allFar(), layout.E.farCounts(), layout.E.farRelationCounts()]),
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
  // T was never written in format 1: a port written before T was kept is read as keeping it so (`PortStore.formats`), and every record's words are built in steps.
  T: {
    1: {
      meanwhile: "Find reads the kinds' records themselves, a page at a time under its budget, rather than the words index (`PortStore.find`).",
      steps: {
        ...ASIDE_FROM_RECORDS((pending, _key, value) => {
          wordsKept(pending, decodeRecord(value));
          return [];
        }, [...layout.T.allWords()]),
        clears: true,
        perEntry: WORDS_A_RECORD,
        finish: (shape) => (shape.wordsSaid === undefined ? [] : [{ put: WORDS_KEY, value: bytesOf(shape.wordsSaid) }]),
      },
    },
  },
  // S in format 1 lacks only the seqs it names kept apart (`Sp`), which only a trim of the log reads: it is pinned by the first trim (`trimLog`).
  S: { 1: { meanwhile: "The log is trimmed only once every seq S names is pinned, which the first trim does in steps (`trimLog`)." } },
  // The totals move with every write, which a port in format 1 does not make: only the log builds them.
  N: { 1: { meanwhile: "The app is not held to limits (`keepsTotals`): a host that asks for them is refused." } },
});

/** The path a port written in `format` of `index` opens by, where it has one. */
export function formatPathOf(index: string, format: number): FormatPath | undefined {
  const paths = (FORMAT_PATHS as Readonly<Record<string, Readonly<Record<number, FormatPath>> | undefined>>)[index];
  return paths !== undefined && Object.hasOwn(paths, format) ? paths[format] : undefined;
}

export { rebuildCursorKey, rebuildReadKey };

/** The indexes a port keeps in the format before this version's whose new part is built in steps, in the order they are built. */
export function indexesToRebuild(store: Pick<PortStore, "formats"> & { readonly wordsStale?: () => boolean }, formats: Record<string, number> = store.formats()): readonly IndexName[] {
  return KEPT_INDEXES.filter((index) => {
    const format = builtFormat(store, formats, index);
    return format !== undefined && format < INDEX_FORMATS[index] && formatPathOf(index, format)?.steps !== undefined;
  });
}

/** The format an index is read in: T, written under other words than the declaration's reads (`PortStore.wordsStale`), as though it kept none. */
function builtFormat(store: { readonly wordsStale?: () => boolean }, formats: Record<string, number>, index: IndexName): number | undefined {
  return index === "T" && formats["T"] === INDEX_FORMATS.T && store.wordsStale?.() === true ? INDEX_FORMATS.T - 1 : formats[index];
}

/** What a step reads and writes of a store opened through its port, of any schema. */
export type SteppedStore = Pick<PortStore, "port" | "formats" | "shape" | "formatsMoved" | "keepsTotals"> & { readonly wordsStale?: () => boolean };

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
export function stepIndexRebuild(store: SteppedStore, { limit: asked, wallMs = STEP_WALL_MS, now = Date.now, only }: { readonly limit?: number; readonly wallMs?: number; readonly now?: () => number; /** @internal Build this index alone, where it is left to build. */ readonly only?: IndexName } = {}): IndexRebuildStep {
  if (asked !== undefined && (!Number.isInteger(asked) || asked < 1)) throw new RangeError(`A step reads at least one entry, not ${String(asked)}.`);
  if (!(wallMs > 0)) throw new RangeError(`A step reads for some time, not ${String(wallMs)} ms.`);
  const port = store.port;
  // Nothing is built over a port while a change to the app holds its writes.
  holdMigrationWritesOver(port);
  // What turns on the port's formats read afresh: another store over the same port may have built an index since this one last read them.
  store.formatsMoved();
  // The formats read once: the index and its path are those of one reading.
  const formats = store.formats();
  const left = indexesToRebuild(store, formats);
  const index = only === undefined ? left[0] : left.find((one) => one === only);
  if (index === undefined) return { read: 0, done: true, left };
  const steps = formatPathOf(index, builtFormat(store, formats, index)!)!.steps!;
  // Unasked, as many entries as write about `STEP_ROWS` rows: an entry that writes many (a record's words) is read fewer at a time.
  const limit = asked ?? Math.max(1, Math.floor(STEP_ROWS / (steps.perEntry ?? 1)));
  const started = now();
  const head = keptHead(port);
  const [cursor, readBefore, buildingUnder] = port.get([rebuildCursorKey(index), rebuildReadKey(index), rebuildUnderKey(index)]);
  // What the steps build under (`KeptShape.wordsSaid`): steps begun under another declaration's are begun again, cleared first.
  const under = steps.clears ? (store.shape.wordsSaid ?? "") : undefined;
  const begun = cursor !== undefined || readBefore !== undefined;
  const otherwise = begun && under !== undefined && (buildingUnder === undefined ? "" : text(buildingUnder)) !== under;
  // A part that may hold what no record holds now is cleared first, in a step of its own: what the steps build reads nothing of what it held.
  if (steps.clears && (otherwise || (!begun && steps.added.some((range) => [...port.scan({ ...range, limit: 1 })].length > 0)))) {
    port.batch([...steps.added.map((range): Write => ({ deleteRange: range })), { delete: rebuildCursorKey(index) }, { put: rebuildReadKey(index), value: encodeNumber(0) }, { put: rebuildUnderKey(index), value: bytesOf(under!) }], { head });
    store.formatsMoved();
    return { index, read: 0, done: false, left: indexesToRebuild(store) };
  }
  const from = cursor === undefined ? steps.over.from : past(cursor);
  // The step's own group: what an entry writes through it is committed with the step, fencing nothing (`Pending.stepping`).
  const pending = new Pending(port, store.shape).stepping();
  const writes: Write[] = [];
  const { read, last, done } = readInSteps(port, steps.over, from, { limit, wallMs, now, started, spent: (read) => read }, (key, value) => writes.push(...steps.entry(pending, key, value)));
  const total = (readBefore === undefined ? 0 : decodeNumber(readBefore)) + read;
  writes.push(...pending.writes());
  if (done) writes.push({ put: formatKey(index), value: encodeNumber(INDEX_FORMATS[index]) }, ...(steps.finish?.(store.shape) ?? []), { delete: rebuildCursorKey(index) }, { delete: rebuildReadKey(index) }, { delete: rebuildUnderKey(index) });
  else if (last !== undefined) writes.push({ put: rebuildCursorKey(index), value: last }, { put: rebuildReadKey(index), value: encodeNumber(total) }, ...(under !== undefined ? [{ put: rebuildUnderKey(index), value: bytesOf(under) }] : []));
  port.batch(writes, { head });
  store.formatsMoved();
  // One stepper at a time is what a host runs; two side by side write the same entries, and a cursor one leaves behind after the other finished names a format no later build reads.
  return { index, read, done, left: indexesToRebuild(store) };
}

/** The first key past `key` in key order. */
const past = (key: Key): Key => Uint8Array.from([...key, 0]);

/** What a step's budget is held to: at most `limit` rows (`spent` says how many it has used, given the entries read so far) and `wallMs` from `started`. */
interface StepBudget {
  readonly limit: number;
  readonly wallMs: number;
  readonly now: () => number;
  readonly started: number;
  readonly spent: (read: number) => number;
  /** About how many rows each entry read writes and reads beside itself: a page asks for no more than the rows left allow. */
  readonly perEntry?: number;
}

/**
 * @internal THE STEPS' OWN READING: a range read in key order from `from`,
 * a page at a time, each entry handed to `entry`, for as long as the budget
 * lasts, and at least one page however short it is, so every step moves
 * on. Answers the entries read, the last key, and whether the range is read
 * to its end.
 */
export function readInSteps(port: Pick<StoragePort, "scan">, over: KeyRange, from: Key, budget: StepBudget, entry: (key: Key, value: Bytes) => void): { readonly read: number; readonly last?: Key; readonly done: boolean } {
  let read = 0;
  let last: Key | undefined;
  for (let first = true; first || (budget.spent(read) < budget.limit && budget.now() - budget.started < budget.wallMs); first = false) {
    const ask = Math.max(1, Math.min(STEP_PAGE, Math.floor((budget.limit - budget.spent(read)) / (budget.perEntry ?? 1))));
    const page = [...port.scan({ from, to: over.to, limit: ask })];
    for (const [key, value] of page) entry(key, value);
    read += page.length;
    if (page.length > 0) from = past((last = page.at(-1)![0]));
    if (page.length < ask) return { read, ...(last !== undefined ? { last } : {}), done: true };
  }
  return { read, ...(last !== undefined ? { last } : {}), done: false };
}

/**
 * REFUSE WHILE AN INDEX IS BUILT AGAIN: for a host that would rather say an
 * app is not ready than serve it from an index in the format before while
 * the steps go on. Throws `PortNotReady` naming the index, the entries its
 * steps have read and, for those read from the records, how many the app
 * holds where the port keeps its totals; nothing where every index is built.
 */
export function holdIndexesBuilt(store: SteppedStore, { retryAfter = STEP_WALL_MS }: { readonly retryAfter?: number } = {}): void {
  const formats = store.formats();
  // Not T: a find reads the kinds' records themselves until T is built, as the memory store does.
  const index = indexesToRebuild(store, formats).find((one) => one !== "T");
  if (index !== undefined) throw notReady(store, index, formats, retryAfter);
}

/** @internal That `index` is being built in steps, with how far along it is. */
export function notReady(store: SteppedStore, index: IndexName, formats: Record<string, number> = store.formats(), retryAfter = STEP_WALL_MS): PortNotReady {
  const steps = formatPathOf(index, builtFormat(store, formats, index) ?? 0)?.steps;
  const readSoFar = store.port.get([rebuildReadKey(index)])[0];
  const fromRecords = steps?.over === EVERY_RECORD;
  const of = fromRecords && store.keepsTotals() ? decodeTotals(store.port.get([layout.N.totals()])[0]).records : undefined;
  return new PortNotReady({ phase: `index ${index}`, done: readSoFar === undefined ? 0 : decodeNumber(readSoFar), ...(of === undefined ? {} : { of }), retryAfter });
}

/*
 * WHAT A CHANGE TO THE APP CHANGED OF THE SHAPE, BUILT AGAIN IN STEPS (Cloud
 * PS-9, the indexing phase of a change applied over a port). The same
 * steps, toward a target shape (`portShapeOf(afterApp)`) rather than a
 * format: each part of the kept indexes that the shape reads, wherever the
 * shape it was kept under and the target say otherwise of it, is cleared a
 * page at a time and written again from what the port holds now, a page at
 * a time, every record and every link, not only those the change wrote.
 *
 *   F          each field a kind keeps there under one shape and not the
 *              other (a `where` sight's, a `unique` field's, one held unique
 *              within a relation): its entries, its counts and its records
 *              set aside, cleared, and written again from every record of
 *              the kind for the fields the target keeps
 *   the names  where the kinds, their required fields or those fields'
 *              choices differ: every string a record's required fields hold
 *              (`["meta", "val"]`), every record's entry among those that
 *              name others and each kind's count, cleared, and written again
 *              from every record
 *   far ends   where which kinds are the people differs: every people
 *              record's links in the order of their far ends, and their
 *              counts, cleared, and written again from every link
 *   unkept     each id a required field's choice is, under either shape,
 *              whose kinds differ: kept as the target says, where a record
 *              of it is or was
 *
 * Seat bindings follow a record's `$seat` alone, whatever its kind, so the
 * applied ops keep them, and nothing here builds them. What is built reads
 * what the clears leave, so it begins in a step after theirs; every step is
 * one batch the caller writes with its own cursor, and one taken again from
 * the same cursor writes the same.
 */

/** Where the steps of building a port toward a shape stopped: the part, the last key it read (as hex), or the next of a part's ids. */
export interface ShapeCursor {
  readonly part?: number;
  readonly after?: string;
  readonly at?: number;
}

/** One step of building a port toward a shape: its writes (the caller's batch), the rows it used, whether every part is built, and where it stopped. */
export interface ShapeRebuildStep {
  readonly writes: readonly Write[];
  readonly read: number;
  readonly done: boolean;
  readonly cursor: ShapeCursor;
}

type ShapePart =
  | { readonly does: "clear"; readonly range: KeyRange }
  | { readonly does: "read"; readonly over: KeyRange; readonly perEntry: number; readonly entry: (pending: Pending, key: Key, value: Bytes) => void }
  | { readonly does: "ids"; readonly ids: readonly string[]; readonly entry: (pending: Pending, id: string) => void };

/** About how many rows a record's entries take to build (its strings, its entry among the names, its fields), and a link's at a people kind's record (its entry, the far end, its counts). */
const ROWS_A_RECORD = 8;
const ROWS_A_LINK = 6;

const hexOfKey = (key: Key): string => Array.from(key, (byte) => byte.toString(16).padStart(2, "0")).join("");
const keyOfHex = (said: string): Key => Uint8Array.from(said.match(/../g) ?? [], (pair) => parseInt(pair, 16));
const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Each kind a required field's choice names, as `unkeptBy` reads them, from a shape as kept. */
function choiceKinds(kinds: ReturnType<typeof splitShape>["kinds"]): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, Set<string>>();
  for (const [kind, , required] of kinds) for (const [, choices] of required) for (const choice of choices) out.set(choice, (out.get(choice) ?? new Set()).add(kind));
  return new Map([...out].map(([choice, of]) => [choice, [...of].sort()]));
}

/** @internal The parts of the kept indexes a port kept under `from` builds again to be kept under `to`, in the order they are built: none where the two are one. */
export function shapePartsBetween(from: string | undefined, to: KeptShape, wordsFrom?: string): readonly ShapePart[] {
  // A port with no shape kept holds nothing yet (a port written before shapes were kept is refused before a change is applied).
  if (from === undefined) return [];
  // T: every record's words, where what they were written under (`wordsFrom`, read where T is built) is not what the app after reads them by.
  const words: ShapePart[] = to.words !== undefined && wordsFrom !== to.wordsSaid ? [...layout.T.allWords().map((range): ShapePart => ({ does: "clear", range })), { does: "read", over: EVERY_RECORD, perEntry: WORDS_A_RECORD, entry: (pending, _key, value) => wordsKept(pending, decodeRecord(value)) }] : [];
  if (from === to.said) return words;
  const a = splitShape(from);
  const b = splitShape(to.said);
  const parts: ShapePart[] = [];

  // F: each field kept under one shape and not the other.
  const keptOf = (split: typeof a) => new Map(split.kept.map(([kind, fields]) => [kind, new Set(fields)]));
  const keptA = keptOf(a);
  const keptB = keptOf(b);
  const rebuilt = new Map<string, Set<string>>();
  for (const kind of [...new Set([...keptA.keys(), ...keptB.keys()])].sort(byName))
    for (const field of [...new Set([...(keptA.get(kind) ?? []), ...(keptB.get(kind) ?? [])])].sort(byName)) {
      if (keptA.get(kind)?.has(field) === keptB.get(kind)?.has(field)) continue;
      parts.push({ does: "clear", range: layout.F.ofField(kind, field) }, { does: "clear", range: layout.F.countsOfField(kind, field) }, { does: "clear", range: layout.F.asideOfField(kind, field) });
      if (keptB.get(kind)?.has(field)) rebuilt.set(kind, (rebuilt.get(kind) ?? new Set()).add(field));
    }

  // The names: what the kinds and their required fields and choices say.
  const requiredOf = (split: typeof a) => JSON.stringify(split.kinds.map(([kind, , required]) => [kind, required]));
  const names = requiredOf(a) !== requiredOf(b);
  if (names) parts.push({ does: "clear", range: EVERY_VAL }, { does: "clear", range: EVERY_NAMES }, { does: "clear", range: EVERY_NAMES_COUNT });

  // The far ends: which kinds are the people.
  const peopleOf = (split: typeof a) => JSON.stringify(split.kinds.filter(([, people]) => people).map(([kind]) => kind));
  const far = peopleOf(a) !== peopleOf(b);
  if (far) parts.push({ does: "clear", range: layout.E.allFar() }, { does: "clear", range: layout.E.farCounts() }, { does: "clear", range: layout.E.farRelationCounts() });

  if (names || rebuilt.size > 0)
    parts.push({
      does: "read",
      over: EVERY_RECORD,
      perEntry: ROWS_A_RECORD,
      entry: (pending, _key, value) => {
        const record = decodeRecord(value);
        if (names) namingKept(pending, record.node);
        const fields = rebuilt.get(record.node.kind);
        if (fields) fieldsKept(pending, record, (name) => !fields.has(name));
      },
    });
  if (far) {
    // Whether a link's end is a people kind's record, read once a step for each end.
    const people = new Map<string, boolean>();
    parts.push({
      does: "read",
      over: EVERY_LINK_END,
      perEntry: ROWS_A_LINK,
      entry: (pending, key) => {
        const [, me, relation, direction, , other] = decodeKey(key) as [string, string, string, LinkDirection, string, string];
        if (!people.has(me)) {
          const record = pending.record(me);
          people.set(me, record !== undefined && to.people(record.node.kind));
        }
        if (people.get(me)) farSide(pending, me, other, relation, direction, true);
      },
    });
  }

  // Unkept: each id a choice is under either shape whose kinds differ.
  const choicesA = choiceKinds(a.kinds);
  const choicesB = choiceKinds(b.kinds);
  const ids = [...new Set([...choicesA.keys(), ...choicesB.keys()])].filter((id) => idShaped(id) && JSON.stringify(choicesA.get(id)) !== JSON.stringify(choicesB.get(id))).sort(byName);
  if (ids.length > 0)
    parts.push({
      does: "ids",
      ids,
      entry: (pending, id) => {
        const [record, gone] = pending.getMany([layout.records.entry(id), goneKey(id)]);
        const unkept = record !== undefined || gone !== undefined ? to.unkeptBy(id) : undefined;
        if (unkept) pending.put(unkeptKey(id), json(unkept));
        else pending.delete(unkeptKey(id));
      },
    });
  return [...parts, ...words];
}

/**
 * @internal ONE STEP OF BUILDING A PORT KEPT UNDER `from` TOWARD `to`: from
 * `cursor`, at most about `limit` rows read and written and for no longer
 * than `wallMs`, its writes for the caller's batch, with where it stopped.
 * A step clears, or it builds: what it builds reads what the clears left,
 * so it is never in the batch that clears. A step writes nothing itself.
 */
export function stepShapeRebuild(port: StoragePort, { from, to, cursor = {} }: { readonly from: string | undefined; readonly to: KeptShape; readonly cursor?: ShapeCursor }, { limit = STEP_ROWS, wallMs = STEP_WALL_MS, now = Date.now }: { readonly limit?: number; readonly wallMs?: number; readonly now?: () => number } = {}): ShapeRebuildStep {
  const [wordsAt, tAt] = port.get([WORDS_KEY, formatKey("T")]);
  const parts = shapePartsBetween(from, to, wordsAt !== undefined && tAt !== undefined && decodeNumber(tAt) === INDEX_FORMATS.T ? text(wordsAt) : undefined);
  const started = now();
  const pending = new Pending(port, to);
  const cleared: Write[] = [];
  let part = cursor.part ?? 0;
  let after = cursor.after;
  let at = cursor.at ?? 0;
  let scanned = 0;
  // Where a clear has read to in this step: what it deletes is not gone from the port until the batch lands.
  let clearFrom: Key | undefined;
  const spent = (read = 0) => scanned + read + pending.read + pending.size + cleared.length;
  const next = () => {
    part++;
    after = undefined;
    at = 0;
    clearFrom = undefined;
  };
  for (let first = true; part < parts.length && (first || (spent() < limit && now() - started < wallMs)); first = false) {
    const one = parts[part]!;
    if (one.does === "clear") {
      const ask = Math.max(1, Math.min(STEP_PAGE, limit - spent()));
      const page = [...port.scan({ from: clearFrom ?? one.range.from, to: one.range.to, limit: ask })];
      // Each row read, and each the batch deletes.
      scanned += page.length * 2;
      // Each page's own part of the range, once: what an earlier page of this step cleared is not cleared again.
      if (page.length < ask) {
        cleared.push({ deleteRange: clearFrom === undefined ? one.range : { from: clearFrom, to: one.range.to } });
        next();
      } else {
        const to = past(page.at(-1)![0]);
        cleared.push({ deleteRange: { from: clearFrom ?? one.range.from, to } });
        clearFrom = to;
      }
      continue;
    }
    // What is built reads what the clears leave: in a step after theirs.
    if (cleared.length > 0) break;
    if (one.does === "read") {
      const read = readInSteps(port, one.over, after === undefined ? one.over.from : past(keyOfHex(after)), { limit, wallMs, now, started, spent, perEntry: one.perEntry }, (key, value) => one.entry(pending, key, value));
      scanned += read.read;
      if (read.done) next();
      else if (read.last !== undefined) after = hexOfKey(read.last);
    } else {
      for (let firstId = true; at < one.ids.length && (firstId || spent() < limit); firstId = false) one.entry(pending, one.ids[at++]!);
      if (at >= one.ids.length) next();
    }
  }
  const done = part >= parts.length;
  return { writes: [...cleared, ...pending.writes()], read: spent(), done, cursor: done ? {} : { part, ...(after !== undefined ? { after } : {}), ...(at > 0 ? { at } : {}) } };
}
