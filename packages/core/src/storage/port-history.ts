import "../field-sight.js";
import { fieldsKept, partialKinds } from "../field-sight.js";
import { CREATED_BY, TOUCHED_FIELDS, UPDATED_BY } from "../graph/touched.js";
import type { Timeline } from "../ops/served.js";
import { COPY_EVERY, historyWholeAt, type KeptCopy, type KeptMoment } from "./history-kept.js";
import { redact, type PresentNow, type SeatLens } from "../ops/withheld.js";
import { visitorsApart } from "../visitors-apart.js";
import { seatsKept } from "../binding-served.js";
import { edgeId, type AnyGraphNode, type GraphEdge } from "../graph/types.js";
import type { Operation } from "../ops/types.js";
import { actingAs, isBounded, isSharedSeat, isSystem, seatedIn, seatsOf } from "../permissions/policy.js";
import { FIELD_SIGHT, keptOnEveryRecord } from "../permissions/sight.js";
import { type Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { busyExempt, hidesFrom, seesEveryRecord, toldTouches } from "../seen.js";
import { batchApartIn, busyBatchesApart, presentNow, someoneIn } from "../seat-present.js";
import { busyMarksSaidNow, busyOps, keepsBusy, type BusyMarks } from "../ops/kept-busy.js";
import { busyMarksKept } from "./busy-kept.js";
import { keepsRemoved, servesPast } from "../seat-past.js";
import { MESSAGE_KIND } from "../rooms/shape.js";
import { PORT_SEARCH, touchWeights } from "../search.js";
import { FIND_BUDGET, keysIn, POSTINGS_MOST, portSearchReader, type PortFindAsk, type PortFound, type PortHistoryArchive, type PortHistoryAsk, type PortHistoryPage } from "./port-find.js";
import { isPlaceless } from "../rooms/kind.js";
import { EMPTY_GRAPH } from "../document/template.js";
import type { ArrangeGraph } from "../arrangement.js";
import type { Archived } from "../graph/archived.js";
import { decodeKey, decodeNumber, type KeyRange } from "./key.js";
import { wroteGoneKey, writerNow, goneKey, parsed, text, type KeptRecord, type Wrote } from "./kept.js";
import { takeBackMoment } from "./moment-back.js";
import { layout } from "./layouts.js";
import { PortStore, type CountedRows, NO_KINDS } from "./port-store.js";

/**
 * `@graview/core/storage/history`'s store side: WORDS FOUND AND THE APP'S
 * HISTORY PAGED THROUGH A PORT STORE, each as its seat is served it. Its own
 * module, so a host that only opens, pages, counts and acts loads none of it.
 */



/**
 * The rows one page of the history has read, held to what its changes may read: a page never reads the whole log.
 * What it may read is counted from the page's changes: many rows for each record and link the seat sees, whose moments it reads, and a few for any other, whose sight alone is judged; the refusal says no number.
 */
class HistoryReads {
  private readonly start: number;
  private readonly most: number;
  constructor(
    private readonly rows: CountedRows,
    page: readonly Operation[],
    sees: (id: string) => boolean,
  ) {
    let touched = page.length;
    for (const op of page)
      for (const primitive of op.primitives) {
        const ids = primitive.op === "add-node" || primitive.op === "remove-node" ? [primitive.node.id] : primitive.op === "patch-node" || primitive.op === "splice-text" ? [primitive.id] : primitive.op === "add-edge" || primitive.op === "remove-edge" ? [primitive.edge.from, primitive.edge.to] : [];
        if (ids.some(sees)) touched++;
      }
    // And a few for each record and link any change touches, as the seat's sight is judged of each, seen or not.
    const all = page.reduce((sum, op) => sum + op.primitives.length + 1, 0);
    this.most = MOST_HISTORY_READS + HISTORY_READS_A_CHANGE * touched + HISTORY_SIGHT_READS * all;
    // What judging sight read of each record its changes touch is the page's own, as the memory store's is: counted from here.
    this.start = rows.read;
  }
  /** Each record as it stood at a seq, rebuilt once a page: kept for the page alone, never across pages or seats. */
  readonly rebuilt = new Map<string, Map<number, { readonly node?: AnyGraphNode; readonly wrote?: Wrote }>>();
  /** How many rows more it may read, and one: a scan asks no more of the port than that. */
  left(): number {
    return Math.max(1, this.most - (this.rows.read - this.start) + 1);
  }
  /** Called as the page reads: refused once it has read more than it may. */
  spend(): void {
    if (this.rows.read - this.start > this.most) throw new RangeError("This page of the history reads more than a page may read; ask for fewer changes at a time.");
  }
}

/** How far back from the head the port pages the app's history (`historyPage`): a page judged along the log is read back from now. */
const HISTORY_REACH = 10_000;
/** The most rows one page of the history reads (`historyPage`), beside `HISTORY_READS_A_CHANGE` for each record and link its changes touch: past them it is refused, whatever it held. */
const MOST_HISTORY_READS = 20_000;
/** And for each record and link the seat sees, as many as rebuilding one as it stood may read (`COPY_EVERY` changes back to a copy of it), and a few. */
const HISTORY_READS_A_CHANGE = 64 + COPY_EVERY;
/** The rows judging the seat's sight of a record or link a change touches may read, whether the seat sees it or not. */
const HISTORY_SIGHT_READS = 4;

/** How much further back than a page the walk reads first, for the changes an undo on the page took back. */
const UNDO_LOOKBACK = 64;
/** How many of the last ops a find weighs what was touched lately by (`touchWeights` reads as many of the memory store's). */
const TOUCH_WINDOW = 512;




export class PortHistory<S extends AnySchema = AnySchema> {
  constructor(readonly store: PortStore<S>) {}


  /**
   * WORDS FOUND AS A SEAT SEES THEM (Graview HQ feature:f-port-words-search):
   * the memory store's `search`, over the port, read by the words index T
   * where it is built (`port-find.ts`). A record the seat may not see, and
   * a field its sight keeps, match nothing, rank nothing and count nothing,
   * as in memory; a kind it sees none of is never looked in. Where T is not
   * built the kinds' records are read themselves, under the same budget.
   * The rules are not judged here: `is:flagged` reads `flagged` as the host
   * says it, none by default. A host's ranker and the acts on a record
   * (`rank`, `subject`) are the memory store's alone.
   */
  find(seat: Principal, query: string, ask: PortFindAsk = {}): PortFound {
    this.store.holdReads(seat);
    this.store.servable(seat);
    this.store.seam("find");
    const asOf = this.store.head;
    const schema = this.store.options.app.schema as AnySchema;
    const seated = seatedIn(this.store.judging as never, seat);
    const off = isSystem(seated) ? NO_KINDS : this.store.turnedOff();
    const keeps = (kind: string) => isPlaceless(schema.tryDefinition(kind)) || off.has(kind) || this.store.leadFor(seat, kind).by === "nothing";
    const budget = Math.max(1, Math.floor(ask.budget !== undefined && Number.isFinite(ask.budget) ? ask.budget : FIND_BUDGET));
    let spent = 0;
    let readOfT = 0;
    const purse = {
      spend: () => readOfT <= POSTINGS_MOST && ++spent <= budget,
      read: () => ++readOfT <= POSTINGS_MOST,
      get out() {
        return spent > budget || readOfT > POSTINGS_MOST;
      },
    };
    const built = this.store.wordsBuilt();
    // T is read for a kind only where nothing of it is kept from the seat: every record (K leads), and every field.
    const partial = isSystem(seated) ? NO_KINDS : partialKinds(this.store.policy);
    const byWords = (kind: string): boolean => built && !partial.has(kind) && this.store.leadFor(seat, kind).by === "K";
    const ids = (kind: string, archived: Archived): Iterable<string> => {
      const ranges = archived === false || !this.store.keepsAside() ? [layout.K.ofKind(kind)] : archived === true ? [layout.K.asideOfKind(kind)] : [layout.K.ofKind(kind), layout.K.asideOfKind(kind)];
      const scan = (range: KeyRange, limit: number) => this.store.port.scan({ ...range, limit });
      return (function* () {
        for (const range of ranges) for (const key of keysIn(scan, range)) yield decodeKey(key).at(-1) as string;
      })();
    };
    const servedOf = (record: KeptRecord): AnyGraphNode | undefined => (this.store.seesId(seat, record.node.id) ? this.store.served(seat, record.node, record.wrote) : undefined);
    const shownOf = (id: string): AnyGraphNode | undefined => {
      const record = this.store.recordOf(id);
      return record ? servedOf(record) : undefined;
    };
    const live = (nodes: readonly AnyGraphNode[]) => nodes.flatMap((node) => {
      const shown = shownOf(node.id);
      return shown ? [shown] : [];
    });
    const conditionGraph: ArrangeGraph = {
      // A condition reads a record and its links, never every record.
      ...EMPTY_GRAPH,
      getNode: (id) => shownOf(id) as never,
      out: (id, kind) => (shownOf(id) ? (live(this.store.ends(id, "out", kind)) as never) : []),
      in: (id, kind) => (shownOf(id) ? (live(this.store.ends(id, "in", kind)) as never) : []),
    };
    const reader = portSearchReader(
      {
        schema,
        keeps,
        told: this.toldHere(seated),
        keptOnEveryRecord: (kind, field) => keptOnEveryRecord(this.store.policy, seated, kind, field),
        byWords,
        scan: (range, limit) => this.store.port.scan({ ...range, limit }),
        load: (asked) => this.store.load(asked),
        served: servedOf,
        ids,
        // A link reaches a record the seat is shown: what a hit one link from where the person is ranks by.
        neighbors: (id) => [...this.store.edges(id, "out"), ...this.store.edges(id, "in")].map((edge) => ({ id: edge.from === id ? edge.to : edge.from })),
        touched: () => this.touchedLately(),
        invariants: () => [],
        conditionGraph: () => conditionGraph,
        ...(this.store.options.appTimeZone ? { timeZone: this.store.options.appTimeZone } : {}),
      },
      purse,
    );
    // The records the person is on, only where the seat is shown them: a link from one it may not see ranks nothing.
    const from = (ask.from ?? []).filter((id) => shownOf(id) !== undefined);
    const { later: _later, ...found } = PORT_SEARCH.searchThrough(reader, query, {
      ...(ask.kinds ? { kinds: ask.kinds } : {}),
      ...(ask.limit !== undefined ? { limit: ask.limit } : {}),
      ...(ask.inKind !== undefined ? { inKind: ask.inKind } : {}),
      ...(ask.archived !== undefined ? { archived: ask.archived } : {}),
      ...(ask.near !== undefined ? { near: ask.near } : {}),
      ...(ask.today !== undefined ? { today: ask.today } : {}),
      ...(ask.everyCondition !== undefined ? { everyCondition: ask.everyCondition } : {}),
      ...(ask.everyRecord !== undefined ? { everyRecord: ask.everyRecord } : {}),
      ...(ask.basePath !== undefined ? { basePath: ask.basePath } : {}),
      ...(ask.places ? { places: ask.places } : {}),
      // The host's judgment of the rules, only of records the seat is shown.
      flagged: new Set([...(ask.flagged ?? [])].filter((id) => shownOf(id) !== undefined)),
      from,
      more: () => purse.spend(),
    });
    return { ...found, asOf, byWords: built && /[\p{L}\p{N}]/u.test(found.words) && found.searched.kinds.some(byWords) };
  }

  /**
   * ONE PAGE OF THE APP'S HISTORY AS A SEAT IS SERVED IT (Graview HQ
   * feature:f-page-opens-on-windows, piece 4, and
   * feature:f-port-log-page-for-a-seat): the changes before `before` (the
   * head, unasked), or from `from` on, at most the app's `historyPage`, in
   * log order, each as the memory store's log serves the seat it
   * (`logSeenBy`): every change in its place, those it may not see withheld,
   * no id it may not see and no field its sight keeps in any of them, each
   * judged where it stood along the log back from now.
   *
   * AT ANY DEPTH, IN A FEW READS A RECORD. Where the port keeps the log's
   * moments (`layout.H`, from `HISTORY_FROM` on), a change is judged on the
   * records it touched as they stood just before it, their links then, and
   * whether any version of each since names what the seat may not see, each
   * read by key: the log between the page and the head is never read. An
   * undo is judged with the change it took back, read by its id. A port
   * written before it kept them pages back `HISTORY_REACH` changes from the
   * head, walking the log to the page, and no further.
   *
   * BEHIND THE HORIZON, from the host's archive: `archive` answers the ops
   * the port no longer holds, by seq, as `HistoryHost.archived` keeps them,
   * and the page is judged as the seat's view of the whole history judges
   * it (`archivedSeenBy`), back to where the moments begin. Without it, the
   * page stops at the horizon.
   *
   * WHAT A PAGE SAYS IS ITS SEQS: every change in its place, so a page is
   * as long as asked wherever the log holds it, whatever is kept from the
   * seat; `earlier` and `later` are seqs. Each page reads at most
   * `MOST_HISTORY_READS` rows and `HISTORY_READS_A_CHANGE` a record or
   * link its changes touch, and is refused past them. Nothing is kept
   * between pages or across seats.
   */
  historyPage(seat: Principal, ask: PortHistoryAsk = {}): PortHistoryPage {
    this.store.holdReads(seat);
    this.store.servable(seat);
    this.store.seam("history");
    const head = this.store.head;
    const horizon = this.store.horizon;
    const momentsFrom = this.momentsFrom();
    const archive = ask.archive;
    // Where pages judged on the moments reach: never behind the horizon, since a trim takes the moments with the log, nor before they begin.
    const deep = Math.max(momentsFrom, horizon);
    // Further back pages as far as the walk may read: behind the horizon only from the host's archive.
    const floor = Math.min(deep, Math.max(archive ? 0 : horizon, head - HISTORY_REACH));
    const asked = (value: number | undefined, unasked: number): number => (value !== undefined && Number.isFinite(value) ? Math.floor(value) : unasked);
    const most = Math.max(1, Math.min(asked(ask.limit, this.store.limitsHeld.historyPage), this.store.limitsHeld.historyPage));
    let from: number;
    let to: number;
    if (ask.from !== undefined) {
      from = Math.min(head, Math.max(floor, asked(ask.from, floor)));
      to = Math.min(head, from + most);
    } else {
      to = Math.max(floor, Math.min(head, asked(ask.before, head)));
      from = Math.max(floor, to - most);
    }
    const done = (ops: readonly Operation[]): PortHistoryPage => ({ ops, asOf: head, horizon, reached: floor, ...(from > floor ? { earlier: from } : {}), ...(to < head ? { later: to } : {}) });
    // What is kept as Busy, under no session's batch but the seat's own, as the memory store serves it (`busyBatchesApart`).
    // The records kept as Busy: the port's marks, and the archive's ops from the page to the horizon.
    const marks = this.busyFor(seat, from < to && from < horizon && archive ? () => this.keepingBehind(archive, from, horizon) : undefined);
    const apart = (given: readonly Operation[], served: readonly Operation[]): readonly Operation[] => (marks && !servesPast(seat) ? busyBatchesApart(this.store.apart, seat, given, served, busyOps(given, marks)) : served);
    if (from >= to) return done([]);
    const opsOf = (start: number, end: number): Operation[] => (start >= horizon ? this.opsBetween(start, end) : [...this.archivedBetween(archive!, start, Math.min(end, horizon)), ...this.opsBetween(horizon, end)]);
    const seated = seatedIn(this.store.judging as never, seat);
    const judged = this.store.judged as Parameters<typeof hidesFrom>[0];
    /*
     * A seat from whom nothing is kept is served each change as it is (FR-67), but which visitor did what.
     * Whether a message was ever said, or a seat ever bound, is the whole log's to say, which the port does not hold:
     * where the app has talk or people, each change is judged, as a seat from whom something may be kept.
     */
    // What is kept as Busy is served as it read once kept so, to every seat but the owner and the host (`busyOp`).
    if (!hidesFrom(judged, seated) && !this.mayHaveKept()) {
      const given = opsOf(from, to);
      return done(apart(given, visitorsApart(seat, [...busyOps(given, marks)])));
    }
    const page = from >= deep ? opsOf(from, to) : [];
    // An undo on the page whose change the moments cannot place, from before they began, is judged along the log where the walk reaches it.
    const placed = from < deep || from < Math.max(horizon, head - HISTORY_REACH) || this.undoesPlaced(page, momentsFrom);
    if (from >= deep && placed) {
      const sight = new Map<string, boolean>();
      const sees = (id: string): boolean => {
        let one = sight.get(id);
        if (one === undefined) sight.set(id, (one = this.store.seesId(seat, id)));
        return one;
      };
      const reads = new HistoryReads(this.store.rows, page, sees);
      const timeline = this.momentsTimeline(to, page, reads, sees);
      const lens = this.lensAlong(seat, seated, timeline, head);
      const served = apart(page, visitorsApart(seat, redact(page, lens)));
      reads.spend();
      return done(served);
    }
    /*
     * ALONG THE LOG BACK FROM NOW (`serveAlong`): each change judged where it
     * stood, so the walk reads from the page's first change to the head; and
     * from further back where an undo on it names the change it took back,
     * so an undo is judged with what it undid, as the whole log judges it.
     */
    let walkFrom = Math.max(floor, from - UNDO_LOOKBACK);
    let walked = opsOf(walkFrom, head);
    for (;;) {
      const byId = new Map(walked.map((op) => [op.id, op]));
      // Down the chain an undo takes back, as `undoesFollow` walks it.
      const reaches = (op: Operation): boolean => {
        for (let at = op.undoes, hops = 0; at !== undefined && hops < walked.length; hops++) {
          const target = byId.get(at);
          if (!target) return false;
          at = target.undoes;
        }
        return true;
      };
      const missing = walked.slice(from - walkFrom, to - walkFrom).some((op) => !reaches(op));
      if (!missing || walkFrom === floor) break;
      const back = Math.max(floor, walkFrom - UNDO_LOOKBACK * 4);
      walked = [...opsOf(back, walkFrom), ...walked];
      walkFrom = back;
    }
    const lens = this.historyLens(seat, seated, walked, head, () => marks);
    // The page's changes judged, the walk read along the timeline behind them.
    const given = walked.slice(from - walkFrom, to - walkFrom);
    return done(apart(given, visitorsApart(seat, redact(given, lens))));
  }

  /** Whether every change each undo on a page takes back, down its chain, is on the page or kept by its id from where the moments begin. */
  private undoesPlaced(page: readonly Operation[], momentsFrom: number): boolean {
    const byId = new Map(page.map((op) => [op.id, op]));
    for (const op of page)
      for (let at = op.undoes, hops = 0; at !== undefined && hops < UNDO_LOOKBACK; hops++) {
        const near = byId.get(at);
        if (near) {
          at = near.undoes;
          continue;
        }
        const kept = this.store.port.get([layout.H.op(at)])[0];
        if (kept === undefined || decodeNumber(kept) < momentsFrom) return false;
        const value = decodeNumber(kept) >= this.store.horizon ? this.store.port.get([layout.log.entry(decodeNumber(kept))])[0] : undefined;
        at = value === undefined ? undefined : parsed<Operation>(value).undoes;
      }
    return true;
  }

  /** The first seq from which the port keeps every moment of the log (`layout.H`): the head, where it keeps none yet. */
  momentsFrom(): number {
    // Whole only up to the head: where a change was written without them, none may be judged on them until the next change begins them again.
    const head = this.store.head;
    return historyWholeAt((keys) => this.store.port.get(keys), head) ?? head;
  }

  /** The ops the host's archive answers from `from` to `to`, behind the horizon: each in its place, or the page is refused. */
  private archivedBetween(archive: PortHistoryArchive, from: number, to: number): Operation[] {
    if (to <= from) return [];
    const ops = archive.ops(from, to);
    const placed = Array.isArray(ops) && ops.length === to - from && ops.every((op, at) => op !== null && typeof op === "object" && op.seq === from + at && typeof op.id === "string");
    if (!placed) throw new RangeError(`The archive did not answer every change from seq ${from} to seq ${to}, each in its place: a page behind the horizon is judged on all of them.`);
    return [...ops];
  }

  /**
   * THE LOG'S MOMENT JUST BEFORE OP `seq`, for one page (`historyPage`):
   * the graph as the memory store's walk back from the head finds it there,
   * read by key from the moments the port keeps (`layout.H`), with `log`
   * the ops the page judges, ending just before `seq`. What the walk reads
   * past them is asked of the moments too (`Timeline.around`, `find`,
   * `namesSince`).
   */
  private momentsTimeline(seq: number, log: readonly Operation[], reads: HistoryReads, sees: (id: string) => boolean): Timeline {
    // A record the seat may not see is served at no moment, nor any link at it: neither its versions nor its links are read.
    const sight = new Map<string, boolean>();
    const seen = (id: string): boolean => {
      let one = sight.get(id);
      if (one === undefined) sight.set(id, (one = sees(id)));
      return one;
    };
    const nodes = new Map<string, AnyGraphNode | undefined>();
    const links = new Map<string, GraphEdge[]>();
    const found = new Map<string, Operation | null>();
    const getNode = (id: string): AnyGraphNode | undefined => {
      if (!nodes.has(id)) nodes.set(id, seen(id) ? this.nodeAt(id, seq, reads) : undefined);
      return nodes.get(id);
    };
    const outEdges = (id: string): GraphEdge[] => {
      let held = links.get(id);
      if (!held) links.set(id, (held = seen(id) ? this.linksAt(id, seq, reads) : []));
      return held;
    };
    const find = (id: string): Operation | undefined => {
      if (!found.has(id)) found.set(id, this.opById(id, reads) ?? null);
      return found.get(id) ?? undefined;
    };
    return {
      present: { getNode, outEdges, inEdges: () => [] },
      log: { all: () => log, length: seq },
      // Who wrote a field of a record the seat may not see is asked of nothing: such a record is served at no moment.
      writers: { writerAt: (id, field, at) => (seen(id) ? this.writerAt(id, field, at, reads) : undefined) },
      // A change the page does not hold, judged at its own moment: only one read from the log by its id.
      around: (op) => (find(op.id) === op ? this.momentsTimeline(op.seq + 1, [op], reads, seen) : undefined),
      find,
      namesSince: (id, from, names) => this.namesSince(id, from, names, reads),
    };
  }

  /**
   * The record as it stood just before op `seq`, and who had written each field: rebuilt back from the nearest copy of it
   * kept since (`layout.H.copy`), or from the record now, each change to it between taken back newest first, as the
   * memory store's walk back takes it back. At most `COPY_EVERY` changes are read.
   */
  private recordAt(id: string, seq: number, reads: HistoryReads): { readonly node?: AnyGraphNode; readonly wrote?: Wrote } {
    const known = reads.rebuilt.get(id) ?? new Map<number, { readonly node?: AnyGraphNode; readonly wrote?: Wrote }>();
    reads.rebuilt.set(id, known);
    const held = known.get(seq);
    if (held) return held;
    // From the nearest of a state this page rebuilt already at or after `seq`, a copy kept at or after it, or the record now: never more than a copy's worth of changes back.
    const [copied] = [...this.store.port.scan({ ...layout.H.copiesFrom(id, seq), limit: 1 })];
    reads.spend();
    const copyAt = copied ? (decodeKey(copied[0])[2] as number) : undefined;
    let nearest: number | undefined;
    for (const at of known.keys()) if (at >= seq && (copyAt === undefined || at <= copyAt) && (nearest === undefined || at < nearest)) nearest = at;
    const from = nearest !== undefined ? known.get(nearest)! : undefined;
    const copy = from === undefined && copied ? parsed<KeptCopy>(copied[1]) : undefined;
    const now = from === undefined && !copy ? this.store.recordOf(id) : undefined;
    const start = from ? { n: from.node, w: from.wrote } : copy ? { n: copy.n, w: copy.w } : { n: now?.node, w: now?.wrote };
    let node: Record<string, unknown> | undefined = start.n ? { ...start.n } : undefined;
    const wrote: Record<string, Wrote[string]> = { ...(start.w ?? {}) };
    const until = nearest ?? copyAt;
    const changes = until !== undefined ? layout.H.momentsBetween(id, seq, until) : layout.H.momentsFrom(id, seq);
    for (const [, value] of this.store.port.scan({ ...changes, reverse: true, limit: reads.left() })) {
      reads.spend();
      node = takeBackMoment(id, node, wrote, parsed<KeptMoment>(value));
    }
    const rebuilt = { ...(node ? { node: node as AnyGraphNode } : {}), ...(Object.keys(wrote).length > 0 ? { wrote } : {}) };
    known.set(seq, rebuilt);
    return rebuilt;
  }

  /** The record as the memory store's walk back from the head finds it just before op `seq`: as it stood, with when and by whom it was made and touched as the walk carries them back. */
  private nodeAt(id: string, seq: number, reads: HistoryReads): AnyGraphNode | undefined {
    const now = this.store.recordOf(id);
    const at = this.recordAt(id, seq, reads).node;
    if (!at) return undefined;
    /*
     * The four stamps are written by the fold, never by a primitive, so the
     * walk back carries the record's stamps now — or, where a removal after
     * `seq` took it out, the stamps that removal held — onto every version
     * before it (`touched.ts`).
     */
    const [removed] = [...this.store.port.scan({ ...layout.H.removedFrom(id, seq), limit: 1 })];
    reads.spend();
    const stamps: Record<string, unknown> = removed ? parsed<Record<string, unknown>>(removed[1]) : now ? Object.fromEntries(TOUCHED_FIELDS.filter((field) => (now.node as Record<string, unknown>)[field] !== undefined).map((field) => [field, (now.node as Record<string, unknown>)[field]])) : {};
    const node: Record<string, unknown> = { ...at };
    for (const field of TOUCHED_FIELDS) {
      if (stamps[field] === undefined) delete node[field];
      else node[field] = stamps[field];
    }
    return node as AnyGraphNode;
  }

  /**
   * A record's links just before op `seq`, as the walk back finds them:
   * those it has now that no change since made or broke, then each that a
   * change since broke or made and that stood then, the one changed last
   * first, as the walk meets them.
   */
  private linksAt(id: string, seq: number, reads: HistoryReads): GraphEdge[] {
    const now = [...this.store.edges(id, "out"), ...this.store.edges(id, "in")];
    reads.spend();
    const first = new Map<string, { readonly e: GraphEdge; readonly b: 0 | 1 }>();
    const last = new Map<string, readonly [number, number]>();
    for (const [key, value] of this.store.port.scan({ ...layout.H.linksFrom(id, seq), limit: reads.left() })) {
      reads.spend();
      const [, , at, edge] = decodeKey(key) as [string, string, number, string];
      const event = parsed<{ e: GraphEdge; b: 0 | 1; i?: number }>(value);
      if (!first.has(edge)) first.set(edge, event);
      last.set(edge, [at, event.i ?? 0]);
    }
    const kept = now.filter((edge) => !first.has(edgeId(edge)));
    // Last changed first, as the walk back meets them: by the op, then by their place in it.
    const changed = [...first].filter(([, event]) => event.b === 1).sort(([a], [b]) => last.get(b)![0] - last.get(a)![0] || last.get(b)![1] - last.get(a)![1]);
    return [...kept, ...changed.map(([, event]) => event.e)];
  }

  /** Who wrote the value a record's field held just before op `seq`: as the record kept its writers then. */
  private writerAt(id: string, field: string, seq: number, reads: HistoryReads): string | undefined {
    return this.recordAt(id, seq, reads).wrote?.[field]?.e.at(-1)?.[1] ?? undefined;
  }

  /** The change an id names, read by key, where the log holds it from the horizon on. */
  private opById(id: string, reads: HistoryReads): Operation | undefined {
    const kept = this.store.port.get([layout.H.op(id)])[0];
    reads.spend();
    if (kept === undefined) return undefined;
    const seq = decodeNumber(kept);
    // A change before the moments began, or behind the horizon, cannot be judged where it stood on them.
    if (seq < this.store.horizon || seq < this.momentsFrom()) return undefined;
    const value = this.store.port.get([layout.log.entry(seq)])[0];
    const op = value === undefined ? undefined : parsed<Operation>(value);
    reads.spend();
    return op?.id === id ? op : undefined;
  }

  /** Whether any version of a record from op `seq` on — what a primitive said of it, or the record now — says what `names` asks, or a change since spliced its text. */
  private namesSince(id: string, seq: number, names: (value: unknown) => boolean, reads: HistoryReads): boolean {
    const now = this.store.recordOf(id);
    if (now && names(now.node)) return true;
    const spliced = this.store.port.get([layout.H.spliced(id)])[0];
    reads.spend();
    if (spliced !== undefined && decodeNumber(spliced) >= seq) return true;
    for (const [key, value] of this.store.port.scan({ ...layout.H.namedBy(id), limit: reads.left() })) {
      reads.spend();
      if (decodeNumber(value) < seq) continue;
      const said = decodeKey(key)[2] as string;
      // A string that is not shaped as an id is kept as "": only a port filled from a checkpoint with no record of what was taken out may judge one, by the kind it begins with (`unplaced`).
      if (said === "" ? this.store.checkpointKept?.gaps?.includes("removed") === true : names(said)) return true;
    }
    return false;
  }

  /**
   * What the port keeps as Busy, for a seat served it as it read once kept so: undefined for the owner and the host, or where nothing is. Read once a head.
   * With `behind`, the archive's ops from a page to the horizon that keep a record as Busy: those too, each record as the seat is served it now (one made open again since reads as it is now, up to the change that kept it so).
   */
  private busyFor(seat: Principal, behind?: () => readonly Operation[]): BusyMarks | undefined {
    if (busyExempt(seat)) return undefined;
    const head = this.store.head;
    if (this.busyAt?.head !== head) this.busyAt = { head, marks: busyMarksKept(this.store.port) };
    const kept = this.busyAt.marks;
    const said = behind?.() ?? [];
    const now = (id: string) => {
      const node = this.store.recordOf(id)?.node;
      return { node: (node ? this.store.served(seat, node) : undefined) as Readonly<Record<string, unknown>> | undefined, links: this.store.edges(id, "out") };
    };
    const marks = said.length > 0 ? busyMarksSaidNow(said, now, kept) : kept;
    return marks.size > 0 ? marks : undefined;
  }

  /** The archive's ops from `from` to the horizon that keep a record as Busy: read once for each archive and horizon, and only further back as a page asks. */
  private keepingBehind(archive: PortHistoryArchive, from: number, horizon: number): readonly Operation[] {
    const held = this.keeping.get(archive);
    if (held && held.horizon === horizon && held.from <= from) return held.ops.filter((op) => op.seq >= from);
    const reach = held && held.horizon === horizon ? held.from : horizon;
    const ops = [...this.archivedBetween(archive, from, reach).filter(keepsBusy), ...(held && held.horizon === horizon ? held.ops : [])];
    this.keeping.set(archive, { horizon, from, ops });
    return ops;
  }

  private readonly keeping = new WeakMap<object, { readonly horizon: number; readonly from: number; readonly ops: readonly Operation[] }>();

  private busyAt?: { readonly head: number; readonly marks: BusyMarks };

  /** Whether the app has talk or people: then whether anything was ever kept from a seat is the whole log's to say, which the port does not hold. */
  private mayHaveKept(): boolean {
    const definitions = (this.store.options.app.schema as AnySchema).definitions as readonly { readonly kind: string; readonly people?: boolean }[];
    return definitions.some((definition) => definition.people === true || definition.kind === MESSAGE_KIND);
  }

  /** Whether a seat is told when each record was made and last touched, and by whom (`toldTouches`): where the log may have kept something from it, only a seat that sees every record is. */
  private toldHere(seated: Principal): boolean {
    if (!toldTouches(this.store.judged, seated)) return false;
    return isSystem(seated) || !this.mayHaveKept() || seesEveryRecord(this.store.judged, seated)();
  }

  /** The log's changes from `from` to `to`, in order. */
  private opsBetween(from: number, to: number): Operation[] {
    if (to <= from) return [];
    return [...this.store.port.scan({ ...layout.log.between(from, to), limit: to - from })].map(([, value]) => parsed<Operation>(value));
  }

  /**
   * A SEAT'S LENS OVER THE PORT, for one reading of the log: the memory
   * store's (`seatLens`), each judgment read from the port as it stands
   * and kept for the reading. Whether it sees an id judges a record taken
   * out as the kind it was (`seesId`); who wrote a field's value at a
   * change is read from what each record keeps of its writers, by the
   * changes the walk holds; what its sight keeps of a record's fields is
   * taken off as the memory store's field sight takes it (`lensKeeping`).
   */
  private historyLens(seat: Principal, seated: Principal, walked: readonly Operation[], head: number, busy?: () => BusyMarks | undefined): SeatLens {
    return this.lensAlong(seat, seated, this.walkedTimeline(walked, head), head, busy);
  }

  /** The graph now and the log read back from it to a page (`historyPage`'s walk): who wrote a field's value at a change is read from what each record keeps of its writers, by the changes the walk holds. */
  private walkedTimeline(walked: readonly Operation[], head: number): Timeline {
    const seqOf = new Map(walked.map((op) => [op.id, op.seq]));
    const wroteOf = (id: string): KeptRecord["wrote"] => {
      const record = this.store.recordOf(id);
      if (record) return record.wrote;
      const gone = this.store.port.get([wroteGoneKey(id)])[0];
      return gone === undefined ? undefined : parsed<NonNullable<KeptRecord["wrote"]>>(gone);
    };
    const writers = {
      // Who wrote the value a field held just before change `seq`: the last writer the record keeps of it from before then; none where the port let that go.
      writerAt: (id: string, field: string, seq: number): string | undefined => {
        const written = wroteOf(id)?.[field];
        if (!written) return undefined;
        let by: string | undefined;
        let any = false;
        for (const [op, who] of written.e) {
          const at = seqOf.get(op);
          // A change behind the walk ran before every change in it.
          if (at !== undefined && at >= seq) break;
          by = who ?? undefined;
          any = true;
        }
        // Kept from before then, or none kept at all: who wrote it then, or nobody this port knows.
        return any ? by : undefined;
      },
    };
    return {
      present: {
        getNode: (id) => this.store.recordOf(id)?.node,
        outEdges: (id) => this.store.edges(id, "out"),
        inEdges: (id) => this.store.edges(id, "in"),
      },
      log: { all: () => walked, length: head },
      writers,
    };
  }

  /** A seat's lens for one reading of the log along `timeline`: what `historyLens` says of it, on any timeline. */
  private lensAlong(seat: Principal, seated: Principal, timeline: Timeline, head: number, busy?: () => BusyMarks | undefined): SeatLens {
    const sight = new Map<string, boolean>();
    const sees = (id: string): boolean => {
      let seen = sight.get(id);
      if (seen === undefined) sight.set(id, (seen = this.store.seesId(seat, id)));
      return seen;
    };
    const writers = timeline.writers!;
    const kindOf = (id: string): string | undefined => {
      const record = this.store.recordOf(id);
      if (record) return record.node.kind;
      const gone = this.store.port.get([goneKey(id)])[0];
      return gone === undefined ? this.store.unplaced(id) : text(gone);
    };
    const servedAt = (node: AnyGraphNode, writer: (field: string) => string | undefined): AnyGraphNode | undefined => (sees(node.id) ? this.store.served(seat, node, undefined, undefined, { writer, fieldsKept: false }) : undefined);
    const shownAt = new Map<string, boolean>();
    const actor = isSystem(seat) || isBounded(seat) || isSharedSeat(seat) ? undefined : actingAs(seat).id;
    const told = this.toldHere(seated);
    const keepsSeat = seatsKept(seated);
    const base: SeatLens = {
      sees,
      shows: (id) => {
        let shown = shownAt.get(id);
        if (shown === undefined) {
          const record = this.store.recordOf(id);
          shownAt.set(id, (shown = sees(id) && (!record || servedAt(record.node, (field) => writerNow(record, field)) !== undefined)));
        }
        return shown;
      },
      served: ((node: AnyGraphNode) => servedAt(node, (field) => writers.writerAt(node.id, field, head))) as SeatLens["served"],
      servedWith: ((node: AnyGraphNode, writer: (field: string) => string | undefined) => servedAt(node, writer)) as SeatLens["servedWith"],
      optional: this.store.optionalField,
      kindOf,
      ...(actor !== undefined ? { actor } : {}),
      timeline,
      hides: () => true,
      busy: busy ?? (() => this.busyFor(seat)),
      toldTouches: () => told,
      reboundTouches: <N extends object>(node: N): N => {
        if (!told) return node;
        const record = node as Record<string, unknown>;
        const rebound = [CREATED_BY, UPDATED_BY].flatMap((field) => {
          const person = typeof record[field] === "string" ? this.store.reboundSeat(record[field] as string, keepsSeat) : undefined;
          return person === undefined || person === record[field] ? [] : [[field, person] as const];
        });
        return rebound.length > 0 ? ({ ...node, ...Object.fromEntries(rebound) } as N) : node;
      },
      keepsSeat,
    };
    const lens: SeatLens = { ...base, pin: () => lens };
    // A seat served the app as it is now is served the log by what is there now (`presentOnly`), as the memory store serves it.
    const present = (one: SeatLens): SeatLens => (servesPast(seated) ? (keepsRemoved(seated) ? { ...one, talk: this.store.talkApartFor(seated) } : one) : { ...one, present: this.presentHere(seated, one), talk: this.store.talkApartFor(seated) });
    if (isSystem(seated) || partialKinds(this.store.policy).size === 0) return present(lens);
    // What a sight keeps of each record's fields, as `served` reads it; bounded by another seat's sight, what either keeps.
    const maker = { creatorOf: (id: string) => this.store.makerOf(id) };
    const kept = (node: { readonly id: string; readonly kind: string }) => {
      const each = (isBounded(seated) ? seatsOf(seated) : [seated]).flatMap((one) => fieldsKept(this.store.policy, one, node as AnyGraphNode, this.store.judging as never, maker, false, false, this.store.seesOptions()) ?? []);
      return each.length === 0 ? undefined : (field: string) => each.some((keeps) => keeps(field));
    };
    const keeping = FIELD_SIGHT.keeping!(lens, kept, (id) => this.store.recordOf(id)?.node);
    return present({ ...keeping, pin: () => keeping });
  }

  /** The app as it is now in the port, as a seat is served it through `lens` (`presentNow`). */
  private presentHere(seat: Principal, lens: SeatLens): PresentNow {
    const graph = { getNode: (id: string) => this.store.recordOf(id)?.node, outEdges: (id: string) => this.store.edges(id, "out") };
    // A page of the history cannot say which suggestions still wait: each is served withheld, as the past is.
    const apart = this.store.apart;
    const now = presentNow({ graph, schema: apart.schema } as never, seat, lens);
    // Named apart under the store's key, as the memory store names them (`PortStore.apart`).
    return { ...now, someone: (author) => someoneIn(apart, author), batchApart: (batch) => batchApartIn(apart, batch), waiting: () => false };
  }

  /** What the log wrote lately, as `touchWeights` weighs the memory store's: its last ops, read once a head. */
  private touchedLately(): ReadonlyMap<string, number> {
    const head = this.store.head;
    if (this.touchedAt?.head !== head) {
      const from = Math.max(this.store.horizon, head - TOUCH_WINDOW);
      const ops = [...this.store.port.scan({ ...layout.log.between(from, head), limit: TOUCH_WINDOW })].map(([, value]) => parsed<Operation>(value));
      this.touchedAt = { head, weights: touchWeights(ops) };
    }
    return this.touchedAt.weights;
  }

  private touchedAt?: { readonly head: number; readonly weights: ReadonlyMap<string, number> };

}

const held = new WeakMap<PortStore<AnySchema>, PortHistory<AnySchema>>();

/** The one PortHistory a store has, made the first time it is asked for. */
export function portHistoryOf<S extends AnySchema>(store: PortStore<S>): PortHistory<S> {
  let one = held.get(store as unknown as PortStore<AnySchema>);
  if (!one) held.set(store as unknown as PortStore<AnySchema>, (one = new PortHistory(store as unknown as PortStore<AnySchema>)));
  return one as unknown as PortHistory<S>;
}

/** WORDS FOUND THROUGH THE PORT, as the seat is served them (`PortHistory.find`): the port's word index where it is built, else the records themselves, a page at a time. */
export function find<S extends AnySchema>(store: PortStore<S>, seat: Principal, query: string, ask: PortFindAsk = {}): PortFound {
  return portHistoryOf(store).find(seat, query, ask);
}

/** A PAGE OF THE APP'S HISTORY THROUGH THE PORT, as its seat is served it, read back from the head or from a cursor. */
export function historyPage<S extends AnySchema>(store: PortStore<S>, seat: Principal, ask: PortHistoryAsk = {}): PortHistoryPage {
  return portHistoryOf(store).historyPage(seat, ask);
}

/** The seq from which the port keeps every record's moments by key: a page of history read before it is judged along the log. */
export function momentsFrom<S extends AnySchema>(store: PortStore<S>): number {
  return portHistoryOf(store).momentsFrom();
}
