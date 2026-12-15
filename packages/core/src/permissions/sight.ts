import type { GraphEdge } from "../graph/types.js";
import type { ArchivedOption } from "../graph/archived.js";
import type { Epoch, LogReading } from "../ops/log.js";
import type { Operation } from "../ops/types.js";
import { actingAs, boundPersonOf, grantsTo, isBounded, isLinkVisitor, isSystem, isVisitorSeat, ownsId, seatsOf, visitorAskerOf } from "./policy.js";
import type { SeatLens } from "../ops/withheld.js";
import type { Policy, Principal, Sight } from "./types.js";
import type { AnySchema } from "../schema/schema.js";

/** What a store reads to judge a seat's sight: its policy, its graph and its log. */
export interface Judged {
  readonly policy: Policy | undefined;
  readonly graph: {
    getNode(id: string): { readonly id: string; readonly kind: string } | undefined;
    out(id: string): readonly { readonly id: string }[];
    in(id: string): readonly { readonly id: string }[];
    /** A store's own graph says its links, so an op can be judged where it stood (FR-55). */
    outEdges?(id: string): readonly GraphEdge[];
    inEdges?(id: string): readonly GraphEdge[];
    /** The record of the people kind a seat is bound to (`Graph.personBoundTo`): who `$me`, `own` and `self` read it as. */
    personBoundTo?(seat: string): string | undefined;
    /** Whether any record is bound to a seat now: a graph every seat but the host's is served without the mark. */
    hasPersonSeats?(): boolean;
  };
  readonly log: LogReading;
  /** The kinds of the modules this workspace has off (FR-12), kept from every seat as a sight keeps a record. */
  readonly modules?: { readonly disabledKinds: ReadonlySet<string> };
  /** The declaration, to say which of a kind's fields a record may be served without (FR-55). */
  readonly schema?: { tryDefinition(kind: string): { readonly fields: unknown } | undefined };
}

/** Which fields of a record a seat may not see: a test of a field, or undefined when it sees them all. */
export type FieldsKept = (node: { readonly id: string; readonly kind: string }) => ((field: string) => boolean) | undefined;

/**
 * A SIGHT THAT SHOWS ONLY SOME FIELDS (Roadmap f-field-sight) — `hide` or
 * `fields` — is judged by `@graview/core/field-sight`, which fills these in
 * as it loads: a host that serves seats loads it (`@graview/ship`'s
 * server entry does). Until it is loaded such a sight shows nothing,
 * so a store that cannot judge a field keeps the record rather than serve
 * the field. A store that holds only what its host served one seat
 * (`openRemote`'s) is put in `served` as a mirror: the host judged it, and
 * IT shows what it was served — that store alone, never another store the
 * same page holds whole.
 */
export const FIELD_SIGHT: {
  /** Whether field sight is loaded: a sight that shows only some fields shows what it shows, in every store. */
  on?: boolean;
  /** The stores that hold only what their host served one seat: each shows what it holds, though field sight is not loaded. */
  readonly served: WeakSet<object>;
  /** A seat's lens, made to keep the fields its sight keeps. */
  lens?: (lens: SeatLens, store: Judged, principal: Principal) => SeatLens;
  /** The fields one seat may not see, record by record; undefined when it sees every one. */
  keptFrom?: (store: Judged, principal: Principal) => FieldsKept | undefined;
  /** A policy whose sights name a place field, widened to name its point with it (`place-points.ts`). */
  points?: <P extends Policy>(policy: P | undefined, schema: AnySchema) => P | undefined;
} = { served: new WeakSet() };

/** Whether a sight shows only some fields: an allow list, or fields it hides. */
export const partialSight = (sight: Sight): boolean => sight.fields !== undefined || (sight.hide?.length ?? 0) > 0;

