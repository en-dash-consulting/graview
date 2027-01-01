import { heldBehindOf } from "../ops/held-behind.js";
import type { GraphEdge } from "../graph/types.js";
import type { Epoch, LogReading } from "../ops/log.js";
import type { Operation } from "../ops/types.js";
import { actingAs, anyInChain, boundPersonOf, rolesListed, grantsTo, isBounded, isLinkVisitor, isSystem, isVisitorSeat, makerIdOf, seatsOf } from "./policy.js";
import type { SeatLens } from "../ops/withheld.js";
import type { Policy, Principal, Sight } from "./types.js";
import type { AnySchema } from "../schema/schema.js";
import { credentialIdOf } from "./conditions/credential.js";
import { askedWithin } from "./conditions/named.js";
import { SIGHT_CONDITIONS, SIGHT_CONDITIONS_SAID, type Joined, type SeesOptions } from "./conditions/index.js";

export { mineBy } from "./conditions/mine.js";
export type { SeesOptions } from "./conditions/index.js";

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
  /**
   * THE SIGHT CLOCK (Graview HQ feature:f-sights-say-a-control-plane): the
   * instant a time test is judged at, and the count of times it has moved
   * an answer. Asking it is where a store past its next flip moves first,
   * so a reading never judges on a clock it has passed (`Store.sightClock`).
   * A reader without one judges no time test as met.
   */
  sightClock?(): SightClock;
}

/** The sight clock as a judgment reads it. */
export interface SightClock {
  /** The instant time tests are judged at, in milliseconds since the epoch. */
  readonly now: number;
  /** How many times the clock has moved past an instant some answer flipped at: what a kept reading is keyed by. */
  readonly epoch: number;
  /** The zone a day is read in: the app's. */
  readonly timeZone?: string | undefined;
}

/** What a judgment over a store reads of its sight clock: the instant and the zone, or nothing where the store keeps none. */
export function clockOptions(store: Pick<Judged, "sightClock">): Pick<SeesOptions, "now" | "timeZone"> {
  const clock = store.sightClock?.();
  return clock ? { now: clock.now, ...(clock.timeZone !== undefined ? { timeZone: clock.timeZone } : {}) } : {};
}

/**
 * WHAT A JUDGMENT OVER A STORE READS OF THE STORE BESIDE ITS RECORDS: its
 * sight clock (`clockOptions`), and the kinds its modules have off, which
 * lend no sight to a record that reads one of theirs.
 */
