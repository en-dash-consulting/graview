import { numberAsRead } from "./days.js";
import { counted } from "./schema/define-node.js";
import { isArchived } from "./graph/archived.js";
import type { GraphNodeBase } from "./graph/types.js";
import { actingAs, boundPersonOf, grantsTo, isBounded, isSystem, ownAccountOf, seatedIn } from "./permissions/policy.js";
import { admitsSeat, fieldsJudged, heldAsOwner, linksJudgedEach, partialSight, scopedSight } from "./permissions/sight.js";
import type { Principal, Sight } from "./permissions/types.js";
import type { AnySchema } from "./schema/schema.js";
import { seatOf } from "./seat-of.js";
import { readsPublished } from "./publish.js";
import { seesEveryRecord } from "./seen.js";
import type { Store } from "./store.js";

/*
 * THE SIGHTED COUNT (Graview HQ feature:f-sighted-count; docs/larger-apps.md,
 * D3, D5, D8 and section 7, item 7): how many records of a kind a seat
 * sees, whether that number is exact, and as of which seq.
 *
 * IT LEADS WITH THE SEAT'S SIGHT. A seat that sees a kind whole is counted
 * from the kind's own count (N): exact, and nothing read. A seat that sees
 * only what a relation joins to its own record (`via`) is read from that
 * record's links (E): a seat that sees 10 records of 1,000,000 reads about
 * 10. Any other sight (`own`, `where`, `follows`, a union with one of them)
 * leads with the kind (K) — today's memory graph keeps no index by maker
 * (C) or by field (F); the port does — and each record read is judged by
 * the seat's own sight, the same judgment that serves it the record. A
 * record the seat may not see is never counted, whatever stream found it,
 * and a filter is held to the record as the seat is served it, so a field
 * kept from the seat matches nothing.
 *
 * IT STOPS AT ITS BUDGET, at every size alike (section 0: nothing switches
 * on an app's size). A read that reaches its budget answers what it counted
 * so far with `exact: false`, which a surface says as "at least n". Exact
 * is said only where one index answered the whole ask, or the read finished
 * inside its budget.
 */

/** How many records a count reads before it answers "at least": the same at every size. */
export const COUNT_BUDGET = 100_000;

/** A count asked of the records a seat sees. */
export interface CountAsk {
  /** The kind counted. */
  readonly kind: string;
  /**
   * Only records whose field holds this value, or one of these values, as
   * the seat is served the record: a field kept from the seat holds nothing.
   */
  readonly where?: Readonly<Record<string, unknown>>;
  /** Only records linked to this record (which the seat must see), by `relation` when given, either way unless `direction` says. */
  readonly linkedTo?: { readonly id: string; readonly relation?: string; readonly direction?: "out" | "in" };
}

/** What a sighted count answers. */
export interface SeenCount {
  /** How many records the seat sees: all of them when `exact`, else as many as were counted before the budget ran out. */
  readonly count: number;
  /** Whether `count` is the whole answer; false is "at least `count`". */
  readonly exact: boolean;
  /** The seq the count is as of: the store's served seq when it was read. */
  readonly asOf: number;
}

/** A sight-led read's answer: the count, and the first records the seat sees in the order they were read. */
export interface SeenRead<N = GraphNodeBase> extends SeenCount {
  readonly records: readonly N[];
}

export interface CountOptions {
  /**
   * How many records may be read before the answer is "at least"; `COUNT_BUDGET` when unsaid.
   * The host's to set, never a seat's: records the seat may not see are read against it too,
   * so a budget a seat could choose would let it learn how many there are.
   */
  readonly budget?: number;
}

export interface ReadOptions extends CountOptions {
  /** How many of the records seen to hand back, in the order they were read. */
  readonly limit?: number;
}

type Node = GraphNodeBase & Readonly<Record<string, unknown>>;
type Counted = Store<AnySchema>;
/** The graph a count reads: a store's, or a seat's view of one. */
type Reader = Counted["graph"];

/** Whether a filter's field holds on a record as the seat is served it. */
function holds(node: Node, where: Readonly<Record<string, unknown>> | undefined): boolean {
  if (!where) return true;
  for (const [field, wanted] of Object.entries(where)) {
    if (!Object.hasOwn(node, field)) return false;
    const value = node[field];
    const values = Array.isArray(value) ? value : [value];
    const allowed = Array.isArray(wanted) ? wanted : [wanted];
    if (!values.some((one) => allowed.includes(one))) return false;
  }
  return true;
}