/**
 * WHETHER SOME SIGHT MAY KEEP A FIELD OF A KIND FROM SOME ROLE: it hides it,
 * or shows the kind with a list of fields that leaves it out. A record's id
 * is served wherever the record is, so an id is never minted from such a
 * field (Roadmap f-field-sight): it would say the value to a role the field
 * is kept from.
 */
export const mayKeepField = (sees: readonly Pick<Sight, "kinds" | "fields" | "hide">[] | undefined, kind: string, field: string): boolean =>
  (sees ?? []).some((sight) => sight.kinds.includes(kind) && (sight.hide?.includes(field) === true || (sight.fields !== undefined && !sight.fields.includes(field))));

/**
 * WHETHER A NAME AN ID WOULD BE MINTED FROM QUOTES A KEPT FIELD: it holds
 * the words of a field of the kind, among those given, that `keeps` says
 * some sight may keep from a role. The one rule every minted id goes by —
 * an act's own `freshId`, a day of a series changed apart, an imported row:
 * where it does, the id is minted from the kind's name instead.
 */
export const quotesKeptField = (name: string, kind: string, fields: Readonly<Record<string, unknown>>, keeps: (kind: string, field: string) => boolean): boolean =>
  Object.entries(fields).some(([field, value]) => typeof value === "string" && value.trim() !== "" && name.includes(value.trim()) && keeps(kind, field));

/**
 * WHETHER A STORE MAY SHOW A SIGHT THAT SHOWS ONLY SOME FIELDS: field sight
 * is loaded and keeps them, or the store is a mirror of what its host
 * served (`FIELD_SIGHT.served`). Otherwise such a sight shows nothing.
 */
export const fieldsJudged = (store: object): boolean => FIELD_SIGHT.on === true || FIELD_SIGHT.served.has(store);

/** The edges a graph can be asked about, to say what is joined to whom. */
interface Joined {
  out(id: string, kind?: string, options?: ArchivedOption): readonly { readonly id: string }[];
  in(id: string, kind?: string): readonly { readonly id: string }[];
  /** The record an id names, where the reader can say: what a sight that `follows` a field reads. */
  getNode?(id: string): ({ readonly id: string; readonly kind: string } & Record<string, unknown>) | undefined;
  /** What the graph holds, where it says: whether a kind declares a relation of a name a sight reads. */
  readonly schema?: { tryDefinition(kind: string): { readonly edges?: Readonly<Record<string, unknown>> } | undefined };
}

/** Whether a sight shows only some of a kind's records by what they hold (`where`, `follows`), as `own` and `via` show only some by whose they are. */
/**
 * Whether a record's field names the seat (`Sight.mine`): its account, or
 * the person it is bound to — for a visitor, the one visitor behind the seat
 * (`visitorAskerOf`), never the seat every signed-out visitor shares. A
 * record that names nobody is nobody's.
 */
export const mineBy = (principal: Principal, value: unknown): boolean =>
  // A visitor no other shares (a form's, by its own id) is still its own account too.
  typeof value === "string" && (value === visitorAskerOf(principal) || (!principal.shared && !principal.onBehalfOf?.shared && ownsId(principal, value)));

/** The sights only somebody who joined the app is shown by: never a visitor nor a person on a link who is not a member, whatever roles it holds (the app's owners' sight of a room to them). */
const MEMBERS_ONLY = new WeakSet<object>();

/** Mark a sight as one only somebody who joined the app is shown by. */
export function membersOnly<T extends object>(sight: T): T {
  MEMBERS_ONLY.add(sight);
  return sight;
}

/** Whether a sight shows this principal anything for its seat alone: a members-only sight shows a visitor, or a person on a link who is not a member (`Principal.linkVisitor`), nothing. */
export const admitsSeat = (sight: object, principal: Principal): boolean => !MEMBERS_ONLY.has(sight) || (!isVisitorSeat(principal) && !isLinkVisitor(principal));

export const scopedSight = (sight: Sight): boolean => sight.where !== undefined || sight.unless !== undefined || sight.follows !== undefined || sight.mine !== undefined;

