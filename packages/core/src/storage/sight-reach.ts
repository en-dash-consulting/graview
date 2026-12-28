import { credentialIdOf } from "../permissions/conditions/credential.js";
import { followsOf } from "../permissions/conditions/follows.js";
import { actingAs, boundPersonOf, grantsTo, isSystem, ownAccountOf, visitorAskerOf } from "../permissions/policy.js";
import { admitsSeat, heldAsOwner } from "../permissions/sight.js";
import type { Policy, Principal, Sight } from "../permissions/types.js";
import { leadingTest } from "./field-index.js";
import { decodeKey, type Bytes, type Key, type KeyRange } from "./key.js";
import type { Pending } from "./kept.js";
import { layout } from "./layouts.js";

/*
 * WHERE A SEAT'S SIGHT OF A KIND CAN REACH, read from the parts of each
 * sight that shows it the kind. A sight shows a record only when it meets
 * every condition the sight carries, so any one of them that an index
 * answers holds every record the sight shows: a `where`'s leading values
 * (F), what the seat made and what its own record links to (`own`, C and
 * E), what one relation joins to its own record (`via`, `mine`), the one
 * record it came in on (`credential`), and the records a record it may
 * see names or is named by (`follows`, `reachedFrom`), read from that
 * kind's own reach in turn, as the seat acts. The seat sees a record only where some sight
 * shows it, so the reaches of every sight together hold all it sees.
 *
 * A reach is a superset, never the answer: every record read from it is
 * judged by the seat's whole sight after. Where some sight that shows the
 * kind has no part an index answers (a sight with no condition, a time
 * test alone, a membership, a field that names the seat), there is no
 * reach, and the kind is read whole. A kind that `follows` one whose
 * reach is read from F or C reads beside each the records set aside its
 * entries cover, which those index keep apart (`F.aside`, `C.aside`), since
 * a record set aside may still be followed; where the port keeps none
 * apart (written by an earlier version), it is read whole.
 */

/** Entries in rank order, each key ending in a record's rank and id: F of a `where`'s leading value, C of what the seat made. */
export interface RankedReach {
  readonly range: KeyRange;
  /** The key at a rank and id, to read on from there. */
  readonly at: (rank: string, id: string) => Key;
  /** The records set aside the same entries would hold, were they live: what a sight that follows them reads beside them. */
  readonly aside: KeyRange;
}

export interface Reach {
  readonly ranked: readonly RankedReach[];
  /** The rest, an id at a time, read as asked: the seat's own records, its credential, the far ends of its links. Some may be of other kinds, or none. */
  readonly ids: () => Iterable<string>;
}

export interface ReachContext {
  readonly pending: Pending;
  readonly policy: Policy | undefined;
  readonly schema: { tryDefinition(kind: string): { readonly edges?: Readonly<Record<string, { readonly to: readonly string[] | "*" }>> } | undefined };
  readonly turnedOff: ReadonlySet<string>;
  /** Whether the port keeps the records set aside apart (`PortStore.keepsAside`). */
  readonly keepsAside: boolean;
  /** A range's entries in key order, a page at a time as they are asked for. */
  readonly paged: (range: KeyRange) => Iterable<[Key, Bytes]>;
}

/** How many kinds a reach may read through (`follows`, `reachedFrom`), the kind asked of among them, before it reads the kind whole. */
const MOST_STEPS = 3;

const lastOf = (key: Key): string => decodeKey(key).at(-1) as string;

/** The ids at the far end of a range of E, in key order. */
function* farEnds(context: ReachContext, ranges: Iterable<KeyRange>): Generator<string> {
  for (const range of ranges) for (const [key] of context.paged(range)) yield lastOf(key);
}

/** Every record a reach holds, of whatever kind, each as read: its ranked entries whole, then its ids; with `aside`, the records set aside its ranked entries cover too. */
export function* everyIn(context: ReachContext, reach: Reach, aside = false): Generator<string> {
  for (const one of reach.ranked) {
    for (const [key] of context.paged(one.range)) yield lastOf(key);
    if (aside) for (const [key] of context.paged(one.aside)) yield lastOf(key);
  }
  yield* reach.ids();
}

/**
 * THE REACH OF ONE SEAT (never a bounded one: each seat it is bounded by
 * has its own, and any of them holds what both see) ON ONE KIND, or
 * undefined where the kind must be read whole.
 */
export function reachOf(context: ReachContext, seat: Principal, kind: string, through: readonly string[] = []): Reach | undefined {
  if (isSystem(seat) || through.includes(kind) || through.length >= MOST_STEPS) return undefined;
  const sights = (context.policy?.sees ?? []) as readonly Sight[];
  if (sights.length === 0) return undefined;
  // A kind turned off here is read whole, as the judgment of it decides.
  if (context.turnedOff.has(kind)) return undefined;
  const acting = actingAs(seat);
  // As `sees` filters them: the sights of the kind that grant to the seat as it acts, admit it as asked, and bind it where the owner is held.
  const bound = heldAsOwner(context.policy, seat, kind);
  const granting = sights.filter((sight) => sight.kinds.includes(kind) && grantsTo(sight, acting) && admitsSeat(sight, seat) && !(bound && sight.owner !== "bound"));
  const reaches: Reach[] = [];
  for (const sight of granting) {
    const reach = sightReach(context, seat, acting, sight, kind, [...through, kind]);
    if (reach === undefined) return undefined;
    reaches.push(reach);
  }
  return { ranked: reaches.flatMap((one) => one.ranked), ids: function* () { for (const one of reaches) yield* one.ids(); } };
}