/**
 * THE STREAMS A SEAT'S SIGHT OF A KIND LEADS WITH: the relations from its
 * own record when every sight that may grant it the kind is a `via` (each
 * such sight shows only what its relation joins to the seat's record),
 * else undefined, which reads the kind. A sight this cannot be sure of
 * reads the kind: the stream is only where the read starts, never what is
 * counted, so leading wider costs reading, and never a record.
 */
function viaStreams(store: Counted, seat: Principal, kind: string): { readonly ids: readonly string[]; readonly relations: readonly string[] } | undefined {
  const sights = (store.policy?.sees ?? []) as readonly Sight[];
  if (sights.length === 0 || isBounded(seat)) return undefined;
  const seated = seatedIn(store.graph as never, seat);
  // A store that holds only what its host served this seat may hold no record of its own to read links from: the host judged them, and the kind is read.
  const judgedThere = linksJudgedEach(store as never, seated);
  if (judgedThere === true || (Array.isArray(judgedThere) && judgedThere.some(Boolean))) return undefined;
  const acting = actingAs(seated);
  const granting = sights.filter((sight) => sight.kinds.includes(kind) && grantsTo(sight, acting));
  if (granting.length === 0 || granting.some((sight) => sight.via === undefined)) return undefined;
  const account = ownAccountOf(acting);
  if (account === undefined) return { ids: [], relations: [] };
  const ids = [...new Set([account, boundPersonOf(acting)].filter((id): id is string => id !== undefined))];
  return { ids, relations: [...new Set(granting.map((sight) => sight.via!))] };
}

/**
 * Whether the seat sees every record of the kind, by the kind's own count:
 * `seesEveryRecord` (modules, required links, a seat bounded by another),
 * and one sight that alone shows it the kind whole — reaching it, admitting
 * it, scoped by nothing and showing fields the store can judge.
 */
function seesWhole(store: Counted, seat: Principal, kind: string): boolean {
  if (!seesEveryRecord(store as never, seat)(kind)) return false;
  const sights = (store.policy?.sees ?? []) as readonly Sight[];
  if (sights.length === 0 || isSystem(seat)) return true;
  const acting = actingAs(seatedIn(store.graph as never, seat));
  const judged = fieldsJudged(store);
  // The owner held on the kind is shown it only by a sight that binds them, asked of the seat as `sees` asks it.
  const bound = heldAsOwner(store.policy, seat, kind);
  return sights.some((sight) => sight.kinds.includes(kind) && grantsTo(sight, acting) && (!bound || sight.owner === "bound") && admitsSeat(sight, seat) && !sight.own && !sight.via && !scopedSight(sight) && (judged || !partialSight(sight)));
}

/**
 * THE RECORDS OF A KIND A SEAT SEES, LED BY ITS SIGHT: how many, whether
 * that is all of them, as of which seq, and the first `limit` of them in
 * the order they were read (none unless asked). Every record handed back
 * or counted is one the seat is served, as it is served it.
 */