/** The role a host gives an app's owners: `owner`. */
export const OWNER_ROLE = "owner";

const BOUND = new WeakMap<readonly Sight[], ReadonlySet<string>>();

/**
 * THE KINDS THAT BIND THE APP'S OWNER (Graview HQ
 * feature:f-sight-binds-the-owner): each a sight with `owner: "bound"`
 * names. On these the owner is shown a record only by such a sight.
 */
export function ownerBoundKinds(policy: Pick<Policy, "sees"> | undefined): ReadonlySet<string> {
  const sees = policy?.sees ?? [];
  let kinds = BOUND.get(sees);
  if (!kinds) BOUND.set(sees, (kinds = new Set(sees.flatMap((sight) => (sight.owner === "bound" ? sight.kinds : [])))));
  return kinds;
}

/**
 * Whether a seat is the app's owner as a sight judges it: it holds the
 * `owner` role, or acts for somebody who does — whatever roles of its own
 * it acts with, since what it sees as their own is still the owner's.
 */
export const holdsOwner = (principal: Principal): boolean => {
  if (isSystem(principal)) return false;
  for (let seat: Principal | undefined = principal; seat; seat = seat.onBehalfOf) if ((seat.roles ?? []).includes(OWNER_ROLE)) return true;
  return false;
};

/** Whether the owner's binding holds this seat on a kind: the kind binds the owner, and the seat is the owner. */
export const heldAsOwner = (policy: Pick<Policy, "sees"> | undefined, principal: Principal, kind: string): boolean => ownerBoundKinds(policy).has(kind) && holdsOwner(principal);

/**
 * WHETHER A SIGHT MAY SHOW A SEAT RECORDS OF A KIND AT ALL: its roles cover
 * the seat (`grantsTo`), and where the kind binds the owner and the seat is
 * the owner, the sight is one that binds them. The one test every reading
 * of who sees a kind goes by, so the owner's binding is never one surface's.
 */
export const sightReaches = (policy: Pick<Policy, "sees"> | undefined, sight: Sight, principal: Principal, kind: string): boolean =>
  grantsTo(sight, principal) && (sight.owner === "bound" || !heldAsOwner(policy, principal, kind));

/** The kinds a policy keeps to those its sights name. */
export function sightedKinds(policy: Policy | undefined): ReadonlySet<string> {
  return new Set((policy?.sees ?? []).flatMap((sight) => sight.kinds));
}

/**
 * WHAT THE LOG KNOWS ABOUT A RECORD that the graph may no longer: its kind
 * (a record since removed is still judged as what it was) and who made it.
 */
export interface Records {
  kindOf(id: string): string | undefined;
  /** The id of the seat that first added it — the person, for an agent acting for one. */
  creatorOf(id: string): string | undefined;
  /**
   * WHETHER IT KNOWS EVERY RECORD THE LOG EVER HELD (FR-199): read from seq
   * 0, or opened on a checkpoint that keeps the kinds of the records behind
   * it (`Epoch.removed`). When not — a checkpoint written before that — an
   * id it cannot place may be a record made and removed behind the
   * horizon, and the seat view judges it as one of the kind its id names.
   */
  readonly knowsAll: boolean;
  /** Whether the log ever held a record of this kind: added, or removed behind its checkpoint. */
  held(kind: string): boolean;
}

/** A log as `recordsOf` reads it: its ops, and, for an `OperationLog`, the seq it has reached (FR-23). */
export interface RecordedLog {
  all(): readonly Operation[];
  /** The seq the next op takes, counting what a compaction archived; without it, the ops it holds. */
  readonly length?: number;
  /** Its epochs, for a log compacted behind a checkpoint that names who made what behind it (`Epoch.creators`) and what each record removed behind it was (`Epoch.removed`). */
  epochs?(): readonly Epoch[];
}