/** The relation of that name a kind declares, and the kinds it reaches; undefined where it declares none (a field names the record) or reaches any kind. */
function relationOf(context: ReachContext, kind: string, name: string): readonly string[] | undefined {
  const edges = context.schema.tryDefinition(kind)?.edges;
  if (!edges || !Object.hasOwn(edges, name)) return undefined;
  const to = edges[name]!.to;
  return to === "*" ? undefined : to;
}

/** The ids a seat is its own by: its account and the person it is bound to, as `own` and `via` read them. */
const ownIds = (acting: Principal): readonly string[] => {
  const account = ownAccountOf(acting);
  return account === undefined ? [] : [...new Set([account, boundPersonOf(acting)].filter((id): id is string => id !== undefined))];
};

/** One sight's reach: the part of it an index answers best, or undefined where none does. */
function sightReach(context: ReachContext, seat: Principal, acting: Principal, sight: Sight, kind: string, through: readonly string[]): Reach | undefined {
  // The one record the seat came in on.
  if (sight.credential === true) {
    const ids = [...new Set([credentialIdOf(seat), credentialIdOf(acting)].filter((id): id is string => id !== undefined))];
    return { ranked: [], ids: () => ids };
  }
  // The records that hold one of a `where`'s leading values.
  const test = leadingTest(sight);
  if (test) return { ranked: test.values.map((value) => ({ range: layout.F.ofValue(kind, test.field, value), at: (rank: string, id: string) => layout.F.entry(kind, test.field, value, rank, id), aside: layout.F.asideOfValue(kind, test.field, value) })), ids: () => [] };
  // The seat's own records, what it made, and what its own records link to; by one relation where the sight names it (read as `via` alone, as via-own.ts reads it).
  if (sight.own === true || sight.via !== undefined) {
    const me = ownIds(acting);
    const account = ownAccountOf(acting);
    const via = sight.via;
    return {
      ranked: via === undefined && account !== undefined ? [{ range: layout.C.of(account, kind), at: (rank: string, id: string) => layout.C.entry(account, kind, rank, id), aside: layout.C.asideOf(account, kind) }] : [],
      ids: function* () {
        yield* me;
        yield* farEnds(context, me.flatMap((id) => (via === undefined ? [layout.E.ofRecord(id)] : [layout.E.of(id, via, "in"), layout.E.of(id, via, "out")])));
      },
    };
  }
  // The records whose relation of that name joins them to the seat.
  if (typeof sight.mine === "string" && relationOf(context, kind, sight.mine) !== undefined) {
    const mine = [...new Set([...ownIds(acting), visitorAskerOf(acting)].filter((id): id is string => id !== undefined))];
    const relation = sight.mine;
    return { ranked: [], ids: () => farEnds(context, mine.map((id) => layout.E.of(id, relation, "in"))) };
  }
  // Some record of a kind the seat may see names it: the records those name, from that kind's own reach.
  if (sight.reachedFrom !== undefined) {
    const { kind: from, relation, credential } = sight.reachedFrom as { readonly kind?: unknown; readonly relation?: unknown; readonly credential?: unknown };
    if (typeof from !== "string" || typeof relation !== "string" || from === kind) return undefined;
    if (credential === true) {
      const ids = [...new Set([credentialIdOf(seat), credentialIdOf(acting)].filter((id): id is string => id !== undefined))];
      return { ranked: [], ids: () => farEnds(context, ids.map((id) => layout.E.of(id, relation, "out"))) };
    }
    // The record that names it is judged as the seat acts, as `sees` asks of another record.
    const named = reachOf(context, acting, from, through);
    // A record set aside names nothing here, so the live records F and C list are every one that may.
    if (named === undefined) return undefined;
    return { ranked: [], ids: () => farEnds(context, lazily(everyIn(context, named), (id) => layout.E.of(id, relation, "out"))) };
  }
  // It names records the seat may see by a relation, and only those: what links to the records of each kind it reaches, from that kind's own reach. A field that names none is shown, and no index holds those.
  const followed = followsOf(sight);
  if (followed !== undefined && typeof followed.relation === "string") {
    const kinds = relationOf(context, kind, followed.relation);
    if (kinds === undefined) return undefined;
    const named: Reach[] = [];
    for (const other of kinds) {
      // A record that names one of its own kind is shown by nothing here.
      if (other === kind) continue;
      const reach = reachOf(context, acting, other, through);
      // F and C list live records alone, and a record set aside is still the one it names, and may be seen: read beside them where the port keeps those apart, or else the kind whole.
      if (reach === undefined || (reach.ranked.length > 0 && !context.keepsAside)) return undefined;
      named.push(reach);
    }
    const relation = followed.relation;
    return { ranked: [], ids: () => farEnds(context, lazily(chained(named.map((one) => everyIn(context, one, true))), (id) => layout.E.of(id, relation, "in"))) };
  }
  return undefined;
}

/** Each id as a range, as the ids are read. */
function lazily(ids: Iterable<string>, rangeOf: (id: string) => KeyRange): Iterable<KeyRange> {
  return {
    *[Symbol.iterator]() {
      for (const id of ids) yield rangeOf(id);
    },
  };
}

function* chained<T>(all: readonly Iterable<T>[]): Generator<T> {
  for (const one of all) yield* one;
}