export function readSeen<N = GraphNodeBase, S extends AnySchema = AnySchema>(given: Store<S>, asked: Principal | undefined, ask: CountAsk, options: ReadOptions = {}): SeenRead<N> {
  const store = given as unknown as Counted;
  const owner = seatOf(store);
  // No seat named: the seat a view is of, else the store as it stands — every record it holds, as a page holds what its host served it.
  const seat = asked ?? owner?.principal;
  const base = (seat && owner ? owner.store : store) as Counted;
  // A seat named is served as it is served anywhere (a reader what was published); none named, the view handed in.
  const view = (asked === undefined ? store : base.seenBy(asked)) as Counted;
  // The head as this seat is served it: the store's own graph is read and each record judged. Any other view (as readers are served, a past) is read as it serves.
  const head = seat !== undefined && (view === base || (!readsPublished(base.publishing, seat) && view === base.seenBy(seat)));
  const full = (head ? base.graph : view.graph) as unknown as Reader;
  const seen = view.graph as unknown as Reader;
  const asOf = (view as { readonly servedSeq?: number }).servedSeq ?? base.log.length;
  const budget = Math.max(0, Math.floor(options.budget ?? COUNT_BUDGET));
  const limit = Math.max(0, Math.floor(options.limit ?? 0));
  const { kind, where, linkedTo } = ask;
  const records: N[] = [];
  let count = 0;
  let read = 0;
  const met = new Set<string>();
  /** Reads one record of a stream: false once the budget is spent and the read must stop. */
  const take = (node: Node, alreadyServed: boolean): boolean => {
    if (met.has(node.id)) return true;
    if (read >= budget) return false;
    read++;
    met.add(node.id);
    if (node.kind !== kind || isArchived(node)) return true;
    const served = head && !alreadyServed ? (seen.getNode(node.id) as Node | undefined) : node;
    if (!served || isArchived(served) || !holds(served, where)) return true;
    count++;
    if (records.length < limit) records.push(served as N);
    return true;
  };
  const answer = (exact: boolean): SeenRead<N> => ({ count, exact, asOf, records });
  // The kind (K): the one read of a whole kind here, which the port answers from its index.
  // Read as the seat is served it, judged once for the whole read as a page's list is: the memory graph's whole kind, which the port pages.
  const ofKind = (): readonly Node[] => seen.nodesOfKind(kind as never) as unknown as readonly Node[];
  /** Reads a stream; `served` when its records come as the seat is served them, else each is judged. */
  const through = (nodes: Iterable<Node>, served = false): boolean => {
    for (const node of nodes) if (!take(node, served)) return false;
    return true;
  };

  // Linked to one record: that record's links (E), and nothing when the seat may not see the record itself.
  if (linkedTo) {
    if (!seen.getNode(linkedTo.id)) return answer(true);
    const ways = linkedTo.direction ? [linkedTo.direction] : (["out", "in"] as const);
    // The links the seat is served (`outEdges`, `inEdges` of its view), and the record at each far end as it is served it.
    const ends = (way: "out" | "in"): readonly Node[] =>
      (way === "out" ? seen.outEdges(linkedTo.id, linkedTo.relation) : seen.inEdges(linkedTo.id, linkedTo.relation)).flatMap((edge) => (seen.getNode(way === "out" ? edge.to : edge.from) as Node | undefined) ?? []);
    for (const way of ways) if (!through(ends(way), true)) return answer(false);
    return answer(true);
  }
  // The kind whole, by its own count (N): exact, and only the records handed back are read.
  if (!where && (seat === undefined || (head && !full.heldFromHost?.kinds.has(kind) && seesWhole(base, seat, kind)))) {
    count = full.count(kind as never);
    if (limit > 0) for (const node of ofKind()) {
      if (records.length >= limit) break;
      records.push(node as N);
    }
    return { count, exact: true, asOf, records };
  }
  // Only what a relation joins to the seat's own record: those links (E), each record judged.
  const via = seat !== undefined && head && !full.heldFromHost?.kinds.has(kind) ? viaStreams(base, seat, kind) : undefined;
  if (via) {
    for (const id of via.ids) for (const relation of via.relations) for (const way of ["in", "out"] as const) if (!through(full[way](id, relation) as unknown as readonly Node[])) return answer(false);
    return answer(true);
  }
  // Else the kind (K), each record judged by the seat's sight.
  return answer(through(ofKind(), true));
}

/**
 * HOW MANY RECORDS OF A KIND A SEAT SEES (`readSeen` without the records):
 * `{ count, exact, asOf }`. Say it with `seenCountSaid` or `countedSeen`.
 * Asked of a seat's view with no seat, it counts as that seat; of a store
 * with none, every record the store holds — a page's store holds what its
 * host served its seat.
 */
export function countSeen<S extends AnySchema>(store: Store<S>, seat: Principal | undefined, ask: CountAsk, options: CountOptions = {}): SeenCount {
  const { count, exact, asOf } = readSeen(store, seat, ask, { ...options, limit: 0 });
  return { count, exact, asOf };
}

/** A count in words, in the page's locale: "1,204", or "at least 2,000" where the count was cut. */
export const seenCountSaid = (seen: Pick<SeenCount, "count" | "exact">, locale?: string): string => (seen.exact ? numberAsRead(seen.count, locale) : `at least ${numberAsRead(seen.count, locale)}`);

/** A kind's count in words, in the page's locale: "12 tasks", "1 task", or "at least 2,000 tasks" where it was cut. */
export const countedSeen = (schema: Parameters<typeof counted>[0], kind: string, seen: Pick<SeenCount, "count" | "exact">): string => `${seen.exact ? "" : "at least "}${counted(schema, kind, seen.count)}`;