/** What one op wrote into the index, so a log cut back can take it out again. */
interface Entry {
  readonly seq: number;
  readonly id: string;
  readonly creator: boolean;
}

/** The index one log keeps: the ops it read from seq `base` up to `end`, and what each wrote. */
interface Index {
  base: number;
  end: number;
  read: Operation[];
  readonly kinds: Map<string, string>;
  /** How many of the records it read are of each kind. */
  readonly counts: Map<string, number>;
  readonly creators: Map<string, string>;
  readonly entries: Entry[];
  readonly records: Records;
}

const INDEXES = new WeakMap<object, Index>();

/**
 * A fresh index for a log that begins at seq `base`, knowing the makers its
 * checkpoint kept behind it and the kinds of the records removed behind it
 * — and so every record the log ever held, from seq 0 or from a checkpoint
 * that kept those kinds.
 */
function indexFrom(base: number, checkpoint: Epoch | undefined): Index {
  const kinds = new Map<string, string>(Object.entries(checkpoint?.removed ?? {}));
  const creators = new Map<string, string>(Object.entries(checkpoint?.creators ?? {}));
  const knowsAll = base === 0 || checkpoint?.removed !== undefined;
  const counts = new Map<string, number>();
  for (const kind of kinds.values()) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return { base, end: base, read: [], kinds, counts, creators, entries: [], records: { kindOf: (id) => kinds.get(id), creatorOf: (id) => creators.get(id), knowsAll, held: (kind) => (counts.get(kind) ?? 0) > 0 } };
}

/** Reads one op into the index: the kind of each record it first adds or removes, and who first made one. */
function readInto(index: Index, op: Operation): void {
  const seq = index.end;
  for (const primitive of op.primitives) {
    if (primitive.op !== "add-node" && primitive.op !== "remove-node") continue;
    const { id, kind } = primitive.node;
    if (!index.kinds.has(id)) {
      index.kinds.set(id, kind);
      index.counts.set(kind, (index.counts.get(kind) ?? 0) + 1);
      index.entries.push({ seq, id, creator: false });
    }
    if (primitive.op !== "add-node" || index.creators.has(id) || op.undoes !== undefined) continue;
    const by = actingAs(op.author as Principal).id;
    if (by === undefined) continue;
    index.creators.set(id, by);
    index.entries.push({ seq, id, creator: true });
  }
  index.read.push(op);
  index.end++;
}

/** Takes out what the ops from `seq` on wrote: the log was cut back there. */
function cutBack(index: Index, seq: number): void {
  while (index.entries.length > 0 && index.entries.at(-1)!.seq >= seq) {
    const entry = index.entries.pop()!;
    if (!entry.creator) {
      const kind = index.kinds.get(entry.id);
      if (kind !== undefined) index.counts.set(kind, (index.counts.get(kind) ?? 1) - 1);
    }
    (entry.creator ? index.creators : index.kinds).delete(entry.id);
  }
  index.read.length = seq - index.base;
  index.end = seq;
}

/**
 * The records a log names, read from its add- and remove-node primitives.
 * The first op that added a record made it: putting one back by an undo is
 * not a new author.
 *
 * KEPT AS THE LOG GOES (FR-51), as the label index follows the graph: a
 * call reads only the ops appended since the last one, so a commit costs
 * its own ops, not the log's. A log cut back (`truncate`, under a rebase)
 * is noticed by its ops no longer being the ones read, and what they wrote
 * is taken out, back to where the log and the index still agree. A log
 * compacted behind its horizon (FR-23) keeps what the index had already
 * read of the archived ops, so a record made behind the horizon is still
 * known by its maker for as long as this log is open. A log OPENED
 * compacted never read them: it knows them from its checkpoint, which keeps
 * who made each record behind it (`Epoch.creators`, written by
 * `store.checkpoint`) and what kind each record behind it that its graph
 * does not hold was (`Epoch.removed`, FR-199); a checkpoint without those
 * (one written before they existed) leaves it knowing them from the
 * horizon on, and saying so (`knowsAll`).
 * The `Records` returned is the same object every time, and answers as of
 * the last call.
 */