export function sightOptions(store: Pick<Judged, "sightClock" | "modules">): Pick<SeesOptions, "now" | "timeZone" | "turnedOff"> {
  const off = store.modules?.disabledKinds;
  return { ...clockOptions(store), ...(off !== undefined && off.size > 0 ? { turnedOff: off } : {}) };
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
  /** A seat's lens made to keep the fields `kept` says, record by record, where no store in memory judges them: an app served through its port (`PortStore.historyPage`). */
  keeping?: (lens: SeatLens, kept: FieldsKept, getNode: (id: string) => { readonly id: string; readonly kind: string } | undefined) => SeatLens;
  /** A policy whose sights name a place field, widened to name its point with it (`place-points.ts`). */
  points?: <P extends Policy>(policy: P | undefined, schema: AnySchema) => P | undefined;
  /** A seat's view of a store as that seat is served it, however the view was reached: the store's `seenBy`, a view's own, or the store a view is judged on. */
  held?: (store: object, view: object, principal: Principal) => object;
  /** What an act's answer says (a preview, a batch's, an apply's), as one seat may be told it: nothing of a field its sight keeps. `act` names the act, for a sentence said again by its title. */
  answer?: <A>(store: object, principal: Principal, answer: A, act?: string) => A;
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

/** The sights only somebody who joined the app is shown by: never a visitor nor a person on a link who is not a member, whatever roles it holds (the app's owners' sight of a room to them). */
const MEMBERS_ONLY = new WeakSet<object>();

/** Mark a sight as one only somebody who joined the app is shown by. */
export function membersOnly<T extends object>(sight: T): T {
  MEMBERS_ONLY.add(sight);
  return sight;
}

/** Whether a sight shows this principal anything for its seat alone: a members-only sight shows a visitor, or a person on a link who is not a member (`Principal.linkVisitor`), nothing. */
export const admitsSeat = (sight: object, principal: Principal): boolean => !MEMBERS_ONLY.has(sight) || (!isVisitorSeat(principal) && !isLinkVisitor(principal));

/**
 * WHETHER A SIGHT SHOWS ONLY SOME OF A KIND'S RECORDS, by any condition it
 * carries (`SIGHT_CONDITIONS_SAID`): what a record holds, the clock, what it
 * names, whose it is, or whose own it is. A sight that does never makes a
 * kind whole for a seat (`seesEveryRecord`). Read from the registry, so a
 * condition added there is scoped here without a second word.
 */
export const scopedSight = (sight: Sight): boolean => SIGHT_CONDITIONS_SAID.some((condition) => condition.scoped && condition.carried(sight));

/**
 * WHETHER A POLICY HOLDS A SIGHT THAT READS THE CLOCK (`after`, `before`): a
 * store that holds one keeps a sight clock, and moves every reading when
 * the clock passes the next instant an answer flips.
 */
export const readsSightClock = (policy: Pick<Policy, "sees"> | undefined): boolean =>
  (policy?.sees ?? []).some((sight) => SIGHT_CONDITIONS_SAID.some((condition) => condition.readsClock && condition.carried(sight)));

/**
 * THE KINDS WHOSE RECORDS' SIGHT AN OP CAN MOVE WITHOUT TOUCHING THEM, and
 * by an op on what (`SightCondition.moves`): for each sight that carries
 * such a condition, its kinds, and the kinds whose records move it
 * (`"any"` for any). The served log re-judges what it served of these
 * kinds whenever an op touches one of those (`logSeenBy`).
 */
export function movedElsewhere(policy: Pick<Policy, "sees" | "memberships"> | undefined): readonly { readonly kinds: readonly string[]; readonly by: readonly string[] | "any" }[] {
  const sees = policy?.sees ?? [];
  const kept = MOVED.get(sees);
  if (kept && kept.memberships === policy?.memberships) return kept.out;
  const out: { kinds: readonly string[]; by: string[] | "any" }[] = [];
  for (const sight of sees) {
    let by: string[] | "any" = [];
    for (const condition of SIGHT_CONDITIONS_SAID) {
      if (!condition.carried(sight)) continue;
      const moves = condition.moves(sight, policy);
      if (moves === "any") by = "any";
      else if (by !== "any") by.push(...moves);
    }
    if (by === "any" || by.length > 0) out.push({ kinds: sight.kinds, by });
  }
  /*
   * AND WHAT MOVES WHAT MOVES THEM (Graview HQ
   * feature:f-sights-say-a-control-plane): a record shown because another
   * is seen (`reachedFrom`) moves whenever that other's sight does, so an
   * op that moves the other's without touching it moves this one's too.
   * Closed over until nothing more is added.
   */
  for (let grew = true; grew; ) {
    grew = false;
    for (const entry of out) {
      if (entry.by === "any") continue;
      const by = entry.by;
      for (const other of out) {
        if (other === entry || !other.kinds.some((kind) => by.includes(kind))) continue;
        if (other.by === "any") {
          entry.by = "any";
          grew = true;
          break;
        }
        for (const kind of other.by)
          if (!by.includes(kind)) {
            by.push(kind);
            grew = true;
          }
      }
    }
  }
  MOVED.set(sees, { memberships: policy?.memberships, out });
  return out;
}

/** Kept by the sights' array, and read again only for the memberships it was worked out with (`held-in` moves by them). */
const MOVED = new WeakMap<readonly Sight[], { readonly memberships: Policy["memberships"]; readonly out: readonly { readonly kinds: readonly string[]; readonly by: readonly string[] | "any" }[] }>();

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
  return anyInChain(principal, (seat) => rolesListed(seat.roles).includes(OWNER_ROLE));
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
  /** A record the log removed and has not put back, as its last removal took it: every field it held. Undefined for one removed behind the horizon. */
  lastOf(id: string): ({ readonly id: string; readonly kind: string } & Record<string, unknown>) | undefined;
  /** Whether the log holds the removal of any record it has not put back. */
  removedAny(): boolean;
  /** Every record the log ever held, by id, in the order it first read each. */
  ids(): readonly string[];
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
  /** For a removal or a putting back: what the index held of the record removed before it, to put back where the log is cut. */
  readonly removed?: { readonly was: RemovedNode | undefined };
}

/** A record as the removal that took it carried it. */
type RemovedNode = { readonly id: string; readonly kind: string } & Record<string, unknown>;

