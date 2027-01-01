import { isArchived } from "../graph/archived.js";
import { fieldsKept } from "../field-sight.js";
import { actingAs, boundPersonOf, isBounded, isSystem, seatedIn, seatsOf } from "../permissions/policy.js";
import { sees, type SeesOptions } from "../permissions/sight.js";
import type { Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { relationWithin, uniqueKeyOf, type UniqueAsk } from "../unique.js";
import { scopedField } from "./field-index.js";
import { compareKeys, decodeKey, encodeKey, prefixRange, type Key, type KeyPart } from "./key.js";
import { makerKey, text, type Pending } from "./kept.js";
import { layout } from "./layouts.js";
import { heldBeyond, holderEntries, holderRange, holdsAsked, paged, past, type PortStore, type UniqueWithinPart } from "./port-store.js";
import { reachOf, type RankedReach, type ReachContext } from "./sight-reach.js";

/*
 * A VALUE HELD UNIQUE WITHIN A SEAT'S SIGHT OR WITHIN A RELATION, JUDGED
 * THROUGH THE PORT, AS A PART A HOST LOADS APART (Graview HQ
 * feature:f-port-store-serving-under-half): `uniqueWithin`, from
 * `@graview/core/storage/unique-within`, handed to `openPortStore` in
 * `parts`. A store opened without it refuses every act whose change a
 * `unique: { within: "sight" }` or `unique: { within: <relation> }` field
 * judges (`PortPartNotLoaded`): it never lets one through unjudged. What the
 * port keeps of such a field (F, by scope) is written on every write
 * whether the part is loaded or not; only the judging is apart.
 */

/**
 * WHETHER A RECORD PAST AN ACT'S WORKING SET HOLDS A VALUE HELD WITHIN
 * THE WRITER'S SIGHT (`unique: { within: "sight" }`): a record of the
 * kind holding it that the writer sees, with the field in sight, judged
 * as the seat's list judges a record (`seesRecord`, `served`) on the port
 * as the group has written it so far. The holders are read a page at a
 * time beside where the seat's reads start (`leadFor`): beside the values
 * its `where` sight shows, or what it made, a step from each to the next
 * entry both hold, so the records off its reads are passed in ranges.
 * A seat whose sights no one index leads (several roles, a condition, a
 * sight that follows another record or shows its credential) is read
 * from the parts of each sight an index answers (`reachOf`), beside the
 * holders whole, a step of each in turn. The first holder it sees
 * answers.
 */
function heldInSight<S extends AnySchema>(store: PortStore<S>, pending: Pending, ask: UniqueAsk, held: ReadonlySet<string>, author: Principal): boolean {
  const graph = store.judgingOver(pending);
  const seated = seatedIn(graph as never, author);
  if (!(store.policy?.sees?.length ?? 0) || isSystem(seated)) return heldBeyond(pending, ask, held);
  const maker = {
    creatorOf: (id: string): string | undefined => {
      const value = pending.get(makerKey(id));
      return value === undefined ? undefined : text(value);
    },
  };
  const options: SeesOptions = { records: maker, judged: true, linksJudged: false, ...store.clockOptions() };
  const seats = isBounded(seated) ? seatsOf(seated) : [seated];
  const counts = (id: string): boolean => {
    if (id === ask.id || held.has(id)) return false;
    const node = pending.record(id)?.node;
    if (!node || isArchived(node) || node.kind !== ask.kind || uniqueKeyOf((node as Record<string, unknown>)[ask.field], ask.asWritten) !== ask.key) return false;
    if (!sees(store.policy, seated, node, graph as never, options)) return false;
    return !seats.some((one) => fieldsKept(store.policy, one, node, graph as never, maker, false, false, options)?.(ask.field) === true);
  };
  const lead = store.leadFor(author, ask.kind);
  if (lead.by === "nothing") return false;
  // Each record judged once, however many of the reads below reach it.
  const answers = new Map<string, boolean>();
  const judged = (id: string): boolean => {
    let answer = answers.get(id);
    if (answer === undefined) answers.set(id, (answer = counts(id)));
    return answer;
  };
  const holders = function* (): Generator<boolean> {
    for (const [key] of holderEntries(pending, ask)) yield judged(decodeKey(key).at(-1) as string);
  };
  if (lead.by === "K") {
    for (const found of holders()) if (found) return true;
    return false;
  }
  if (lead.by === "K, judged") {
    // The parts of each sight an index answers, together: every record the seat may see is among them (`sight-reach.ts`). Bounded by another seat's sight, it sees only what each sees, so the first seat with a reach answers.
    const context: ReachContext = { pending, policy: store.policy, schema: store.options.app.schema as never, turnedOff: store.turnedOff(), keepsAside: store.keepsAside(), paged: (range) => paged(pending, range) };
    const reach = seats.map((one) => reachOf(context, one, ask.kind)).find((one) => one !== undefined);
    if (reach === undefined) {
      for (const found of holders()) if (found) return true;
      return false;
    }
    // What the seat may reach, and the holders whole beside it once that has read more than a head start: whichever ends first has judged every record that could count, so the reads are the lesser of the two's, and a little more.
    const whole = holders();
    const narrow: Iterator<boolean>[] = [
      stepsAlong(pending, ask, reach.ranked, judged),
      (function* () {
        for (const id of reach.ids()) yield judged(id);
      })(),
    ];
    let reachReads = 0;
    let wholeReads = 0;
    for (;;) {
      const from = pending.read;
      if (reachReads > wholeReads + REACH_HEAD_START) {
        const step = whole.next();
        wholeReads += pending.read - from;
        if (step.done) return false;
        if (step.value) return true;
        continue;
      }
      const one = narrow[0]!.next();
      reachReads += pending.read - from + 1;
      if (one.done) narrow.shift();
      else if (one.value) return true;
      if (narrow.length === 0) return false;
    }
  }
  // Where the seat's reads start, each in rank order: the values its `where` sights show, or what it made.
  const kind = ask.kind;
  const seen: readonly Ranked[] =
    lead.by === "F"
      ? lead.field.map(({ field, value }) => ({ range: layout.F.ofValue(kind, field, value), at: (rank: string, id: string) => layout.F.entry(kind, field, value, rank, id) }))
      : lead.maker !== undefined
        ? [{ range: layout.C.of(lead.maker, kind), at: (rank: string, id: string) => layout.C.entry(lead.maker!, kind, rank, id) }]
        : [];
  if (lead.by === "C and E") {
    // The seat's own records, and what its links reach: each end judged, a page of links at a time.
    // Who the seat is as the group has bound it so far, beside who it was when its lead was read.
    const acting = actingAs(seated);
    const mine = [...new Set([...lead.me, ...[acting.id, boundPersonOf(acting)].filter((id): id is string => id !== undefined)])];
    for (const me of mine) if (judged(me)) return true;
    for (const me of mine) {
      const ranges = lead.own ? [layout.E.ofRecord(me)] : lead.vias.flatMap((relation) => [layout.E.of(me, relation, "in"), layout.E.of(me, relation, "out")]);
      for (const range of ranges) for (const [key] of paged(pending, range)) if (judged(decodeKey(key).at(-1) as string)) return true;
    }
  }
  for (const found of stepsAlong(pending, ask, seen, judged)) if (found) return true;
  return false;
}

/**
 * THE HOLDERS OF A VALUE AMONG ENTRIES IN RANK ORDER (`seen`: F of a
 * `where`'s values, C of what a seat made), a step at a time: from each
 * holder, to the first entry at or past it any of `seen` holds, and on to
 * the next holder at or past that, so the records off the reads are passed
 * in ranges. Each step yields whether the holder it met counts, or false
 * where it only moved on.
 */
function* stepsAlong(pending: Pending, ask: UniqueAsk, seen: readonly Ranked[], counts: (id: string) => boolean): Generator<boolean> {
  if (seen.length === 0) return;
  const tail = (key: Key): [string, string] => {
    const tuple = decodeKey(key);
    return [tuple.at(-2) as string, tuple.at(-1) as string];
  };
  const order = (a: readonly [string, string], b: readonly [string, string]): number => compareKeys(encodeKey([...a]), encodeKey([...b]));
  // Each way the value is written (a text folds several alike), its entries in rank order.
  const range = holderRange(ask);
  for (let variant = pending.scanSome(range, 1)[0]; variant !== undefined; ) {
    const prefix = decodeKey(variant[0]).slice(0, -2) as KeyPart[];
    const written = prefixRange(prefix);
    let from = written.from;
    for (;;) {
      const holder = pending.scanSome({ from, to: written.to }, 1)[0];
      if (!holder) break;
      const at = tail(holder[0]);
      // The first entry at or past it the seat's reads hold.
      let next: [string, string] | undefined;
      for (const one of seen) {
        const entry = pending.scanSome({ from: one.at(at[0], at[1]), to: one.range.to }, 1)[0];
        if (!entry) continue;
        const there = tail(entry[0]);
        if (!next || order(there, next) < 0) next = there;
      }
      if (!next) break;
      if (order(next, at) === 0) {
        yield counts(at[1]);
        from = past(holder[0]);
      } else {
        yield false;
        from = encodeKey([...prefix, next[0], next[1]]);
      }
    }
    variant = pending.scanSome({ from: written.to, to: range.to }, 1)[0];
  }
}

/**
 * WHETHER A RECORD PAST AN ACT'S WORKING SET, IN ONE OF THE ASKED SCOPES,
 * HOLDS A VALUE HELD WITHIN A RELATION (`unique: { within: "team" }`): one
 * linked to a record the asker links to through it, or, where the asker
 * links to none, one that links to none either. F keeps the field once
 * more by scope (`scopedField`), so each scope is one read of its holders
 * of the value, a page at a time, however many other scopes hold it. The
 * first holder in scope found answers. The asker's own links are the
 * working set's, as the act leaves them (`UniqueAsk.scopes`).
 */
function heldInScope(pending: Pending, ask: UniqueAsk, held: ReadonlySet<string>): boolean {
  const name = scopedField(ask.field, relationWithin(ask.within)!);
  for (const scope of ask.scopes!.length === 0 ? [null] : ask.scopes!)
    for (const [key] of paged(pending, holderRange(ask, name, [scope]))) {
      const tuple = decodeKey(key);
      const id = tuple[tuple.length - 1] as string;
      if (id !== ask.id && !held.has(id) && holdsAsked(tuple, ask, 4)) return true;
    }
  return false;
}

/** Entries in rank order a step reads along (`stepsAlong`): a reach's, without what it keeps apart. */
type Ranked = Pick<RankedReach, "range" | "at">;

/** How many reads what a seat may reach takes before the holders of a value are read whole beside it (`heldInSight`). */
const REACH_HEAD_START = 256;

/**
 * Who else holds a value a field holds unique within the writer's sight or
 * within a relation, past the records an act's working set holds: the
 * judge `openPortStore`'s `parts` hand the act. A relation's ask whose
 * scopes the act did not read is held across the app, as before.
 */
function heldWithin<S extends AnySchema>(store: PortStore<S>, pending: Pending, ask: UniqueAsk, held: ReadonlySet<string>, author: Principal): boolean {
  if (ask.within === "sight") return heldInSight(store, pending, ask, held, author);
  return relationWithin(ask.within) !== undefined && ask.scopes ? heldInScope(pending, ask, held) : heldBeyond(pending, ask, held);
}

/** A value held unique within a seat's sight or within a relation, judged through the port: for `openPortStore`'s `parts`. */
export const uniqueWithin: UniqueWithinPart = Object.freeze({ part: "unique within" as const, held: heldWithin });