export function recordsOf(log: RecordedLog): Records {
  const ops = log.all();
  const end = typeof log.length === "number" ? log.length : ops.length;
  const first = end - ops.length;
  let index = INDEXES.get(log);
  if (index && index.base <= first && first <= index.end) {
    // Back to the last seq where the log still holds the op the index read: a log is only ever cut from its end.
    let agreed = Math.min(index.end, end);
    while (agreed > first && ops[agreed - 1 - first] !== index.read[agreed - 1 - index.base]) agreed--;
    if (agreed === first && first > index.base && agreed < index.end) {
      // It disagrees all the way back to its horizon: not the log this index read.
      index = undefined;
    } else {
      if (agreed < index.end) cutBack(index, agreed);
      // What a compaction archived is no longer held here to compare against (FR-23).
      if (first > index.base) {
        index.read = index.read.slice(first - index.base);
        index.base = first;
      }
    }
  } else index = undefined;
  if (!index) INDEXES.set(log, (index = indexFrom(first, first > 0 ? checkpointOf(log, first) : undefined)));
  for (let seq = index.end; seq < end; seq++) readInto(index, ops[seq - first]!);
  return index.records;
}

/** The checkpoint a log compacted at `seq` begins from: the last epoch marked `horizon`, when it is there. */
function checkpointOf(log: RecordedLog, seq: number): Epoch | undefined {
  const checkpoint = [...(log.epochs?.() ?? [])].reverse().find((epoch) => epoch.horizon);
  return checkpoint?.seq === seq ? checkpoint : undefined;
}

/**
 * WHAT A CHECKPOINT AT `seq` KEEPS OF THE RECORDS BEHIND IT, from the log:
 *
 *   - `creators` (`Epoch.creators`): record id to the seat that first
 *     added it, in the order they were made — what the log's checkpoint
 *     already kept, then what the ops it holds before `seq` add;
 *   - `removed` (`Epoch.removed`, FR-199): record id to kind, for every
 *     record the log made or removed before `seq` that `held` (the
 *     checkpoint's graph) does not hold — so a store opened on it still
 *     knows a field naming one names a record, and of what kind. Absent
 *     when the log does not know every record it held (`knowsAll`): a
 *     checkpoint written from it would claim to.
 */
export function behind(log: RecordedLog, seq: number, held: (id: string) => boolean): { creators: Record<string, string>; removed?: Record<string, string> } {
  recordsOf(log);
  const index = INDEXES.get(log)!;
  const after = [new Set<string>(), new Set<string>()];
  for (let at = index.entries.length - 1; at >= 0 && index.entries[at]!.seq >= seq; at--) after[+index.entries[at]!.creator]!.add(index.entries[at]!.id);
  const creators: Record<string, string> = {};
  const removed: Record<string, string> = {};
  for (const [id, by] of index.creators) if (!after[1]!.has(id)) creators[id] = by;
  for (const [id, kind] of index.kinds) if (!after[0]!.has(id) && !held(id)) removed[id] = kind;
  return index.records.knowsAll ? { creators, removed } : { creators };
}

/**
 * Whether a principal may see one record.
 *
 * ONE MEANING, the document's and the framework's alike (FR-02). With no
 * `sees`, everybody sees everything. Once a policy says who sees what, it
 * says it for every kind: a kind no sight names is seen by nobody but the
 * system — the host's own seat — which is how a store fails closed when a
 * kind is added and nobody said who sees it. A kind a sight names is seen
 * by the roles it lists, and with `own` only the principal's own records:
 * their record itself, what an edge joins to it ("a shopper sees their own
 * test drives" without a field naming the owner), and what they made. With
 * `via`, only what that one relation joins to their record.
 */