/** The index one log keeps: the ops it read from seq `base` up to `end`, and what each wrote. */
interface Index {
  base: number;
  end: number;
  read: Operation[];
  readonly kinds: Map<string, string>;
  /** How many of the records it read are of each kind. */
  readonly counts: Map<string, number>;
  readonly creators: Map<string, string>;
  /** Each record removed and not put back, as its removal took it. */
  readonly removed: Map<string, RemovedNode>;
  readonly entries: Entry[];
  readonly records: Records;
  /** Each id as `kinds` first took it: kept through a cut, so a reader of it reads only what is new. */
  readonly order: string[];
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
  const removed = new Map<string, RemovedNode>();
  const order = [...kinds.keys()];
  return { base, end: base, read: [], kinds, counts, creators, removed, entries: [], order, records: { kindOf: (id) => kinds.get(id), creatorOf: (id) => creators.get(id), knowsAll, held: (kind) => (counts.get(kind) ?? 0) > 0, lastOf: (id) => removed.get(id), removedAny: () => removed.size > 0, ids: () => order } };
}

/** Reads one op into the index: the kind of each record it first adds or removes, and who first made one. */
function readInto(index: Index, op: Operation): void {
  const seq = index.end;
  for (const primitive of op.primitives) {
    if (primitive.op !== "add-node" && primitive.op !== "remove-node") continue;
    const { id, kind } = primitive.node;
    // What it was as it was removed, or that it is back.
    if (primitive.op === "remove-node" || index.removed.has(id)) {
      index.entries.push({ seq, id, creator: false, removed: { was: index.removed.get(id) } });
      if (primitive.op === "remove-node") index.removed.set(id, primitive.node as RemovedNode);
      else index.removed.delete(id);
    }
    if (!index.kinds.has(id)) {
      index.kinds.set(id, kind);
      index.order.push(id);
      index.counts.set(kind, (index.counts.get(kind) ?? 0) + 1);
      index.entries.push({ seq, id, creator: false });
    }
    if (primitive.op !== "add-node" || index.creators.has(id) || op.undoes !== undefined) continue;
    const by = makerIdOf(op.author);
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
    if (entry.removed) {
      if (entry.removed.was === undefined) index.removed.delete(entry.id);
      else index.removed.set(entry.id, entry.removed.was);
      continue;
    }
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
  // The log's own ops, from its horizon: none it holds behind it (`heldBehindOf`).
  const held = heldBehindOf(log);
  const every = log.all();
  const ops = held > 0 ? every.slice(held) : every;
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
  for (let at = index.entries.length - 1; at >= 0 && index.entries[at]!.seq >= seq; at--) if (!index.entries[at]!.removed) after[+index.entries[at]!.creator]!.add(index.entries[at]!.id);
  const creators: Record<string, string> = {};
  const removed: Record<string, string> = {};
  for (const [id, by] of index.creators) if (!after[1]!.has(id)) creators[id] = by;
  for (const [id, kind] of index.kinds) if (!after[0]!.has(id) && !held(id)) removed[id] = kind;
  return index.records.knowsAll ? { creators, removed } : { creators };
}

export { MOST_SIGHT_ASKS } from "./conditions/named.js";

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
export function sees(policy: Policy | undefined, principal: Principal, node: { readonly id: string; readonly kind: string }, graph: Joined, options: SeesOptions = {}): boolean {
  return seesBy(policy, principal, node, graph, options, undefined);
}

/**
 * `sees`, by the sights `by` names alone (`Sight.name`), or by any sight
 * when it names none: what a sight that `follows` or is `reachedFrom`
 * another record by `seenBy` asks of that record (Graview HQ
 * feature:f-sights-say-a-control-plane). A named sight is judged in full —
 * its roles, the owner's binding, every condition it carries — and a name
 * no sight has shows nothing.
 */
function seesBy(policy: Policy | undefined, principal: Principal, node: { readonly id: string; readonly kind: string }, graph: Joined, options: SeesOptions, by: readonly string[] | undefined): boolean {
  if (!policy?.sees?.length) return true;
  const linksJudgedAsked = options.linksJudged ?? false;
  // A seat bounded by another's sight sees what both see (Graview HQ feature:f-seat-bounded-by-another-seat).
  if (isBounded(principal)) return seatsOf(principal).every((seat, at) => seesBy(policy, seat, node, graph, { ...options, linksJudged: typeof linksJudgedAsked === "boolean" ? linksJudgedAsked : (linksJudgedAsked[at] ?? false) }, by));
  const linksJudged = typeof linksJudgedAsked === "boolean" ? linksJudgedAsked : (linksJudgedAsked[0] ?? false);
  // The system sees what it keeps; an agent sees what it AND its person may (FR-06, FR-17).
  if (isSystem(principal)) return true;
  // A kind turned off is seen by nobody else, here or read through from another record (FR-12).
  if (options.turnedOff?.has(node.kind)) return false;
  const judged = options.judged ?? FIELD_SIGHT.on === true;
  // A sight that shows only some fields shows nothing until they can be judged: it fails closed (Roadmap f-field-sight).
  const sights = policy.sees.filter((sight) => sight.kinds.includes(node.kind) && (judged || !partialSight(sight)) && (by === undefined || (sight.name !== undefined && by.includes(sight.name))));
  if (sights.length === 0) return false;
  const asked = principal;
  principal = actingAs(principal);
  // The owner held on this kind is shown it only by a sight that binds them, and never for having made it (Graview HQ feature:f-sight-binds-the-owner).
  const bound = heldAsOwner(policy, asked, node.kind);
  const settled: SeesOptions = { ...options, judged, linksJudged };
  return sights.some((sight) => grantsTo(sight, principal) && admitsSeat(sight, asked) && !(bound && sight.owner !== "bound") && meets(policy, principal, sight, node, graph, settled, linksJudged, bound));
}

/** Whether a record meets every condition a sight carries (`SIGHT_CONDITIONS`): a sight that carries none shows every record of its kinds. */
function meets(policy: Policy, principal: Principal, sight: Sight, node: { readonly id: string; readonly kind: string }, graph: Joined, options: SeesOptions, linksJudged: boolean, bound: boolean): boolean {
  const again = (other: { readonly id: string; readonly kind: string }, by?: readonly string[]) => askedWithin(() => seesBy(policy, principal, other, graph, options, by));
  for (const condition of SIGHT_CONDITIONS) {
    if (condition.carried(sight) && !condition.judge({ policy, principal, sight, node, graph, options, linksJudged, bound, again })) return false;
  }
  return true;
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

/**
 * WHETHER A STORE HOLDS WHAT ITS HOST SERVED THIS SEAT (`FIELD_SIGHT.served`):
 * the seat it was opened for, with the roles it was served as. What its
 * host said of that seat is read for it alone — never for another seat
 * judged on the same store, or the same one with other roles.
 */
export function servedToSeat(store: object, principal: Principal, seat: Principal | undefined = (store as { readonly by?: Principal }).by): boolean {
  if (!FIELD_SIGHT.served.has(store) || isSystem(principal)) return false;
  const me = actingAs(principal).id;
  // The seat the store was opened for (`Store`'s own, as `offersTouches` reads it).
  // The same credential too (`Principal.credential`): a store served to one chat is never another's.
  return me !== undefined && seat !== undefined && !isSystem(seat) && actingAs(seat).id === me && sameRoles(actingAs(seat).roles, actingAs(principal).roles) && credentialIdOf(seat) === credentialIdOf(principal);
}

/** `ownLinksJudgedThere` for one seat, against the seat the store was opened for. */
function linksJudgedFor(store: Pick<Judged, "graph" | "log">, principal: Principal, seat: Principal | undefined): boolean {
  if (!servedToSeat(store, principal, seat)) return false;
  const bound = boundPersonOf(principal);
  // A person a rehearsal made itself (a profile's, made first as `apply` would) is none the host served: it has no link the host read.
  const made = (store as { readonly rehearsing?: boolean }).rehearsing === true ? madeInRehearsal(store.log.all()) : undefined;
  const held = (id: string) => store.graph.getNode(id) !== undefined && made?.has(id) !== true;
  return !held(actingAs(principal).id!) && (bound === undefined || !held(bound));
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
 * WHETHER A RECORD MEETS WHAT A SIGHT ASKS OF WHAT IT HOLDS (Graview HQ
 * feature:f-chat-rooms, f-sight-follows-record-state,
 * f-sights-say-a-control-plane): its fields' values and the clock
 * (`where`, `unless`), a record it names that the seat sees (`follows`),
 * and the seat itself named (`mine`) — every condition but whose own the
 * record is (`own`, `via`), which a field sight reads apart. A record
 * gone, or one read without its fields, is not shown by it.
 */
export function meetsHeld(policy: Policy, principal: Principal, sight: Sight, node: { readonly id: string; readonly kind: string }, graph: Joined, options: SeesOptions = {}): boolean {
  const linksJudged = typeof options.linksJudged === "boolean" ? options.linksJudged : false;
  const settled: SeesOptions = { ...options, judged: options.judged ?? FIELD_SIGHT.on === true, linksJudged };
  const again = (other: { readonly id: string; readonly kind: string }, by?: readonly string[]) => askedWithin(() => seesBy(policy, principal, other, graph, settled, by));
  for (const condition of SIGHT_CONDITIONS) {
    if (condition.name === "via-own" || !condition.carried(sight)) continue;
    if (!condition.judge({ policy, principal, sight, node, graph, options: settled, linksJudged, bound: false, again })) return false;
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