export function sees(
  policy: Policy | undefined,
  principal: Principal,
  node: { readonly id: string; readonly kind: string },
  graph: Joined,
  /** Who made a record, from the log; without it, `own` reads the graph alone. */
  records?: Pick<Records, "creatorOf">,
  /** Whether a sight that shows only some fields may show the record (`fieldsJudged`); without it, only when field sight is loaded. */
  judged: boolean = FIELD_SIGHT.on === true,
  /** Whether the record's links to the seat's own were judged by the host that served it and cannot be read here (`ownLinksJudgedThere`); for a bounded seat, one answer a seat (`linksJudgedEach`). */
  linksJudgedAsked: boolean | readonly boolean[] = false,
): boolean {
  if (!policy?.sees?.length) return true;
  // A seat bounded by another's sight sees what both see (Graview HQ feature:f-seat-bounded-by-another-seat).
  if (isBounded(principal)) return seatsOf(principal).every((seat, at) => sees(policy, seat, node, graph, records, judged, typeof linksJudgedAsked === "boolean" ? linksJudgedAsked : (linksJudgedAsked[at] ?? false)));
  const linksJudged = typeof linksJudgedAsked === "boolean" ? linksJudgedAsked : (linksJudgedAsked[0] ?? false);
  // The system sees what it keeps; an agent sees what it AND its person may (FR-06, FR-17).
  if (isSystem(principal)) return true;
  // A sight that shows only some fields shows nothing until they can be judged: it fails closed (Roadmap f-field-sight).
  const sights = policy.sees.filter((sight) => sight.kinds.includes(node.kind) && (judged || !partialSight(sight)));
  if (sights.length === 0) return false;
  const asked = principal;
  principal = actingAs(principal);
  // The owner held on this kind is shown it only by a sight that binds them, and never for having made it (Graview HQ feature:f-sight-binds-the-owner).
  const bound = heldAsOwner(policy, asked, node.kind);
  return sights.some((sight) => {
    if (!grantsTo(sight, principal) || !admitsSeat(sight, asked) || (bound && sight.owner !== "bound")) return false;
    if (!meetsHeld(policy, principal, sight, node, graph, records, judged, linksJudged)) return false;
    if (!sight.own && !sight.via) return true;
    const me = principal.id;
    if (me === undefined) return false;
    // Held where the host served this seat, and its link to the seat's own record left there: the host read it, and served the record.
    if (linksJudged) return true;
    // `via` reads the one relation, at either end, and nothing else (Roadmap: visibility scoped by relation).
    const mine = (other: { readonly id: string }) => ownsId(principal, other.id);
    return sight.via
      ? graph.out(node.id, sight.via).some(mine) || graph.in(node.id, sight.via).some(mine)
      : mine(node) || graph.out(node.id).some(mine) || graph.in(node.id).some(mine) || (!bound && records?.creatorOf(node.id) === me);
  });
}

/**
 * WHETHER A STORE CANNOT READ A SEAT'S LINKS TO ITS OWN RECORD (Graview HQ
 * feature:f-via-sight-without-people-sight). A store that holds only what
 * its host served one seat (`openRemote`'s, `FIELD_SIGHT.served`) holds no
 * record of the seat's own when the seat may not see the people kind: the
 * host left that record out, and every link to it with it. An `own` or
 * `via` sight there, or a `mine` that names the seat through a relation,
 * has no link left to read, though the host read it and served the record
 * for it. Such a store shows what it holds by those sights, as it shows a
 * field the host judged: never a record it was not served. Only the seat
 * it was served to, with the roles it was served as: another seat judged
 * on the same store, or the same one with other roles (a preview as
 * somebody else), reads the links as it always has. A store that holds
 * the seat's own record reads its links as the host does, and any other
 * store judges as it always has. A moment of such a store (`pastOf`) and a
 * rehearsal of it (`previewAll`) are such stores too (Graview HQ
 * feature:f-via-sight-in-history-and-follows); a moment shows what the
 * page holds now as it stood then, so a record that became the seat's
 * later reads as the seat's before it was, as nothing on the page can say
 * when its link was made.
 *
 * Asked of the seat as it is bound there (`seatedIn`).
 */
export function ownLinksJudgedThere(store: Pick<Judged, "graph" | "log">, principal: Principal): boolean {
  // A seat bounded by another's sight is asked seat by seat (`linksJudgedEach`).
  if (isBounded(principal)) return false;
  return linksJudgedFor(store, principal, (store as { readonly by?: Principal }).by);
}

/**
 * WHETHER A STORE CANNOT READ EACH SEAT'S LINKS TO ITS OWN RECORD, for a
 * seat bounded by another's sight (`Principal.boundBy`): one answer for
 * each of `seatsOf(principal)`, judged as `ownLinksJudgedThere` judges one
 * seat — the store served to that same bounded seat, and the seat's own
 * record not held there. The host judged both, and a store that holds
 * only what it served shows what it holds by them. A seat bounded by none:
 * `ownLinksJudgedThere`.
 */
export function linksJudgedEach(store: Pick<Judged, "graph" | "log">, principal: Principal): boolean | readonly boolean[] {
  if (!isBounded(principal)) return ownLinksJudgedThere(store, principal);
  const seats = seatsOf(principal);
  const by = (store as { readonly by?: Principal }).by;
  const served = by !== undefined && isBounded(by) ? seatsOf(by) : [];
  return seats.map((seat, at) => served.length === seats.length && linksJudgedFor(store, seat, served[at]));
}

/** `ownLinksJudgedThere` for one seat, against the seat the store was opened for. */
function linksJudgedFor(store: Pick<Judged, "graph" | "log">, principal: Principal, seat: Principal | undefined): boolean {
  if (!FIELD_SIGHT.served.has(store) || isSystem(principal)) return false;
  const me = actingAs(principal).id;
  // The seat the store was opened for (`Store`'s own, as `offersTouches` reads it).
  if (me === undefined || seat === undefined || isSystem(seat) || actingAs(seat).id !== me || !sameRoles(actingAs(seat).roles, actingAs(principal).roles)) return false;
  const bound = boundPersonOf(principal);
  // A person a rehearsal made itself (a profile's, made first as `apply` would) is none the host served: it has no link the host read.
  const made = (store as { readonly rehearsing?: boolean }).rehearsing === true ? madeInRehearsal(store.log.all()) : undefined;
  const held = (id: string) => store.graph.getNode(id) !== undefined && made?.has(id) !== true;
  return !held(me) && (bound === undefined || !held(bound));
}

/** The records a rehearsal's own ops made (batch `preview`, `Store.previewAll`): a store mints that batch only while it rehearses, so no host keeps one. */
const madeInRehearsal = (ops: readonly Operation[]): ReadonlySet<string> =>
  new Set(ops.flatMap((op) => (op.batch === "preview" ? op.primitives.flatMap((one) => (one.op === "add-node" ? [one.node.id] : [])) : [])));

/** Whether two seats hold the same roles, in any order. */
const sameRoles = (one: readonly string[] | undefined, other: readonly string[] | undefined): boolean => {
  const a = new Set(one ?? []);
  const b = new Set(other ?? []);
  return a.size === b.size && [...a].every((role) => b.has(role));
};

/**
 * THE RECORDS A RECORD NAMES BY ONE NAME: the records its relation of that
 * name joins it to, where its kind declares one — a document's records
 * link by relations — or else the id its field holds (Graview HQ
 * feature:f-sight-follows-record-state). A field that holds no id names
 * none; a relation that joins none is said apart (`relation`), since a
 * record shown only by what it links to is shown by nothing then.
 */
function namedBy(node: { readonly id: string; readonly kind: string }, name: string, graph: Joined): { readonly ids: readonly string[]; readonly relation: boolean } {
  const edges = graph.schema?.tryDefinition(node.kind)?.edges;
  const value = (node as Record<string, unknown>)[name];
  // Archived or not: a record set aside is still the one it names, and still judged. A graph that cannot say reads the relation where the record has no field.
  if (edges !== undefined ? Object.hasOwn(edges, name) : value === undefined) return { ids: graph.out(node.id, name, { archived: "all" }).map((other) => other.id), relation: true };
  return { ids: typeof value === "string" && value !== "" ? [value] : [], relation: false };
}

/** The records being judged by what they follow, so two kinds that follow each other end rather than ask forever. */
const FOLLOWING = new Set<string>();

/**
 * WHETHER A RECORD MEETS WHAT A SIGHT ASKS OF WHAT IT HOLDS (Graview HQ
 * feature:f-chat-rooms, f-sight-follows-record-state): a value of one
 * field (`where`, `unless`), a record it names that the seat sees
 * (`follows`), and the seat itself named (`mine`). A record gone, or one
 * read without its fields, is not shown by it.
 */
export function meetsHeld(
  policy: Policy,
  principal: Principal,
  sight: Sight,
  node: { readonly id: string; readonly kind: string },
  graph: Joined,
  records?: Pick<Records, "creatorOf">,
  judged: boolean = FIELD_SIGHT.on === true,
  linksJudged: boolean = false,
): boolean {
  if (sight.where && !sight.where.is.includes((node as Record<string, unknown>)[sight.where.field])) return false;
  if (sight.unless && sight.unless.is.includes((node as Record<string, unknown>)[sight.unless.field])) return false;
  if (sight.follows !== undefined) {
    // A record read without its links (one since removed) cannot say what it follows.
    if (!graph.getNode || FOLLOWING.has(node.id)) return false;
    const named = namedBy(node, sight.follows, graph);
    if (named.relation && named.ids.length === 0) return false;
    FOLLOWING.add(node.id);
    try {
      for (const id of named.ids) {
        const other = graph.getNode(id);
        if (!other || other.kind === node.kind || !sees(policy, principal, other, graph, records, judged, linksJudged)) return false;
      }
    } finally {
      FOLLOWING.delete(node.id);
    }
  }
  // Whose the record says it is (Graview HQ feature:f-conversations-in-the-graph): the seat's own account, or the person it is bound to.
  if (sight.mine !== undefined) {
    const named = namedBy(node, sight.mine, graph);
    // A relation to the seat's own record left out where the host served this seat (`ownLinksJudgedThere`): the host read it, as it reads `own` and `via`. Any relation, since such a store holds no record of the seat's to read one to. A field that names the seat is still read here.
    if (!(linksJudged && named.relation) && !named.ids.some((id) => mineBy(principal, id))) return false;
  }
  return true;
}

/**
 * WHETHER A SEAT'S SIGHT KEEPS A FIELD OF A KIND ON EVERY RECORD: no sight
 * that may show it a record of the kind shows the field. A condition on such
 * a field is a condition on a field the kind does not have, for that seat.
 */
export function keptOnEveryRecord(policy: Policy | undefined, principal: Principal, kind: string, field: string): boolean {
  const sees = policy?.sees ?? [];
  if (sees.length === 0) return false;
  // Bounded by another seat's sight: kept where either seat has it kept (Graview HQ feature:f-seat-bounded-by-another-seat).
  if (isBounded(principal)) return seatsOf(principal).some((seat) => keptOnEveryRecord(policy, seat, kind, field));
  if (isSystem(principal)) return false;
  const acting = actingAs(principal);
  const showing = sees.filter((sight) => sight.kinds.includes(kind) && sightReaches(policy, sight, acting, kind));
  if (showing.length === 0) return false;
  return !showing.some((sight) => (sight.fields === undefined || sight.fields.includes(field)) && !(sight.hide ?? []).includes(field));
}
