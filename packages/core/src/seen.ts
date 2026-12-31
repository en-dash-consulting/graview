import { isPlaceless, isRoomsOwn } from "./rooms/kind.js";
import { heldBackAlias } from "./deferred.js";
import { HELD_BEHIND } from "./ops/held-behind.js";
import { MESSAGE_KIND } from "./rooms/shape.js";
import type { Graph } from "./graph/graph.js";
import type { HostHeld } from "./graph/host-held.js";
import type { AnySchema } from "./schema/schema.js";
import { edgeId, type AnyGraphNode, type GraphEdge, type GraphNodeBase, type GraphReader, type GraphSnapshot } from "./graph/types.js";
import type { Violation } from "./invariants/types.js";
import { batchesOf, epochForExport, undoneIn, type Epoch, type LogReading, type OperationLog } from "./ops/log.js";
import { checkUndo, type UndoCheck, type UndoCheckOptions } from "./ops/undo.js";
import { NO_LONGER } from "./store/undo-sentences.js";
import type { Author, Batch, Operation } from "./ops/types.js";
import type { FieldWriter, Timeline } from "./ops/served.js";
import { writersOf, type Writers } from "./ops/writers.js";
import { wouldRefuse } from "./graph/would-refuse.js";
import type { Primitive } from "./graph/primitives.js";
import { readsAs } from "./schema/linked.js";
import { isWithheld, namesUnseen, noteLatest, presentOnly, redactSighted, sameValue as sameRecord, type Latest, type PresentNow, type SeatLens } from "./ops/withheld.js";
import { labelOf } from "./schema/define-node.js";
import { actingAs, sameVisitor, askersServed, chainMade, chainOf, personOf, grantsTo, isBounded, isSharedSeat, MOST_BOUNDS, NO_SEAT, isLinkVisitor, isSystem, meOf, profileOf, seatedIn, seatPersonOf, seatsOf, visitorAskerOf, visitorMeOf } from "./permissions/policy.js";
import { PERSON_SEAT } from "./graph/archived.js";
import { seatsKept, unseated } from "./binding-served.js";
import { busyAt, busyBase, busyLinkShown, busyMarksOf, busyNode, busyOps, type BusyMarks } from "./ops/kept-busy.js";
import { FIELD_SIGHT, fieldsJudged, holdsOwner, linksJudgedEach, movedElsewhere, partialSight, readsSightClock, recordsOf, scopedSight, sees, sightOptions, sightReaches, type Judged, type Records } from "./permissions/sight.js";
import type { Principal } from "./permissions/types.js";
import { credentialIdOf } from "./permissions/conditions/credential.js";
import { diffSnapshots, EMPTY_DIFF, type GraphDiff, type NodeChange } from "./graph/diff.js";
import { isTouchedField, judgedOnTouches, TOUCHED_FIELDS } from "./graph/touched.js";
import { nodeRefKinds } from "./mutations/node-ref.js";
import { PUBLISHING, readsPublished, type Publishing } from "./publish.js";
import { servedTold } from "./served-touches.js";
import { suggestionsIn } from "./ops/suggestions.js";
import { sha256Hex } from "./sha256.js";
import { markSeat } from "./seat-of.js";
import { own } from "./own.js";
import { anyBound, everBound, SOMEONE, touchesRebound, touchesSaid } from "./touches-said.js";
import { holdsVisitorKeys, keepsAskersOtherwise, keepsVisitorMakers, visitorsApart } from "./visitors-apart.js";
import { keepsRemoved, lastStateOf, removalsHeld, servesPast } from "./seat-past.js";

export { everBound, touchesRebound, touchesSaid };

/**
 * WHO IS SERVED WHAT IS KEPT AS BUSY AS IT WAS (`busyOp`): the host's own
 * system, and the app's owner — but an owner viewing the app as another
 * seat (`Principal.boundBy`), who is served what that seat is.
 */
export const busyExempt = (principal: Principal): boolean => isSystem(principal) || (!isBounded(principal) && holdsOwner(principal));

/** What a store keeps as Busy, for a seat served it as it read once kept so: undefined for the owner and the host, or where nothing is. */
export function busyFor(store: { readonly log: unknown }, principal: Principal): BusyMarks | undefined {
  if (busyExempt(principal)) return undefined;
  const marks = busyMarksOf(store as never);
  return marks.size > 0 ? marks : undefined;
}

/** Ops of a store as one seat is served them, given what it keeps as Busy (`busyOp`): the same list for the owner and the host, or where nothing is. */
export function busyServedTo(store: { readonly log: unknown }, principal: Principal, ops: readonly Operation[]): readonly Operation[] {
  return busyOps(ops, busyFor(store, principal));
}

/** How long a store's log is, counting what a compaction archived: its own length where it says one, else the ops it holds. */
const logLengthOf = (store: { readonly log: unknown }): number => (store.log as { readonly length?: number }).length ?? (store.log as OperationLog).all().length;

/** Whether the app as a store holds it now reads otherwise to this seat: a moment of it at or before a change that kept a record as Busy. */
const busyGraphFor = (store: { readonly log: unknown }, principal: Principal): BusyMarks | undefined => {
  const marks = busyFor(store, principal);
  const length = logLengthOf(store);
  return marks && busyAt(length, marks) ? marks : undefined;
};

const NOTHING: ReadonlySet<string> = new Set();

/**
 * The kinds kept from a seat because their module is off (FR-12): from
 * every seat but the system itself, which keeps the records and is the
 * one that turns the module on again.
 */
function turnedOff(store: Judged, principal: Principal): ReadonlySet<string> {
  return isSystem(principal) ? NOTHING : (store.modules?.disabledKinds ?? NOTHING);
}

/**
 * WHETHER ANYTHING IS KEPT FROM THIS SEAT: a sight the policy declares
 * (FR-02), or a module the workspace has off (FR-12). When neither, every
 * read is the store's own and nothing needs redacting.
 */
export function hidesFrom(store: Judged, principal: Principal): boolean {
  // A seat bounded by another's sight is always judged: what it is served is what both see, and never its own words (Graview HQ feature:f-seat-bounded-by-another-seat).
  if (isBounded(principal)) return true;
  if (isSystem(principal)) return false;
  // A seat served the app as it is now, or kept from what was removed, is always judged (`servesPast`, `keepsRemoved`).
  if (!servesPast(principal) || (keepsRemoved(principal) && removalsHeld(store.log))) return true;
  return sightsKeep(store) || turnedOff(store, principal).size > 0 || anyBound(store) || keepsKindsInTheHost(store);
}

/** Whether the app keeps a kind in its host (Graview HQ feature:f-host-backed-kinds): each seat is then served its own log, where one of the host's acts is its maker's alone. */
function keepsKindsInTheHost(store: Judged): boolean {
  const definitions = (store.schema as { readonly definitions?: readonly { readonly host?: string }[] } | undefined)?.definitions ?? [];
  return definitions.some((definition) => definition.host !== undefined);
}

/**
 * WHETHER THE POLICY'S SIGHTS KEEP ANYTHING NOW. A sight the app declared
 * does. The sights the framework folds into every app over its own talk
 * (`withRooms`: everybody sees everything else, and a message by its room
 * or its asker) keep nothing until there is talk: while no message is in
 * the graph or ever was in its log, every seat is served the store's own
 * answers and they may share one reading of it, as before the framework
 * kept talk (Graview HQ feature:f-host-turns-chat-off). A message once
 * said keeps the seat a sighted one, taken back or not: the log still
 * holds what was said.
 */
function sightsKeep(store: Judged): boolean {
  const sees = store.policy?.sees;
  if (!sees || sees.length === 0) return false;
  if (!sees.every(isRoomsOwn)) return true;
  return talkHeld(store);
}

/** Whether any message is in the graph, or was ever in the log. */
function talkHeld(store: Judged): boolean {
  // Counted as the graph keeps them, never walked: asked on every read.
  const graph = store.graph as { count?(kind: string): number };
  const held = graph.count ? graph.count(MESSAGE_KIND) : (store.graph as Partial<Graph<AnySchema>>).nodesOfKind?.(MESSAGE_KIND as never).length;
  if (held === undefined || held > 0) return true;
  const records = recordsOf(store.log);
  return records.held(MESSAGE_KIND);
}

/*
 * AND WHILE A PERSON IS BOUND TO A SEAT (Roadmap f-invite-binds-existing-person):
 * the seat is an account's id, told to that account itself and to the host,
 * which binds people (`seatsKept`), and served to nobody else.
 */

/**
 * WHICH KINDS A SEAT SEES EVERY RECORD OF (FR-55): by a sight that is not
 * only its own (`own`, `via`), with the kind's module on. Asked without a
 * kind, whether it sees every record of every kind — nothing kept from it
 * at all. What an act or an import may mint for the seat, and whether it
 * may ask for an id, turn on it: an id is unique across the whole store,
 * so one minted or asked for where a record the seat may not see could
 * hold it would tell the seat that record is there.
 */
export function seesEveryRecord(store: Judged & { readonly schema: { readonly kinds: readonly string[] } }, author: Principal): (kind?: string) => boolean {
  if (!hidesFrom(store, author)) return () => true;
  // Bounded by another seat's sight: a kind is seen whole only where both see it whole.
  if (isBounded(author)) {
    const each = seatsOf(author).map((seat) => seesEveryRecord(store, seat));
    return (kind) => each.every((one) => one(kind));
  }
  const off = store.modules?.disabledKinds ?? NOTHING;
  const sights = store.policy?.sees ?? [];
  const acting = actingAs(author);
  // A sight that shows only some fields shows no record until they can be judged: it fails closed here as in `sees`.
  const judged = fieldsJudged(store);
  const inSight = (kind: string) => !off.has(kind) && (sights.length === 0 || sights.some((sight) => sight.kinds.includes(kind) && sightReaches(store.policy, sight, acting, kind) && !sight.own && !sight.via && !scopedSight(sight) && (judged || !partialSight(sight))));
  /*
   * AND NONE OF IT WITHHELD WHOLE (`seatLens`): a record whose required
   * field names one the seat may not see is not served to it, so a kind
   * whose every record must name one of a kind not wholly in sight is not
   * wholly served either — an id minted past one of its records would say
   * the record is there. Which ids a field names is judged by sight alone,
   * so this asks no further than one step.
   */
  /*
   * THE FRAMEWORK'S OWN KINDS STAND OUTSIDE IT (Graview HQ
   * feature:f-chat-rooms): a room's messages are seen by room, so no seat
   * sees every one of them, and that is no reason to tell it less of the
   * app's own records. Their ids say nothing of what is hidden: a message's
   * is minted unguessable (`post-message`).
   */
  const kinds = store.schema.kinds.filter((kind) => !isPlaceless((store.schema as { tryDefinition?: (kind: string) => unknown }).tryDefinition?.(kind)));
  const wholly = kinds.every(inSight);
  const full = (kind: string) => inSight(kind) && requiredRefs(store.schema, kind).every((targets) => targets.every((target) => (target === "*" ? wholly : inSight(target))));
  const everything = wholly && kinds.every(full);
  return (kind) => everything || (kind !== undefined && full(kind));
}

/**
 * WHETHER A SEAT IS TOLD WHEN EACH RECORD WAS MADE AND LAST TOUCHED, AND BY
 * WHOM (`touched.ts`): they are kept as each seat may see them — told to
 * one from whom nothing is kept (every record of every kind, every field of
 * each), and to none other.
 */
export function toldTouches(store: Judged & { readonly schema: { readonly kinds: readonly string[] } }, principal: Principal): boolean {
  // Nor a seat served the app as it is now (`servesPast`): who made and changed a record is the app's past.
  if (!servesPast(principal)) return false;
  if (!hidesFrom(store, principal)) return true;
  // Bounded by another seat's sight: told only what both are told.
  if (isBounded(principal)) return seatsOf(principal).every((seat) => toldTouches(store, seat));
  if (!seesEveryRecord(store, principal)()) return false;
  const acting = actingAs(principal);
  const sights = store.policy?.sees ?? [];
  const placeless = (kind: string) => isPlaceless((store.schema as { tryDefinition?: (kind: string) => unknown }).tryDefinition?.(kind));
  const whole = (kind: string) => placeless(kind) || sights.some((sight) => sight.kinds.includes(kind) && sightReaches(store.policy, sight, acting, kind) && !sight.own && !sight.via && !scopedSight(sight) && !partialSight(sight));
  return sights.every((sight) => !partialSight(sight) || !grantsTo(sight, acting) || sight.kinds.every(whole));
}


/**
 * WHETHER ONE SEAT SEES A RECORD, BY ID — one in the graph by what it is
 * now; one since removed by the kind the log says it was, and so never by
 * an edge it no longer has; and a string that names no record at all (a
 * label in a call's arguments) is nothing to keep from anybody.
 *
 * THE JUDGMENT FOLLOWS THE STORE (FR-51). It reads the policy, the
 * modules that are off and who made each record as it is asked, not as it
 * was taken: one taken before a commit and asked after it knows the record
 * just made is its maker's own. Asking costs nothing more for that — who
 * made what is an index the log keeps as it goes (`recordsOf`).
 */
export function seesId(store: Judged, asked: Principal): (id: string) => boolean {
  return (id) => {
    const off = turnedOff(store, asked);
    const removedKept = keepsRemoved(asked);
    if (!store.policy?.sees?.length && off.size === 0 && !removedKept) return true;
    // The seat as it is bound now, read as each id is asked: a view held across a binding, or its undo, judges as the seat is (`seatedIn`).
    const principal = seatedIn(store.graph, asked);
    const records = recordsOf(store.log);
    const clock = sightOptions(store);
    const node = store.graph.getNode(id);
    if (node) return !off.has(node.kind) && sees(store.policy, principal, node, store.graph, { records, judged: fieldsJudged(store), linksJudged: linksJudgedEach(store, principal), ...clock });
    const kind = records.kindOf(id) ?? unplaced(store, records, id);
    if (kind === undefined) return true;
    return removedSeen(store, principal, records, id, kind, off, clock);
  };
}

/** The kinds each required field of a kind that names a record may name: what a record of it cannot be served without. */
function requiredRefs(schema: { readonly tryDefinition?: (kind: string) => unknown } | undefined, kind: string): (readonly string[])[] {
  const shape = (schema?.tryDefinition?.(kind) as { fields?: { shape?: Record<string, { safeParse?(value: unknown): { success: boolean } }> } } | undefined)?.fields?.shape ?? {};
  return Object.values(shape).flatMap((declared) => {
    const targets = nodeRefKinds(declared);
    return targets && declared.safeParse?.(undefined).success === false ? [targets] : [];
  });
}

const NO_LINKS = { out: () => [], in: () => [] };

/**
 * THE KIND AN ID THE LOG CANNOT PLACE MAY BE OF (FR-199). A store opened
 * on a checkpoint that keeps what each record removed behind it was knows
 * every record it ever held, and a string it cannot place names none. One
 * opened on a checkpoint written before that (`Records.knowsAll` false)
 * cannot tell a record made and removed behind its horizon from no record
 * at all, so it fails closed: an id that begins with a kind the app
 * declares (`secret:s0`) is judged as a record of that kind removed — kept
 * from a seat that may not see every record of it, as the record would be.
 * A store that holds only what its host served one seat (`openRemote`'s,
 * `FIELD_SIGHT.served`) was judged there, and shows what it holds.
 */
function unplaced(store: Judged, records: Records, id: string): string | undefined {
  if (records.knowsAll || FIELD_SIGHT.served.has(store)) return undefined;
  const colon = id.indexOf(":");
  if (colon <= 0) return undefined;
  const kind = id.slice(0, colon);
  return store.schema?.tryDefinition(kind) ? kind : undefined;
}

/**
 * ONE SEAT'S SIGHT AS OF NOW, each id judged once: `seesId` for a reading
 * of the store that does not change while it is read. What is off, the
 * records the log knows and each answer are taken once here, where
 * `seesId` reads them again for every id — a served log asks of every
 * string in every op, and most are the same few ids.
 */
function pinnedSight(store: Judged, asked: Principal, judged: Map<string, boolean> = new Map(), unnamed?: Set<string>): (id: string) => boolean {
  // The seat as it is bound now, taken once with the rest: a served log kept across a binding is kept under the seat it was judged as (`logSeenBy`).
  const principal = seatedIn(store.graph, asked);
  const off = turnedOff(store, principal);
  if (!store.policy?.sees?.length && off.size === 0 && !keepsRemoved(principal)) return () => true;
  const records = recordsOf(store.log);
  const linksJudged = linksJudgedEach(store, principal);
  // The sight clock as it stands now, taken once with the rest: a pinned reading is of one moment.
  const clock = sightOptions(store);
  return (id) => {
    const held = judged.get(id);
    if (held !== undefined) return held;
    let seen: boolean;
    const node = store.graph.getNode(id);
    if (node) seen = !off.has(node.kind) && sees(store.policy, principal, node, store.graph, { records, judged: fieldsJudged(store), linksJudged, ...clock });
    else {
      const kind = records.kindOf(id) ?? unplaced(store, records, id);
      // A string that names no record is nothing to keep, and not judged: most strings in a log are not ids. A caller that keeps a reading is told it was asked.
      if (kind === undefined) {
        unnamed?.add(id);
        return true;
      }
      seen = removedSeen(store, principal, records, id, kind, off, clock);
    }
    judged.set(id, seen);
    return seen;
  };
}

/**
 * WHETHER A SEAT SEES A RECORD SINCE REMOVED: never one that came by the
 * app's link (`keepsRemoved`); otherwise as its sight would have shown the
 * record as it last stood (`lastStateOf`), its fields judged — or, where
 * the log no longer holds that or a sight reads the clock, as a record of
 * the kind it was.
 */
function removedSeen(store: Judged, principal: Principal, records: Records, id: string, kind: string, off: ReadonlySet<string>, clock: ReturnType<typeof sightOptions>): boolean {
  if (off.has(kind) || keepsRemoved(principal)) return false;
  if (!store.policy?.sees?.length) return true;
  // Where a sight reads the clock, as the kind it was: the clock moves what it would show of a record as it stood, and no flip of the graph foresees it.
  const last = readsSightClock(store.policy) ? undefined : lastStateOf(store.log, id);
  return sees(store.policy, principal, last ?? { id, kind }, NO_LINKS, { records, judged: fieldsJudged(store), ...clock });
}

/** Whether a kind's field may be left off a record: declared optional, or not declared at all. Unknown kinds keep every field. */
function optionalIn(schema: Judged["schema"]): (kind: string, field: string) => boolean {
  const known = new Map<string, boolean>();
  return (kind, field) => {
    const key = `${kind}\u0000${field}`;
    let optional = known.get(key);
    if (optional === undefined) {
      const shape = (schema?.tryDefinition(kind)?.fields as { shape?: Record<string, { safeParse?(value: unknown): { success: boolean } }> } | undefined)?.shape;
      const declared = own(shape, field);
      optional = shape !== undefined && (declared === undefined || declared.safeParse?.(undefined).success === true);
      known.set(key, optional);
    }
    return optional;
  };
}

/**
 * WHAT ONE SEAT IS SERVED (FR-55) — the judgment every surface built on
 * the seat view reads, so a snapshot, a log, an answer and the wire cannot
 * disagree about it.
 *
 * Its sight (`seesId`) says which records it may be told of. An id is
 * minted from a label, so a seen record's field that holds the id of one
 * it may not see tells it that record's name: such a field is CLEARED in
 * what the seat is served — the record stays, usable, without it — when
 * the kind's declaration lets a record be without it. When the field is
 * one the record cannot do without, clearing it would serve a record that
 * fails its own declaration, and a client refuses to load that: the record
 * is WITHHELD from the seat whole instead, as if its sight did not reach
 * it — not in the graph, the snapshot, the log's primitives or an edge.
 * Which ids a field names is judged by the seat's sight alone, so a record
 * naming one withheld this way still names a record the seat may see.
 */
export function seatLens(store: Judged, principal: Principal): SeatLens {
  return lensFor(store, principal).lens;
}

/** What a pinned lens judged: each id's sight and whether each is served, kept for a reading that goes on (`logSeenBy`). */
interface Judgments {
  readonly judged: Map<string, boolean>;
  readonly shown: Map<string, boolean>;
  /** Strings it was asked about that named no record then: one a record takes later is a name it must judge again. */
  readonly unnamed?: Set<string>;
}

/** Nothing judged yet. */
const fresh = (): Judgments => ({ judged: new Map(), shown: new Map() });

/** A seat's lens, and a way to pin it over judgments the caller keeps. */
function lensFor(store: Judged, principal: Principal): { readonly lens: SeatLens; readonly pinWith: (memo: Judgments) => SeatLens } {
  const optional = optionalIn(store.schema);
  const presentAlone = !servesPast(principal);
  /*
   * A SEAT IS SERVED ITS OWN WORDS (FR-55). A field whose value this seat
   * wrote — or the person an agent acts for — is served as written, though
   * it name a record the seat may not see: saying back what a seat said
   * tells it nothing, and judging it like anybody else's would tell a seat
   * that guessed an id whether the guess was real.
   */
  // Not a seat bounded by another's sight (`Principal.boundBy`): what the member wrote may name what the bound may not see.
  // Nor the seat a host serves every signed-out visitor as: what one of them wrote is not another's own.
  const actor = isSystem(principal) || isBounded(principal) || isSharedSeat(principal) ? undefined : actingAs(principal).id;
  // Whether it is told the four (`toldTouches`), asked as the store stands.
  // Asked once a moment, not once a record: nothing it reads moves but by an op.
  let toldAt: { readonly at: unknown; readonly told: boolean } | undefined;
  const told = (): boolean => {
    const at = `${(store as { readonly version?: unknown }).version}:${logLengthOf(store)}`;
    if (toldAt?.at !== at) toldAt = { at, told: servedTold(store) ?? toldTouches(store as never, principal) };
    return toldAt.told;
  };
  /** A seat named as who made or touched a record, as this reader is told it: the person it is now bound to, unless it is the reader's own. */
  const reboundTouches = touchesRebound(store, principal);
  const keepsSeat = seatsKept(principal);
  const length = (): number => logLengthOf(store);
  // The same record served the same way is the same object, so a view read twice is equal by identity.
  const cleared = new WeakMap<object, { readonly without: string; readonly node: unknown }>();
  const graph = store.graph;
  /**
   * The lens over one sight: the seat's own, which follows the store as it
   * is asked, or one pinned to now (`pin`), which judges each id and each
   * record once and is thrown away after the reading it was made for.
   */
  const over = (sees: (id: string) => boolean, writers: () => Writers, now: () => number, kindOf: (id: string) => string | undefined, pinned?: Judgments): SeatLens => {
    // A moment of the app at or before a change that kept a record as Busy: the record as it read once kept so (`busyNode`).
    const servedWith = <N extends { readonly id: string; readonly kind: string }>(given: N, writer: FieldWriter): N | undefined => {
      const out = servedAsWritten(given, writer);
      if (out === undefined) return out;
      const marks = busyGraphFor(store, principal);
      return marks ? busyNode(out, length(), marks) : out;
    };
    const servedAsWritten = <N extends { readonly id: string; readonly kind: string }>(given: N, writer: FieldWriter): N | undefined => {
      if (!sees(given.id)) return undefined;
      // A message's asker as it is served and matched (`servedAsker`), whatever form it was kept in.
      const node = given.kind === MESSAGE_KIND ? askersServed(given) : given;
      let without: string[] | undefined;
      for (const field in node) {
        // The four are taken off below, whatever they name: never a reason to keep a record from the seat.
        if (!Object.hasOwn(node, field) || field === "id" || field === "kind" || isTouchedField(field)) continue;
        const value = node[field];
        if (value === null || (typeof value !== "string" && typeof value !== "object")) continue;
        // The seat's own words first: what it wrote is said back unjudged, so no record it names is looked at to serve them.
        if (actor !== undefined && writer(field) === actor) continue;
        if (!namesUnseen(value, sees)) continue;
        if (!optional(node.kind, field)) return undefined;
        (without ??= []).push(field);
      }
      // The seat a person is bound to, unless it is this seat's own or this seat binds people.
      if (Object.hasOwn(node, PERSON_SEAT) && unseated(node, keepsSeat) !== node) (without ??= []).push(PERSON_SEAT);
      // Nor when it was made and touched, and by whom (`touched.ts`): a seat from whom anything is kept is told none of them (`toldTouches`).
      if (!told()) {
        for (const field of TOUCHED_FIELDS) if (Object.hasOwn(node, field) && !without?.includes(field)) (without ??= []).push(field);
      } else {
        // Who made or touched it, where that was a seat since bound to a person: the person's record, never the account (Roadmap f-invite-binds-existing-person).
        const rebound = reboundTouches(node);
        if (rebound !== node) return servedWith(rebound, writer);
      }
      if (!without) return node;
      const key = without.join("\u0000");
      const held = cleared.get(node);
      if (held?.without === key) return held.node as N;
      const out = Object.fromEntries(Object.entries(node).filter(([field]) => !without.includes(field))) as N;
      cleared.set(node, { without: key, node: out });
      return out;
    };
    const judge = <N extends { readonly id: string; readonly kind: string }>(node: N): N | undefined => {
      const at = now();
      return servedWith(node, (field) => writers().writerAt(node.id, field, at));
    };
    // Pinned, a record is served once however often the reading asks for it: no record or id changes under a pin.
    const servedOnce = new WeakMap<object, { readonly node: unknown }>();
    /*
     * Unpinned, a record is served again only once the store has moved: what
     * judges it — the policy, what is off, who is bound, the records a sight
     * follows — moves only by an op, so the same record asked twice at one
     * moment (every act weighed over the same chosen records) is judged once.
     */
    const servedAt = new WeakMap<object, { readonly at: string; readonly node: unknown }>();
    const moment = (): string => `${(store as { readonly version?: unknown }).version}:${length()}`;
    let pinnedAt: { readonly at: string; readonly lens: SeatLens } | undefined;
    const served = pinned
      ? <N extends { readonly id: string; readonly kind: string }>(node: N): N | undefined => {
          let held = servedOnce.get(node);
          if (!held) servedOnce.set(node, (held = { node: judge(node) }));
          return held.node as N | undefined;
        }
      : <N extends { readonly id: string; readonly kind: string }>(node: N): N | undefined => {
          const at = moment();
          const held = servedAt.get(node);
          if (held && held.at === at) return held.node as N | undefined;
          const out = judge(node);
          servedAt.set(node, { at, node: out });
          return out;
        };
    const showsNow = (id: string): boolean => {
      if (!sees(id)) return false;
      const node = graph.getNode(id);
      return node === undefined || served(node) !== undefined;
    };
    const shown = pinned?.shown ?? new Map<string, boolean>();
    const shows = pinned
      ? (id: string): boolean => {
          let held = shown.get(id);
          if (held === undefined) shown.set(id, (held = showsNow(id)));
          return held;
        }
      : showsNow;
    const timeline: Timeline | undefined =
      graph.outEdges && graph.inEdges
        ? {
            present: {
              getNode: (id) => graph.getNode(id) as AnyGraphNode | undefined,
              outEdges: (id) => graph.outEdges!(id),
              inEdges: (id) => graph.inEdges!(id),
            },
            log: store.log as Timeline["log"],
            get writers() {
              return writers();
            },
          }
        : undefined;
    const lens: SeatLens = {
      sees,
      shows,
      served,
      servedWith,
      optional,
      kindOf,
      ...(actor !== undefined ? { actor } : {}),
      ...(timeline ? { timeline } : {}),
      hides: () => hidesFrom(store, principal),
      busy: () => busyFor(store, principal),
      toldTouches: told,
      reboundTouches,
      keepsSeat,
      // A pinned lens is already of one moment: pinning it again is itself. And the seat's own lens pins once a moment: every read until the store moves shares what was judged.
      pin: pinned ? () => lens : () => {
        const at = moment();
        if (pinnedAt?.at !== at) pinnedAt = { at, lens: pinWith(fresh()) };
        return pinnedAt.lens;
      },
    };
    // Keeping what its sight keeps of a record's fields, when field sight is loaded (Roadmap f-field-sight).
    const kept = FIELD_SIGHT.lens?.(lens, store, principal) ?? lens;
    // And served the app as it is now alone, a seat that is served nothing of its past (`servesPast`).
    return presentAlone ? { ...kept, present: presentNow(store, principal, kept) } : kept;
  };
  function pinWith(memo: Judgments): SeatLens {
    // Who wrote what is read once a field holds a text or a value that may name a record, for a seat whose own words are said back.
    let writers: Writers | undefined;
    const at = length();
    const records = recordsOf(store.log);
    return over(pinnedSight(store, principal, memo.judged, memo.unnamed), () => (writers ??= writersOf(store.log as never)), () => at, (id) => graph.getNode(id)?.kind ?? records.kindOf(id), memo);
  }
  /*
   * The seat's own lens judges each id once a moment: what judges it — the
   * policy, what is off, who is bound, who made what, the records a sight
   * follows — moves only by an op, so a reading of every record (the scene
   * drawn again as a hand lets go) asks each id once until the store moves.
   */
  const judgeId = seesId(store, principal);
  let judgedAt: string | undefined;
  const judgedIds = new Map<string, boolean>();
  const seesNow = (id: string): boolean => {
    const at = `${(store as { readonly version?: unknown }).version}:${length()}`;
    if (at !== judgedAt) {
      judgedIds.clear();
      judgedAt = at;
    }
    let seen = judgedIds.get(id);
    if (seen === undefined) judgedIds.set(id, (seen = judgeId(id)));
    return seen;
  };
  const lens = over(
    seesNow,
    () => writersOf(store.log as never),
    length,
    (id) => graph.getNode(id)?.kind ?? recordsOf(store.log).kindOf(id),
  );
  return { lens, pinWith };
}

/** The app as it is now, as a seat is served it through `lens`: what a seat served nothing of the past is served the log by (`presentOnly`). */
export function presentNow(store: Pick<Judged, "graph" | "log"> & { readonly schema?: unknown }, principal: Principal, lens: Pick<SeatLens, "served">): PresentNow {
  const graph = store.graph as Judged["graph"] & { outEdges?(id: string): readonly GraphEdge[] };
  return {
    node: (id) => {
      const node = graph.getNode(id);
      return node ? (lens.served(node) as ReturnType<PresentNow["node"]>) : undefined;
    },
    linked: (edge) => {
      const key = edgeId(edge);
      return graph.outEdges?.(edge.from).some((one) => edgeId(one) === key) ?? false;
    },
    own: (op) => authoredBySeat(op.author, principal),
    someone: (author) => someoneFor(store.schema ?? store, author, store),
    waiting: (suggestion) => waitingIn(store.log).has(suggestion),
  };
}

/**
 * THE SUGGESTIONS A LOG HOLDS THAT STILL WAIT FOR AN ANSWER, by their op's
 * id. Kept as the log grows: only the ops that ask, vote, answer or take
 * back are held (`suggestionsIn` reads nothing else), and the answer is
 * read again only when one of them comes, or a suggestion's time is up.
 */
interface WaitingHeld {
  length: number;
  last: Operation | undefined;
  readonly asked: Operation[];
  ids: ReadonlySet<string>;
  /** When the first suggestion that waits runs out of time. */
  until: string | undefined;
}
const WAITING = new WeakMap<object, WaitingHeld>();
const NONE_WAITING: ReadonlySet<string> = new Set();
function waitingIn(reading: object): ReadonlySet<string> {
  // A reading that cannot be read from a place on (a seat's own, a page of it) says none waits: each is served withheld.
  if (!("opsFrom" in reading) || !("length" in reading)) return NONE_WAITING;
  const log = reading as { readonly length: number; opsFrom(seq: number): readonly Operation[] };
  let held = WAITING.get(log);
  // A log cut back, or written again: read again from the start.
  if (held && (held.length > log.length || (held.length > 0 && log.opsFrom(held.length - 1)[0] !== held.last))) held = undefined;
  if (!held) WAITING.set(log, (held = { length: 0, last: undefined, asked: [], ids: new Set(), until: undefined }));
  const now = new Date().toISOString();
  let moved = held.until !== undefined && held.until <= now;
  if (held.length < log.length) {
    const fresh = log.opsFrom(held.length);
    for (const op of fresh) {
      if (op.suggests === undefined && op.vote === undefined && op.undoes === undefined && op.lineage === undefined) continue;
      held.asked.push(op);
      moved = true;
    }
    held.length = log.length;
    held.last = fresh.at(-1) ?? held.last;
  }
  if (moved) {
    const waiting = suggestionsIn(held.asked, () => true, { now });
    held.ids = new Set(waiting.map((one) => one.id));
    held.until = waiting.reduce<string | undefined>((first, one) => (one.expiresAt !== undefined && (first === undefined || one.expiresAt < first) ? one.expiresAt : first), undefined);
  }
  return held.ids;
}

/** The key each store names authors apart by, for a seat told no account (`PresentNow.someone`): the host's (`StoreOptions.authorsApartKey`), else minted once a store; never served. */
const SOMEONE_KEYS = new WeakMap<object, string>();

/** The host's key a store names authors apart by (`StoreOptions.authorsApartKey`): kept apart from the store, so no reading of it hands it on. */
export function keepAuthorsApartKey(store: object, key: string): void {
  SOMEONE_KEYS.set(store, sha256Hex(`graview:someone\u0000${key}`));
}

/** The key a store names authors apart by, where its host handed one (`keepAuthorsApartKey`): as kept, never as handed. */
export const keptAuthorsApartKey = (store: object): string | undefined => SOMEONE_KEYS.get(store);

/** An author as a seat told no account is told it: its kind, and a name of its own in this store that no other store shares; the app's own actors, and the seat signed-out visitors share, as they are. */
function someoneFor(store: object, author: Author, held?: object): Author {
  // The seat every signed-out visitor shares is no account: which visitor it was is kept apart as it is served (`visitorsApart`).
  if (author.kind === "system" || isSharedSeat(author)) return author;
  let key = (held && SOMEONE_KEYS.get(held)) ?? SOMEONE_KEYS.get(store);
  if (key === undefined) SOMEONE_KEYS.set(store, (key = [...globalThis.crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("")));
  const seat = `${author.kind}\u0000${actingAs(author as Principal).id ?? ""}\u0000${visitorAskerOf(author as Principal) ?? ""}`;
  return { kind: author.kind, id: `someone~${sha256Hex(`${key}\u0000${seat}`).slice(0, 24)}`, name: SOMEONE.name };
}

/** Whether a change's author is this seat: the same visitor on the seat every signed-out visitor shares, the same account otherwise; never for a seat bounded by another's sight. */
export function authoredBySeat(author: Author, seat: Principal): boolean {
  if (isBounded(seat) || isSystem(seat)) return false;
  const visitor = sameVisitor(author, seat);
  if (visitor !== undefined) return visitor;
  if (author.kind !== seat.kind) return false;
  const by = actingAs(author as Principal).id;
  return by !== undefined && by === actingAs(seat).id;
}

/**
 * ONE SEAT'S SERVED LOG, KEPT WITH WHAT SERVING IT READ. Redacting a long
 * log judges every string in every op, so a log that only grew is served
 * from what was served before it grew, and its new ops are judged alone —
 * when nothing the old ops were judged by can have moved:
 *
 *   - the log still holds the ops it was served from, at the same horizon,
 *     and the same modules are off;
 *   - every id a new op touches (a record it adds, removes, patches or
 *     links) is seen, and served, as it was: a sight follows a record's
 *     own links, kind and maker, and only an op touching it moves those;
 *   - and no record a new op adds or touches has an id the old ops were
 *     judged to name nothing by — an id that names nothing is nobody's to
 *     keep, and one that names a hidden record is (`UNNAMED`).
 *
 * Otherwise the whole log is served again. The moments a served op is
 * judged at are the log's own up to it, which later ops do not change.
 */
interface ServedLog {
  readonly horizon: number;
  readonly off: string;
  /**
   * The sight clock's epoch it was served at (`SightClock.epoch`): a clock
   * that moved an answer since serves it again whole. Where a sight that
   * keeps fields reads the clock, the instant too: such a field is judged of
   * each record as an op left it, which no flip of the graph as it stands
   * foresees, so a clock moved at all serves it again whole.
   */
  readonly clock: string;
  readonly length: number;
  readonly last: Operation | undefined;
  /** The ops served, grown in place as the log grows: never handed to a reader, which is handed a copy (`logSeenBy`). */
  readonly ops: Operation[];
  readonly judgments: Judgments;
  /** What was kept as Busy when it was served (`busyFor`): something new kept so serves it again whole. */
  readonly busy: BusyMarks | undefined;
}

const SERVED_LOGS = new WeakMap<object, Map<string, ServedLog>>();

/**
 * EVERY STRING A SERVED LOG'S READING ASKED ABOUT THAT NAMED NO RECORD THEN,
 * for every seat served from the log: an id a record takes later is one
 * an op served before may name. A string never asked about changed nothing
 * any seat was served — a withheld op drops its sentence, its call and its
 * author unread — so these are all the names that can come to matter.
 * Shared by the seats, so a name one seat asked about only ever sends
 * another to serve its log again; never fewer.
 */
const UNNAMED = new WeakMap<object, Set<string>>();

/** The ids a primitive touches, links' ends among them: what can move a record's sight. */
const touchedIds = (ops: readonly Operation[]): Set<string> => {
  const ids = new Set<string>();
  for (const op of ops) {
    for (const primitive of op.primitives) {
      if (primitive.op === "add-node" || primitive.op === "remove-node") ids.add(primitive.node.id);
      else if (primitive.op === "patch-node" || primitive.op === "splice-text") ids.add(primitive.id);
      else {
        ids.add(primitive.edge.from);
        ids.add(primitive.edge.to);
      }
    }
  }
  return ids;
};

/**
 * THE KINDS WHOSE RECORDS' SIGHT THESE TOUCHED RECORDS CAN MOVE WITHOUT
 * TOUCHING THEM: the kinds of each sight that carries such a condition
 * (`movedElsewhere`), where a touched record is of a kind that moves it.
 * A record removed is judged by the kind the log says it was.
 */
function elsewhereKinds(store: Judged, touched: ReadonlySet<string>): ReadonlySet<string> {
  const moving = movedElsewhere(store.policy);
  if (moving.length === 0) return NOTHING;
  const records = recordsOf(store.log);
  const touchedKinds = new Set<string>();
  for (const id of touched) {
    const kind = store.graph.getNode(id)?.kind ?? records.kindOf(id);
    if (kind !== undefined) touchedKinds.add(kind);
  }
  const kinds = new Set<string>();
  for (const { kinds: shown, by } of moving) if (by === "any" ? touched.size > 0 : by.some((kind) => touchedKinds.has(kind))) for (const kind of shown) kinds.add(kind);
  return kinds;
}

/** The store's log as one seat may read it: every op in its place, the ones it may not see withheld (FR-16), and no id it may not see in any of them (FR-55). A copy, so what a reader holds stays as it was served. */
export function logSeenBy(store: Judged, principal: Principal): readonly Operation[] {
  return copyOf(servedLog(store, principal));
}

/** The log as one seat is served it, read only for what is new as it grows: a list this module keeps, and grows, so read here and never handed on as it is. */
function servedLog(store: Judged, principal: Principal): readonly Operation[] {
  // Which visitor did what is the host's and that visitor's (`visitorsApart`), whatever else is kept from the seat.
  const all = store.log.all();
  // What is kept as Busy as it read once kept so, to every seat but the owner and the host (`busyOp`), whatever else is kept from it.
  const busy = busyFor(store, principal);
  if (!hidesFrom(store, principal)) return visitorsApart(principal, busy ? busyAll(store.log, busy, all) : all);
  const length = (store.log as { readonly length?: number }).length ?? all.length;
  const horizon = length - all.length;
  const off = [...turnedOff(store, principal)].sort().join("\u0000");
  // Asked first: a store past the next instant a sight flips moves its clock before anything here is judged.
  const sightClock = store.sightClock?.();
  const clock = sightClock === undefined ? "" : store.policy?.sees?.some(partialSight) && readsSightClock(store.policy) ? `${sightClock.epoch}@${sightClock.now}` : String(sightClock.epoch);
  // A seat bound to a person, or no longer, is another seat's log: what it read before judged other records its own.
  const key = seatKey(seatedIn(store.graph, principal));
  let seats = SERVED_LOGS.get(store.log);
  if (!seats) SERVED_LOGS.set(store.log, (seats = new Map()));
  const held = seats.get(key);
  const { pinWith } = lensFor(store, principal);
  let unnamed = UNNAMED.get(store.log);
  if (!unnamed) UNNAMED.set(store.log, (unnamed = new Set()));
  const grown = held !== undefined && held.busy === busy && held.horizon === horizon && held.off === off && held.clock === clock && held.length <= length && (held.length === horizon || all[held.length - 1 - horizon] === held.last);
  if (held && grown) {
    if (held.length === length) return visitorsApart(principal, presentServed(store, principal, held.ops));
    const added = all.slice(held.length - horizon);
    // Judged afresh, to compare with what serving the old ops read.
    const now = pinWith(fresh());
    let still = true;
    const touched = touchedIds(added);
    for (const id of touched) {
      const sight = held.judgments.judged.get(id);
      const served = held.judgments.shown.get(id);
      if ((sight !== undefined && now.sees(id) !== sight) || (served !== undefined && now.shows(id) !== served)) {
        still = false;
        break;
      }
    }
    if (still) {
      /*
       * A RECORD WHOSE SIGHT AN OP MOVES WITHOUT TOUCHING IT (Graview HQ
       * feature:f-sights-say-a-control-plane): one that follows another
       * (`SightCondition.moves`). Each such record the old ops were judged
       * by is judged again whenever a new op touches a record of a kind
       * that can move it, however far along what it follows the change was,
       * and whether or not the old ops ever named what changed.
       */
      const moved = elsewhereKinds(store, touched);
      if (moved.size > 0) {
        for (const [id, sight] of held.judgments.judged) {
          const kind = store.graph.getNode(id)?.kind ?? recordsOf(store.log).kindOf(id);
          if (kind === undefined || !moved.has(kind)) continue;
          const served = held.judgments.shown.get(id);
          if (now.sees(id) !== sight || (served !== undefined && now.shows(id) !== served)) {
            still = false;
            break;
          }
        }
      }
    }
    if (still) {
      // A record new to the log that an op already served named, when it named nothing: that name may be one to keep now.
      for (const id of touched) {
        if (unnamed.has(id)) {
          still = false;
          break;
        }
      }
    }
    if (still) {
      // What the old ops read stands: the new ones are judged over it, and what they read is kept with it.
      // Grown in place, so what reads it after (`visitorsApart`, `namedAuthors`) reads only what is new.
      const ops = held.ops;
      for (const op of redactSighted(added, pinWith(held.judgments))) ops.push(op);
      keepSeat(seats, key, { horizon, off, clock, length, last: all.at(-1), ops, judgments: held.judgments, busy });
      return visitorsApart(principal, presentServed(store, principal, ops));
    }
  }
  const judgments: Judgments = { ...fresh(), unnamed };
  const ops = redactSighted(all, pinWith(judgments));
  keepSeat(seats, key, { horizon, off, clock, length, last: all.at(-1), ops, judgments, busy });
  return visitorsApart(principal, presentServed(store, principal, ops));
}

/** A log's ops as `busyOp` serves them, kept while the log grows and nothing new is kept as Busy: one list for every seat it is served to, grown in place. */
const BUSY_ALL = new WeakMap<object, { readonly marks: BusyMarks; readonly first: Operation | undefined; length: number; last: Operation | undefined; readonly ops: Operation[] }>();
function busyAll(log: object, marks: BusyMarks, all: readonly Operation[]): readonly Operation[] {
  const held = BUSY_ALL.get(log);
  if (held && held.marks === marks && held.first === all[0] && held.length <= all.length && (held.length === 0 || all[held.length - 1] === held.last)) {
    if (held.length < all.length) {
      for (const op of busyOps(all.slice(held.length), marks)) held.ops.push(op);
      held.length = all.length;
      held.last = all.at(-1);
    }
    return held.ops;
  }
  const ops = [...busyOps(all, marks)];
  BUSY_ALL.set(log, { marks, first: all[0], length: all.length, last: all.at(-1), ops });
  return ops;
}

/** A checkpoint's graph as a seat served the app as it is now is served it (`servesPast`): the records it holds as they are now, and the links there now between them; the graph as it is otherwise. */
function presentBase(base: GraphSnapshot, lens: SeatLens): GraphSnapshot {
  const now = lens.present;
  if (!now) return base;
  const nodes = base.nodes.filter((node) => {
    const present = now.node(node.id);
    return present !== undefined && sameRecord(present, node);
  });
  const kept = new Set(nodes.map((node) => node.id));
  return { ...base, nodes, edges: base.edges.filter((edge) => kept.has(edge.from) && kept.has(edge.to) && now.linked(edge)) };
}

/**
 * WHAT A SEAT'S SERVED LOG HOLDS OF THE PRESENT ALONE (`presentOnly`), for
 * a seat served nothing of the past. What is now moves only by an op: as
 * the served log grows, an op before is served again only where a new op
 * takes from it the last write of a field or a record (`noteLatest`), or
 * touches a record it touched, and a suggestion it is or votes on stops or
 * starts waiting; the new ones are served, and nothing else.
 */
interface PresentHeld {
  readonly from: readonly Operation[];
  length: number;
  out: Operation[];
  readonly latest: Latest;
  /** Where each record id is touched in `from`: the ops to serve again when one is taken away or put back. */
  readonly at: Map<string, number[]>;
  /** Where each suggestion, and each vote on one, is in `from`. */
  readonly suggested: Map<string, number[]>;
  waiting: ReadonlySet<string>;
}
const PRESENT = new WeakMap<object, Map<string, PresentHeld>>();
function presentServed(store: Judged, principal: Principal, ops: readonly Operation[]): readonly Operation[] {
  if (servesPast(principal)) return ops;
  let seats = PRESENT.get(store.log);
  if (!seats) PRESENT.set(store.log, (seats = new Map()));
  const key = seatKey(principal);
  const lens = seatLens(store, principal);
  let held = seats.get(key);
  // A list the served log made anew, or cut back: served again whole.
  if (held && (held.from !== ops || held.length > ops.length)) held = undefined;
  const waiting = waitingIn(store.log);
  if (!held) {
    held = { from: ops, length: 0, out: [], latest: { fields: new Map(), adds: new Map(), edges: new Map() }, at: new Map(), suggested: new Map(), waiting };
    keepSeat(seats, key, held);
  }
  if (held.length === ops.length && held.waiting === waiting) return held.out;
  const again = new Set<number>();
  // A suggestion that stopped or started waiting, and the votes on it.
  if (held.waiting !== waiting) {
    for (const [id, places] of held.suggested) if (held.waiting.has(id) !== waiting.has(id)) for (const at of places) again.add(at);
    held.waiting = waiting;
  }
  const from = held.length;
  for (let at = from; at < ops.length; at++) {
    const op = ops[at]!;
    for (const was of noteLatest(held.latest, op, at)) again.add(was);
    for (const primitive of op.primitives) {
      // A record taken away, or put back: every op that touched it is served again.
      if (primitive.op === "remove-node" || primitive.op === "add-node") for (const was of held.at.get(primitive.node.id) ?? []) again.add(was);
      // A record written: the change that added it, which adds it as it is now.
      else if (primitive.op === "patch-node" || primitive.op === "splice-text") {
        const added = held.latest.adds.get(primitive.id);
        if (added !== undefined && added !== at) again.add(added);
      }
    }
    for (const id of touchedIds([op])) {
      let list = held.at.get(id);
      if (!list) held.at.set(id, (list = []));
      list.push(at);
    }
    const suggestion = op.suggests !== undefined ? op.id : op.vote?.suggestion;
    if (suggestion !== undefined) {
      let list = held.suggested.get(suggestion);
      if (!list) held.suggested.set(suggestion, (list = []));
      list.push(at);
    }
  }
  const serve = (at: number): Operation => presentOnly([ops[at]!], lens, shifted(held!.latest, at))[0]!;
  // Served anew where an op before moves, so what reads it after (`visitorsApart`, `copyOf`) reads it again.
  if (again.size > 0) {
    held.out = [...held.out];
    for (const at of again) if (at < from) held.out[at] = serve(at);
  }
  for (let at = from; at < ops.length; at++) held.out.push(serve(at));
  held.length = ops.length;
  return held.out;
}

/** The latest writes of a whole list, read for one op of it served alone: its place in the list is its place in the one-op list handed with it. */
function shifted(latest: Latest, at: number): Latest {
  const only = (map: Map<string, number>) => ({ get: (key: string) => (map.get(key) === at ? 0 : map.has(key) ? -1 : undefined) }) as unknown as Map<string, number>;
  return { fields: only(latest.fields), adds: only(latest.adds) };
}

/** Whether a rule's finding or violation is one a seat may be told: about records it is served, naming none it may not see. */
function violationShown(lens: SeatLens, has: (id: string) => boolean, violation: Pick<Violation, "subjectId" | "nodeIds">): boolean {
  return (
    (violation.subjectId === undefined || !has(violation.subjectId) || lens.shows(violation.subjectId)) &&
    violation.nodeIds.every((id) => !has(id) || lens.shows(id)) &&
    !namesUnseen(violation, lens.sees)
  );
}

/** A log reading over a seat's redacted ops, for `checkUndo`. */
export function readingOf(ops: readonly Operation[], epochs: LogReading["epochs"]): LogReading {
  return { all: () => ops, undoneIds: () => undoneIn(ops), epochs };
}

const VIEWS = new WeakMap<object, Map<string, unknown>>();

/**
 * A seat, keyed by the seat the policy judges: an agent for Nick is not the
 * same agent alone. It is everything serving reads of the principal — its
 * kind, the id and roles sight is judged by (`actingAs`), and whether it
 * acts for somebody — and nothing it does not (a session, a name), so two
 * tabs of one seat share what they are served.
 */
function seatKey(principal: Principal): string {
  // The seat whose bounds could not be read is no other seat: a key of its own.
  if (principal === NO_SEAT) return NO_SEAT_KEY;
  const judged = isSystem(principal) ? principal : actingAs(principal);
  // An agent's own id too: two agents for one person are two seats, and each view answers as its own (`seenFor`, `wouldChange`, `preview`).
  // A visitor's own talk is theirs (`Sight.mine`): two visitors of one shared seat are two seats.
  // A person on a link who is not a member reads Talk as a visitor (`Principal.linkVisitor`): a seat apart from the same account as a member.
  const visitor = visitorAskerOf(principal);
  // A seat bounded by another's sight is never the seat alone: its view is kept under both (Graview HQ feature:f-seat-bounded-by-another-seat).
  if (isBounded(principal)) return seatsOf(principal).map(seatKey).join("|within:");
  // The record the seat came in on (`Principal.credential`): two chats of one person are two seats, each served what its own credential reaches.
  const credential = credentialIdOf(principal);
  return `${principal.kind}|${judged.id ?? ""}|${[...(judged.roles ?? [])].sort().join(",")}|${principal.onBehalfOf ? `for:${agentsOf(principal)}` : ""}${profileOf(principal) || meOf(principal) !== actingAs(principal).id ? `|as:${seatPersonOf(principal) ?? ""}>${meOf(principal) ?? ""}` : ""}${visitor !== undefined ? `${VISITOR_PART}${visitor}` : ""}${isLinkVisitor(principal) ? "|link" : ""}${credential !== undefined ? `|credential:${credential}` : ""}${servesPast(principal) ? "" : "|present"}`;
}

/** A chain of agents with the seat at its end, `person`, put as `whom`: the agents as they are. */
function withPersonAtEnd<A extends { readonly onBehalfOf?: unknown }>(author: A, person: unknown, whom: unknown): A {
  return chainMade(author, (one, below) => (one === person || below === undefined ? (whom as A) : below === one.onBehalfOf ? one : ({ ...one, onBehalfOf: below } as A)));
}

/** Each agent's id down a chain of agents, to the person it acts for: two chains through different agents are two seats. */
const agentsOf = (principal: Principal): string =>
  (chainOf(principal) ?? [])
    .slice(0, -1)
    .map((one) => JSON.stringify(one.id ?? ""))
    .join(">");

/**
 * A SEAT'S KEY, for a cache of what a seat is shown: everything serving
 * reads of the principal — its kind, the id and roles its sight is judged
 * by, whom it acts for, which visitor it is, the seat bounding it, and the
 * credential it came in on — so
 * two principals one key names are shown the same.
 */
export const seatKeyOf = (principal: Principal): string => seatKey(principal);

/** The key of the seat whose bounds could not be read (`NO_SEAT`). */
const NO_SEAT_KEY = "\u0000no-seat";

/** What marks a seat's key as one visitor's. */
const VISITOR_PART = "|visitor:";

/** The most visitors' seats a store keeps what it served at once (a seat at the head and as a reader each count): past it, the one kept longest ago is let go, and served anew when asked again. */
const MOST_VISITOR_SEATS = 128;

/** Keep what one seat was served, holding the visitors' seats kept to `MOST_VISITOR_SEATS`, so a store open to the world does not keep one for every visitor it ever served. */
export function keepSeat<V>(seats: Map<string, V>, key: string, value: V): void {
  // Kept again goes last, so the first let go is the one kept longest ago.
  seats.delete(key);
  seats.set(key, value);
  // The visitors' seats kept longest ago, past the most kept.
  if (key.includes(VISITOR_PART)) for (const one of [...seats.keys()].filter((seat) => seat.includes(VISITOR_PART)).slice(0, -MOST_VISITOR_SEATS)) seats.delete(one);
}

/**
 * WHERE A SEAT'S VIEW IS SERVED THROUGH (`servedSeq`): the head, for a seat
 * of a live app and a collaborator of one that publishes — the view reads
 * its store as it grows — or what was published, for a reader of one
 * (`servedBehind`), which moves when a publish does. The store a seat's
 * view is of, the module reading what is off and the policy are each the
 * store's own, so the view's key is the seat and this.
 */
export const viewKey = (principal: Principal, served: "head" | "published"): string => `${seatKey(principal)}@${served}`;

export const bound = (target: object, prop: PropertyKey): unknown => {
  const value = Reflect.get(target, prop, target);
  return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
};

/**
 * THE APP AS THIS SEAT IS SERVED IT.
 *
 * Every surface reads `store.graph` — the scene, the pages, Find, the
 * chat, an agent's tools — and none of them asked who was looking: a
 * storefront showed a stranger every customer's name, email and finance
 * question, because a policy could only say who may ACT. With the policy's
 * `sees` declared, this is the store a surface is handed: its graph, its
 * log, its history and its problems hold only what the principal may see,
 * and every act still goes to the store itself, judged there — at the
 * head — as always. With no `sees`, it is the store, unchanged.
 *
 * What a seat is served is not promised to be the head: it is served
 * through `servedSeq`, which is the head today and which a policy may set
 * behind it (docs/stability.md, "Served state and the head"). Nor is it
 * promised to be one object per principal: the view is kept to save
 * judging again, keyed by what serving depends on (`viewKey`).
 */

/**
 * WHAT A SEAT'S VIEW IS A VIEW OF: a store as `seenBy` reads it — beyond
 * what judges its sight, its graph and its log whole, which the view serves
 * through, and the reads the view answers again over what the seat sees.
 * Asked by its shape, so this module needs nothing of the store's, which
 * hands every seat its view through this one; the view has the store's type.
 */
export interface Viewed extends Judged {
  readonly graph: Omit<GraphReader<GraphNodeBase>, "nodesOfKind"> & { nodesOfKind(kind: never, options?: never): readonly GraphNodeBase[]; snapshot(): GraphSnapshot<GraphNodeBase>; outEdges(id: string): readonly GraphEdge[]; inEdges(id: string): readonly GraphEdge[] };
  readonly log: OperationLog;
  violations(context: never, over: never): readonly Pick<Violation, "subjectId" | "nodeIds">[];
  findings(): readonly { readonly id: string }[];
  wouldChange(call: never, author: Principal): unknown;
  preview(call: never, context: never, options: { readonly author: Principal }): unknown;
  checkpoint(options?: never): Epoch | undefined;
  readonly publishing?: Publishing | undefined;
  readonly publishedSeq?: number | undefined;
  subscribe(listener: never): () => void;
}

/** How a seat asks to be served: as it is (the default), or — a collaborator previewing — as readers are, `"published"`. */
export interface SeenOptions {
  readonly as?: "head" | "published";
}

export function seenBy<T extends Viewed>(store: T, principal: Principal, options: SeenOptions = {}): T {
  // A reader of an app that publishes is served what was published (Roadmap f-publishing-lifecycle), once `@graview/core/publishing` says how; until then, refused — never the head.
  if (readsPublished(store.publishing, principal, options.as)) {
    if (PUBLISHING.served) return heldBy(store, PUBLISHING.served(store as never, principal) as T, principal);
    throw new Error("Load @graview/core/publishing to serve a reader of an app that publishes.");
  }
  // As the seat is served it, however it was asked for: what its sight keeps judged too (`FIELD_SIGHT.held`).
  return heldBy(store, seatView(store, principal), principal);
}

/** Whether readers of an app that publishes can be served here: true once `@graview/core/publishing` is loaded. */
export const servesReaders = (): boolean => PUBLISHING.served !== undefined;

export function viewsOf(store: object): Map<string, unknown> {
  let views = VIEWS.get(store);
  if (!views) VIEWS.set(store, (views = new Map()));
  return views;
}

/**
 * LET GO OF ONE SEAT'S VIEWS OF A STORE, at the head and as a reader: for
 * a seat that is nobody's account, made up for one run (a check drawing a
 * view as each role), so nothing kept for it outlives the run. The next
 * `seenBy` for that seat makes its view anew.
 */
export function forgetSeatView(store: object, principal: Principal): void {
  const views = VIEWS.get(store);
  views?.delete(viewKey(principal, "head"));
  views?.delete(viewKey(principal, "published"));
  views?.delete(openKey(principal));
}

/** Whether a kind here is the people, whom a seat could be bound to. */
const hasPeople = (store: Judged): boolean => ((store.schema as { readonly definitions?: readonly { readonly people?: boolean }[] } | undefined)?.definitions ?? []).some((definition) => definition.people === true);


const NAMED = new WeakMap<readonly Operation[], { readonly told: unknown; readonly lens: object; readonly length: number; readonly ops: readonly Operation[] }>();



/**
 * Whether a bare account has a profile bound to a person (`acct~prf`), which
 * a reader may not be told: what names only the account (who proposed, who
 * voted, who is here) is then nobody's to that reader, since it would pair
 * the account with the person.
 */
function profileBound(store: Judged, keepsSeat: ((seat: string) => boolean) | undefined, account: string): boolean {
  if (account.includes("~")) return false;
  for (const seat of everBound(store).keys()) if (seat.startsWith(`${account}~`) && keepsSeat?.(seat) !== true) return true;
  return false;
}


/**
 * WHAT A READER IS TOLD OF A SEAT BOUND TO A PERSON: the record it is bound
 * to now — else the one the log last bound it to — unless the reader may be
 * told the seat itself (the seat's own, and the host's, `keepsSeat`); and
 * whether the reader may see that record. Undefined for a seat bound to none.
 */
export function boundAs(store: Judged, lens: Pick<SeatLens, "shows" | "keepsSeat">): (seat: string) => { readonly id: string; readonly shown: boolean } | undefined {
  if (!anyBound(store)) return () => undefined;
  const graph = store.graph;
  const bound = everBound(store);
  return (seat) => {
    if (lens.keepsSeat?.(seat) === true) return undefined;
    const id = graph.personBoundTo?.(seat) ?? bound.get(seat);
    if (id !== undefined) return { id, shown: lens.shows(id) };
    // A bare account one of whose profiles is somebody's record here: no record this reader may be told.
    return profileBound(store, lens.keepsSeat, seat) ? { id: seat, shown: false } : undefined;
  };
}

/** A record's name as this seat is shown the record — its sight, field by field — and none where what it is shown names nobody. */
function shownName(store: Judged, lens: Pick<SeatLens, "shows" | "served">, id: string): string | undefined {
  const whole = lens.shows(id) ? store.graph.getNode(id) : undefined;
  const node = whole && lens.served(whole);
  if (!node) return undefined;
  let name: unknown;
  try {
    name = labelOf(store.schema?.tryDefinition(node.kind) as never, node as never);
  } catch {
    name = undefined;
  }
  return typeof name === "string" && name.trim().length > 0 && name !== node.id ? name : undefined;
}

/**
 * WHO A SEAT BOUND TO A PERSON IS, TO THIS READER (Roadmap
 * f-invite-binds-existing-person): what a host says of somebody beyond the
 * log — who is here, for whom an agent acts — says the record, by its id
 * and its name where the reader may see it, and never the account. Undefined
 * for a seat bound to nobody, and for the reader's own seat and the host's.
 */
export function boundPeopleFor(store: Judged, principal: Principal): (seat: string) => { readonly id: string; readonly shown: boolean; readonly name?: string } | undefined {
  if (!anyBound(store)) return () => undefined;
  const lens = seatLens(store, principal);
  const as = boundAs(store, lens);
  return (seat) => {
    const bound = as(seat);
    if (bound === undefined) return undefined;
    const name = bound.shown ? shownName(store, lens, bound.id) : undefined;
    return { ...bound, ...(name !== undefined ? { name } : {}) };
  };
}

/**
 * WHO DID IT, AS THE PERSON THEY WERE BOUND TO (Roadmap
 * f-invite-binds-existing-person): an op by a seat bound to a record is
 * authored, to every reader but that seat and the host, by the record — its
 * id and its name, where this reader may see it; by neither, only the name
 * the author gave, where it may not — never by the account, which is the
 * seat itself (`$seat`) and served to nobody else. So is who proposed it and
 * who voted for it. To the seat itself and the host, its account, named as
 * its record where it is served one, so Activity says "Bud". An author bound
 * to nobody is as it was. Kept for one reading of the log while the store
 * tells nothing new.
 */
export function namedAuthors(store: Judged, lens: Pick<SeatLens, "shows" | "served" | "keepsSeat" | "reboundTouches">, ops: readonly Operation[]): readonly Operation[] {
  if (!anyBound(store)) return ops;
  const graph = store.graph;
  const told = (store as { readonly version?: unknown }).version ?? store.log.all().length;
  const held = NAMED.get(ops);
  // A list grown in place since (`logSeenBy`) is named again.
  if (held && held.told === told && held.lens === lens && held.length === ops.length) return held.ops;
  const as = boundAs(store, lens);
  const nameOf = (id: string): string | undefined => shownName(store, lens, id);
  /** A seat named in a lineage, as this reader is told it: its record where it may see it, else nobody's. */
  const seatSaid = (seat: string): string | undefined => {
    const bound = as(seat);
    return bound === undefined ? seat : bound.shown ? bound.id : undefined;
  };
  /*
   * A person's seat, its account, and what this reader is told of it: the
   * seat's own record — or, for a profile bound to nobody on an account that
   * is somebody's record here, nobody this reader is told of, since its
   * account is that person's and its session would pair the two.
   */
  const seated = (person: Author) => {
    const seat = person.kind === "human" ? seatPersonOf(person) : undefined;
    const account = actingAs(person as Principal).id;
    const bound = seat === undefined ? undefined : (as(seat) ?? (account !== undefined && seat !== account && lens.keepsSeat?.(seat) !== true && as(account) !== undefined ? { id: account, shown: false } : undefined));
    return { seat, account, bound };
  };
  let changed = false;
  // What an op carries of who made and touched a record, said as the reader is told who they are now (`touchesRebound`): read after the served log is kept, so a later binding is heard.
  const rebind = lens.reboundTouches;
  const rebound = (op: Operation): Operation => {
    if (!rebind) return op;
    const primitives = op.primitives.map((primitive) => ((primitive.op === "add-node" || primitive.op === "remove-node") && rebind(primitive.node) !== primitive.node ? { ...primitive, node: rebind(primitive.node) } : primitive));
    return primitives.every((primitive, at) => primitive === op.primitives[at]) ? op : { ...op, primitives };
  };
  const named = ops.map((given) => {
    const op = rebound(given);
    if (op !== given) changed = true;
    if (isWithheld(op)) return op;
    let out = op;
    const author = op.author;
    // The person at the end of a chain of agents, however deep (`personOf`).
    const person = (personOf(author as Principal) ?? author) as typeof author;
    const { seat, account, bound } = seated(person);
    let said: string | undefined;
    if (seat !== undefined && bound !== undefined) {
      // Anybody else: the record, never the account — nor the profile, which is the account's.
      said = bound.shown ? nameOf(bound.id) : undefined;
      const { profile: _profile, name: own, id: _id, session: _session, ...rest } = person;
      // Where the reader may not see the record: somebody, by no id and no name of the account's — as a withheld op's author is.
      const whom = bound.shown ? { ...rest, id: bound.id, ...((said ?? own) !== undefined ? { name: said ?? own } : {}) } : { kind: rest.kind, id: SOMEONE.id, name: SOMEONE.name };
      out = { ...out, author: withPersonAtEnd(author, person, whom) };
    } else if (seat !== undefined && (graph.personBoundTo?.(seat) ?? everBound(store).get(seat)) !== undefined) {
      // The seat itself, or the host: its own account, named as its record — a profile's record is the profile's person, so its name is the profile's, never the account's: "Mia (Sam)", bound or once bound alike.
      said = nameOf((graph.personBoundTo?.(seat) ?? everBound(store).get(seat))!);
      const profile = seat === account ? undefined : profileOf(person);
      const named = said === undefined ? person : profile ? (profile.name === said ? person : { ...person, profile: { ...person.profile!, name: said } }) : person.name === said ? person : { ...person, name: said };
      if (named !== person) out = { ...out, author: withPersonAtEnd(author, person, named) };
    }
    // Who proposed it, and who voted for it: never an account this reader may not be told.
    const lineage = op.lineage;
    if (lineage && (lineage.proposedBy !== undefined || lineage.voters !== undefined)) {
      /*
       * Who proposed it is a person by their account: read as that person is,
       * profile and all — this op's author when they proposed it, the
       * proposal's author when this op accepted it.
       */
      const proposal = lineage.suggestion === undefined ? undefined : (store.log as { get?(id: string): Operation | undefined }).get?.(lineage.suggestion);
      const proposer = proposal && !isWithheld(proposal) ? ((personOf(proposal.author as Principal) ?? proposal.author) as typeof person) : person;
      const them = proposer === person ? { seat, account, bound } : seated(proposer);
      const by = lineage.proposedBy === undefined ? undefined : them.seat !== undefined && lineage.proposedBy === them.account ? them.bound : as(lineage.proposedBy);
      const voters = lineage.voters?.flatMap((voter) => seatSaid(voter) ?? []);
      const votersMoved = voters !== undefined && (voters.length !== lineage.voters!.length || voters.some((one, at) => one !== lineage.voters![at]));
      if (by !== undefined || votersMoved) {
        const { proposedBy, voters: _voters, ...rest } = lineage;
        const name = by?.shown ? nameOf(by.id) : undefined;
        // The default words name the proposer by their account's name: said again as the record — and, with the proposal behind a horizon, whatever name they gave.
        const ownName = by !== undefined && rest.basis.startsWith("Proposed by ") && (proposal === undefined || [proposer.name, proposer.profile?.name, lineage.proposedBy].some((one) => one !== undefined && rest.basis === `Proposed by ${one}`));
        out = {
          ...out,
          lineage: {
            ...rest,
            ...(ownName ? { basis: name !== undefined ? `Proposed by ${name}` : "Proposed" } : {}),
            // Somebody, where the reader may not see them: still a proposal, by nobody it may be told of.
            ...(proposedBy === undefined ? {} : by === undefined ? { proposedBy } : { proposedBy: by.shown ? by.id : SOMEONE.id }),
            ...(voters !== undefined ? { voters } : {}),
          },
        };
      }
    }
    if (out !== op) changed = true;
    return out;
  });
  const out = changed ? named : ops;
  NAMED.set(ops, { told, lens, length: ops.length, ops: out });
  return out;
}

/**
 * Each graph a seat's view is served (`seatView`): its revision moves with the
 * graph, the store and what the seat may see, so the store keeps what its rules
 * judge over one as it keeps what they judge over its own (`Store.violations`).
 */
export const SERVED_GRAPHS = new WeakSet<object>();

/** Each open view's graph (`openView`): the store it reads, whether it reads it as it is now, and the judged graph it reads otherwise. */
const OPEN_GRAPHS = new WeakMap<object, { readonly store: object; readonly asItIs: () => boolean; readonly served: () => object }>();

/**
 * THE GRAPH A STORE'S RULES JUDGE FOR `over`: the store's own where `over`
 * is an open view's of this store reading it as it is, so what the store
 * keeps over its own is kept for it too; the judged view's once something
 * is kept; else `over` itself.
 */
export function judgedGraphOf<G extends object>(store: object, over: G): G {
  const open = OPEN_GRAPHS.get(over);
  if (open === undefined || open.store !== store) return over;
  return (open.asItIs() ? (store as { readonly graph: G }).graph : open.served()) as G;
}

/** What a seat's log answers: its reads, and nothing else of the log a seat's view is of. */
const LOG_READS = new Set<PropertyKey>([HELD_BEHIND, "length", "horizon", "all", "toJSON", "live", "get", "opsInBatch", "opsFrom", "batches", "undoneIds", "epochs", "lastEpoch", "horizonEpoch", "fold", "checkpointAt", "foldThrough", "constructor"]);
/** What changes a log: the host's alone, never through a seat's view. */
const LOG_WRITES = new Set<PropertyKey>(["append", "replace", "markEpoch", "truncate", "compact"]);
/** What a seat's view hands for a part it refuses: a function that throws, which the view does not have (`sealed`'s `has`). */
const REFUSALS = new WeakSet<object>();
const refusal = <F extends () => never>(refuse: F): F => (REFUSALS.add(refuse), refuse);

const refusedWrite = refusal((): never => {
  throw new Error("a seat's view changes the app only by its acts: its log is the host's to change");
});
/** A part of the log a seat's view does not answer with as it is: a change refused, anything else not there. */
const notALogRead = (prop: PropertyKey): { readonly value: unknown } | undefined => (LOG_READS.has(prop) ? undefined : { value: LOG_WRITES.has(prop) ? refusedWrite : undefined });

/** The ops from `seq` on, of a seat's ops each in its place: cut where `seq` stands, as the log's own are, else read for it. */
function opsFrom(ops: readonly Operation[], seq: number): readonly Operation[] {
  const first = ops[0]?.seq;
  if (first === undefined) return [];
  if (!Number.isInteger(seq)) return ops.filter((op) => op.seq >= seq);
  const at = Math.max(0, seq - first);
  if (at >= ops.length) return ops.at(-1)!.seq === first + ops.length - 1 ? [] : ops.filter((op) => op.seq >= seq);
  return ops[at]!.seq === Math.max(seq, first) && ops.at(-1)!.seq === first + ops.length - 1 ? ops.slice(at) : ops.filter((op) => op.seq >= seq);
}

/** The app as a seat is served it at the head: what its sight reaches, as the store grows. */
export function seatView<T extends Viewed>(store: T, principal: Principal): T {
  // A module off keeps its kinds from every seat as a sight would (FR-12); the view reads which are off as it goes. The system is kept from nothing.
  /*
   * WHERE NOTHING IS KEPT, THE STORE ITSELF to the host, and to any other
   * seat a view that reads the store as it is for as long as that holds
   * (`openView`) — unless a person here could be bound to a seat (Roadmap
   * f-invite-binds-existing-person): a view held from before the first
   * binding would serve it after. Such a view reads the store as it is
   * while nothing is kept (`open`), and is judged once something is.
   */
  // Nor while the only sights are the framework's over its talk (`sightsKeep`): a view held before the first message would serve it after.
  // Nor once the log names a visitor by the host's key, which another seat is not served (`visitorsApart`), its checkpoints keep what one visitor made, or a message's asker is kept otherwise than it is served.
  if (isSystem(principal) && keepsNothing(store, principal)) return store;
  const views = viewsOf(store);
  const asItIs = views.get(openKey(principal));
  if (asItIs) return asItIs as T;
  if (servedAsItIs(store, principal)) return openView(store, principal);
  return servedView(store, principal);
}

/** Whether nothing is kept from this seat but which visitor did what: no sight, no module off, nobody who could be bound to it. */
const keepsNothing = (store: Viewed, principal: Principal): boolean => !hidesFrom(store, principal) && !hasPeople(store) && (store.policy?.sees?.length ?? 0) === 0;

/** Whether a seat other than the host's is served the store as it is: nothing kept from it, and nothing of one visitor's in its log, its checkpoints or its messages' askers that it would be served otherwise. */
const servedAsItIs = (store: Viewed, principal: Principal): boolean => keepsNothing(store, principal) && !holdsVisitorKeys(store.log) && !keepsVisitorMakers(store.log as never) && !keepsAskersOtherwise(store as never) && busyFor(store, principal) === undefined;

/** Where a seat's view is kept while it reads the store as it is (`openView`). */
const openKey = (principal: Principal): string => `${viewKey(principal, "head")}|open`;

/** The copy of a list of ops handed while the list stands as it was copied: one copy for every reader of it, never grown into. */
const COPIES = new WeakMap<object, { readonly length: number; readonly first: Operation | undefined; readonly last: Operation | undefined; readonly ops: readonly Operation[] }>();
function copyOf(all: readonly Operation[]): readonly Operation[] {
  const kept = COPIES.get(all);
  if (kept && kept.length === all.length && kept.first === all[0] && kept.last === all.at(-1)) return kept.ops;
  const ops = [...all];
  COPIES.set(all, { length: all.length, first: all[0], last: all.at(-1), ops });
  return ops;
}

/** A copy of the ops a log holds now (`copyOf`). */
const logCopy = (log: OperationLog): readonly Operation[] => copyOf(log.all());

/** How a seat's view tells a subscriber the ops of a change, as the seat is served them (`servedView`). */
const TELLS = new WeakMap<object, { readonly ops: (told: readonly Operation[]) => readonly Operation[]; readonly diff: (diff: GraphDiff) => GraphDiff; readonly open: () => boolean }>();

/** What a fold through checkpoints made, its checkpoints without what only the store keeps, but for the system. */
const exportedFold = <F extends { readonly checkpoints: readonly Epoch[] }>(fold: F, principal: Principal): F => (isSystem(principal) ? fold : { ...fold, checkpoints: fold.checkpoints.map((one) => epochForExport(one) as Epoch) });

/** An epoch, where there is one, without what only the store keeps of it (`epochForExport`): as every seat but the system's is served it. */
const asExported = (epoch: Epoch | undefined): Epoch | undefined => (epoch === undefined ? undefined : (epochForExport(epoch) as Epoch));

/**
 * A SEAT'S VIEW WHILE NOTHING IS KEPT FROM IT: the store's own reads, at
 * the store's own cost, for as long as that holds, and the seat's view
 * (`servedView`) from the moment it does not. A view held from before then
 * is served after it as one asked for after it is, its subscribers too.
 */
function openView<T extends Viewed>(store: T, principal: Principal): T {
  const asItIs = (): boolean => servedAsItIs(store, principal);
  const served = (): T => servedView(store, principal);
  const subscribe = (listener: (diff: never, ops: readonly Operation[], touched?: unknown) => void): (() => void) => {
    if (!asItIs()) return served().subscribe(listener as never);
    return store.subscribe(((diff: never, told: readonly Operation[], touched?: unknown) => {
      if (asItIs()) return listener(diff, told, touched);
      // Told as the seat is served the change: none of it where the view cannot say how.
      const tells = TELLS.get(served());
      if (!tells) return listener(EMPTY_DIFF as never, []);
      // What the store's adapter saves is handed on only where the judged view would hand it too.
      if (tells.open()) return listener(tells.diff(diff as GraphDiff) as never, tells.ops(told), touched);
      listener(tells.diff(diff as GraphDiff) as never, tells.ops(told));
    }) as never);
  };
  /** What one of the two answers: the store's own while it is served as it is, else the seat's view's — asked again at each call, so a function held from before is served as one asked for now. */
  const either = (own: object, judged: () => object) => (prop: PropertyKey): unknown => {
    if (!asItIs()) return Reflect.get(judged(), prop);
    const value = Reflect.get(own, prop, own);
    if (typeof value !== "function") return value;
    return (...args: unknown[]) => (asItIs() ? (value as (...args: unknown[]) => unknown).apply(own, args) : (Reflect.get(judged(), prop) as (...args: unknown[]) => unknown)(...args));
  };
  const ofLog = either(store.log, () => served().log);
  const log = new Proxy(holdingNothing(store.log), { ...sealed((): object => log),
    get(_nothing, prop) {
      const refused = notALogRead(prop);
      if (refused) return refused.value;
      const target = store.log;
      // The ops as a copy the log's own never grows into: what a reader holds stays as it was served.
      if (prop === "all" && asItIs()) return () => (asItIs() ? logCopy(target) : (ofLog(prop) as () => readonly Operation[])());
      // Even while nothing is kept from it, what only the store keeps of an epoch is never the seat's (`epochForExport`), but the system's.
      if (prop === "epochs" && asItIs()) return () => (asItIs() ? (isSystem(principal) ? [...target.epochs()] : target.epochs().map(epochForExport)) : served().log.epochs());
      if ((prop === "lastEpoch" || prop === "horizonEpoch") && asItIs() && !isSystem(principal)) return () => (asItIs() ? asExported(target[prop]()) : (served().log[prop] as () => Epoch | undefined)());
      // A checkpoint made from it too: what only the store keeps goes, but for the system.
      if (prop === "checkpointAt" && !isSystem(principal)) return (...args: Parameters<OperationLog["checkpointAt"]>) => epochForExport((ofLog(prop) as OperationLog["checkpointAt"])(...args)) as Epoch;
      if (prop === "foldThrough" && !isSystem(principal)) return (...args: Parameters<OperationLog["foldThrough"]>) => exportedFold((ofLog(prop) as OperationLog["foldThrough"])(...args), principal);
      return ofLog(prop);
    },
  });
  const ofStore = either(store, served);
  /*
   * ITS GRAPH, ONE OBJECT FOR THE LIFE OF THE VIEW: the store's own reads
   * while nothing is kept, the judged view's from the moment something is,
   * asked again at each read — so a graph held from before is served as
   * one asked for now, and never writes the store's.
   */
  const ofGraph = either(store.graph, () => served().graph);
  const graph = new Proxy(holdingNothing(store.graph), { ...sealed((): object => graph),
    get(_nothing, prop) {
      const refused = notAGraphRead(store.graph, prop);
      if (refused) return refused.value;
      // Which records were written is the host's to be told, which saves them.
      if (prop === "watchWrites") return graphWrite(prop);
      // What the host keeps beside the graph, as the store reads it while it is served as it is.
      if (prop === "heldFromHost" && asItIs()) return hostHeldOpen(store.graph as unknown as Graph<AnySchema>);
      // Each change heard as the seat is served it then, whenever it subscribed.
      if (prop === "subscribe")
        return (listener: (diff: GraphDiff) => void) =>
          (store.graph as unknown as { subscribe(listener: (diff: GraphDiff) => void): () => void }).subscribe((diff) => {
            if (asItIs()) return listener(diff);
            const tells = TELLS.get(served());
            listener(tells ? tells.diff(diff) : (EMPTY_DIFF as GraphDiff));
          });
      return ofGraph(prop);
    },
  });
  SERVED_GRAPHS.add(graph);
  OPEN_GRAPHS.set(graph, { store, asItIs, served: () => served().graph });
  readsAs(graph, store.graph);
  // What it does, and asks of an act, is the seat's own before and after it is judged (`seatActs`).
  const acting = seatActs(principal, () => view);
  const settings = new WeakMap<object, unknown>();
  const view: T = new Proxy(holdingNothing(store), { ...sealed((): object => view),
    get(_nothing, prop) {
      const act = Object.hasOwn(acting, prop) ? acting[prop] : undefined;
      if (act) return act(store as unknown as Acts);
      if (!viewReads(acting, prop)) return undefined;
      if (prop === "graph") return graph;
      if (!asItIs()) return Reflect.get(served(), prop);
      if (prop === "subscribe") return subscribe;
      if (prop === "log") return log;
      if (SETTINGS.has(prop) || prop === "constructor") return settingOf(store, prop, settings);
      return ofStore(prop);
    },
  });
  keepSeat(viewsOf(store), openKey(principal), view);
  heldBackAlias(view, store);
  // Whose view this is (`seatOf`): kept beside the view, never answered by it.
  markSeat(view, store, principal);
  OPENS.set(view, { store, asItIs });
  return view;
}

/** What a seat's view asks of its store as the seat (`seatActs`). */
type Acts = Record<"apply" | "applyAll" | "previewAll" | "undo" | "wouldDo" | "mayUndo" | "mayPropose" | "missingFor" | "permits" | "permittedMutations" | "kindsKeptFrom" | "mayAdminister" | "resolveRef" | "wouldChange" | "preview" | "redo" | "judgedAs" | "wouldApply" | "sees" | "personOf" | "collaborative" | "isDeferred" | "deferredFieldsOf" | "deferredIds" | "seatMarkOf", (...args: unknown[]) => unknown>;

/**
 * WHAT ONLY THE HOST DOES TO ITS STORE: the log taken in, put back or cut,
 * long text filled, subscribers told, the modules on, the clocks moved or held, the
 * rules swept, something read again, the ids it mints and the secret its
 * seats' marks are made from — and how the store judges a call on
 * the way to doing it. Never through a seat's view: a seat changes the app
 * by its acts alone, and asks of them through `seatActs`; a page that must
 * do one of these holds the store itself.
 */
const HOST_ONLY = new Set<PropertyKey>(["append", "receive", "adopt", "rebase", "compact", "changedBy", "fill", "notify", "setEnabledModules", "tick", "tickSight", "sweep", "holdRulesDay", "heldOver", "reread", "applyPrimitives", "putBack", "replay", "stamped", "holdBack", "moveSight", "applying", "applyingCalls", "undoing", "rehearsal", "withPersonMade", "previewPrimitives", "checkpointWithPublished", "writesBack", "permitsProposal", "permittedTo", "judgedCall", "refusesAgent", "refusedOncePersonMade", "offeredTo", "holdsAcross", "seesOwnPerson", "personFor", "personToMake", "proposal", "answersSuggestion", "previewUndo", "tellSightMoved", "nextId", "mintBatch", "markSecret", "seatMarks", "judgedKept", "verify", "checking", "nextSightFlip", "refuseUnseenLinkIds", "refusesLinked", "refusesLinksMade"]);

/** What a seat's view reads of what the host keeps beside a graph, besides its kinds and its revision: a record, a kind's records, and what a window says of a kind. */
const HOST_HELD_READS = ["getNode", "nodesOfKind", "stateOf", "readOutside"] as const;

/**
 * WHAT THE HOST KEEPS BESIDE A GRAPH, AS A SEAT'S VIEW HANDS IT ON: an
 * object of its own — its kinds as a copy, its revision, and each of
 * `HOST_HELD_READS` the host's holds, what it answers handed to `serve`
 * with the read it answers (a record, or a kind's records, as the seat is
 * served them).
 */
function hostHeldRead(hosted: HostHeld, serve: (read: (typeof HOST_HELD_READS)[number], value: unknown) => unknown = (_read, value) => value): HostHeld {
  let kinds: { readonly at: number; readonly set: ReadonlySet<string> } | undefined;
  const out: Record<string, unknown> = {};
  Object.defineProperty(out, "kinds", {
    enumerable: true,
    get: () => {
      if (kinds === undefined || kinds.at !== hosted.revision) kinds = { at: hosted.revision, set: Object.freeze(new Set(hosted.kinds)) };
      return kinds.set;
    },
  });
  Object.defineProperty(out, "revision", { enumerable: true, get: () => hosted.revision });
  for (const name of HOST_HELD_READS) {
    const read = (hosted as unknown as Record<string, unknown>)[name];
    if (typeof read === "function") out[name] = (...args: unknown[]) => serve(name, (read as (...args: unknown[]) => unknown).apply(hosted, args));
  }
  return Object.freeze(out) as unknown as HostHeld;
}

/** What the host keeps beside a graph read whole, as a seat's view reads it while nothing is kept from it: one for each the graph holds. */
const HELD_OPEN = new WeakMap<HostHeld, HostHeld>();
function hostHeldOpen(graph: Graph<AnySchema>): HostHeld | undefined {
  const hosted = graph.heldFromHost;
  if (hosted === undefined) return undefined;
  let out = HELD_OPEN.get(hosted);
  if (out === undefined) HELD_OPEN.set(hosted, (out = hostHeldRead(hosted)));
  return out;
}

/**
 * WHAT A SEAT'S VIEW, ITS GRAPH OR ITS LOG STANDS ON: an empty object of
 * the same class. The view reaches what it is a view of only through what
 * its reads close over.
 */
const holdingNothing = <O extends object>(of: O): O => Object.create(Object.getPrototypeOf(of) as object | null) as O;

/**
 * A seat's view, its graph and its log are read and never written: nothing
 * is set, defined or taken away on one, none holds a property of its own,
 * and what it has is what it reads.
 */
const sealed = (self: () => object): ProxyHandler<never> => ({
  set: (_target, prop) => {
    throw new TypeError(`a seat's view is read, never written: ${String(prop)} is the host's to set, on the store itself`);
  },
  defineProperty: (_target, prop) => {
    throw new TypeError(`a seat's view is read, never written: ${String(prop)} is the host's to set, on the store itself`);
  },
  deleteProperty: (_target, prop) => {
    throw new TypeError(`a seat's view is read, never written: ${String(prop)} is the host's, on the store itself`);
  },
  setPrototypeOf: () => {
    throw new TypeError("a seat's view is read, never written");
  },
  preventExtensions: () => {
    throw new TypeError("a seat's view is read, never written");
  },
  ownKeys: () => [],
  getOwnPropertyDescriptor: () => undefined,
  has: (_target, prop) => {
    const value: unknown = Reflect.get(self(), prop);
    return value !== undefined && !(typeof value === "function" && REFUSALS.has(value));
  },
});

/**
 * WHAT A SEAT'S VIEW HANDS ON OF THE STORE'S OWN SETTINGS: its own copy,
 * made once for each setting as it stands and kept for the view. A class's
 * instance is handed as it is; plain records, lists, sets and maps are
 * copied, and the records and lists frozen.
 */
function detached(value: unknown, made: WeakMap<object, unknown>): unknown {
  if (value === null || typeof value !== "object") return value;
  const kept = made.get(value);
  if (kept !== undefined) return kept;
  if (value instanceof Set) {
    const out = new Set<unknown>();
    made.set(value, out);
    for (const one of value) out.add(detached(one, made));
    return unwritable(out, ["add", "delete", "clear"]);
  }
  if (value instanceof Map) {
    const out = new Map<unknown, unknown>();
    made.set(value, out);
    for (const [key, one] of value) out.set(key, detached(one, made));
    return unwritable(out, ["set", "delete", "clear"]);
  }
  const prototype = Object.getPrototypeOf(value) as object | null;
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return value;
  const out = (Array.isArray(value) ? [] : Object.create(prototype)) as Record<PropertyKey, unknown>;
  made.set(value, out);
  for (const key of Reflect.ownKeys(value)) {
    const held = Object.getOwnPropertyDescriptor(value, key)!;
    Object.defineProperty(out, key, "value" in held ? { value: detached(held.value, made), enumerable: held.enumerable ?? false, writable: false, configurable: false } : { ...held, configurable: false });
  }
  return Object.freeze(out);
}

/** A set or a map a seat's view hands on, read and never written: each of its writes refused, and the copy frozen. */
const unwritable = <O extends object>(out: O, writes: readonly string[]): O => {
  for (const write of writes) Object.defineProperty(out, write, { value: refuseWrite });
  return Object.freeze(out);
};
const refuseWrite = (): never => {
  throw new TypeError("a seat's view is read, never written: its settings are the host's to set, on the store itself");
};

/** The store's settings a seat's view hands on as a copy (`detached`). */
const SETTINGS = new Set<PropertyKey>(["policy", "publishing", "tidying", "votes", "talk", "intelligence", "modules", "past", "stopsServed", "by"]);

/**
 * WHAT A SEAT'S VIEW READS OF ITS STORE AS THE STORE'S OWN: these, and
 * nothing else the store holds. What the view answers again for its seat
 * (`seatActs`, and the reads a judged view serves) is named beside them; a
 * part of the store named nowhere — what it keeps for itself, or one added
 * later — reads as nothing through a view until it is named.
 */
const STORE_READS = new Set<PropertyKey>([
  ...SETTINGS,
  "schema", "chat", "hostLinksJudgedByServer", "batchTag", "timeZone", "appTimeZone", "dayTimeZone", "readOnly", "pastEvery", "publishedSeq", "servedSeq",
  "declaredAct", "allMutations", "allInvariants", "mutation", "today", "version", "wallClock", "sightClock", "constructor",
]);

/** What a seat's view answers itself, whether it reads the store as it is or is judged. */
const VIEW_READS = new Set<PropertyKey>(["graph", "log", "snapshot", "batches", "subscribe", "canUndo", "violations", "findings", "checkpoint"]);

/** Whether a seat's view answers `prop` at all: a read named, one it answers itself, or what it does as its seat. */
const viewReads = (acting: object, prop: PropertyKey): boolean => Object.hasOwn(acting, prop) || VIEW_READS.has(prop) || STORE_READS.has(prop);

/** A setting of the store as a seat's view hands it on: a copy kept for the view (`detached`), else the store's read. */
const settingOf = (store: object, prop: PropertyKey, made: WeakMap<object, unknown>): unknown => {
  const value = prop === "constructor" ? (Object.getPrototypeOf(store) as { readonly constructor: unknown }).constructor : bound(store, prop);
  return SETTINGS.has(prop) ? detached(value, made) : value;
};

/** What changes a graph: the host's store alone, never through a seat's view of it. */
const GRAPH_WRITES = new Set<PropertyKey>(["load", "holdFromHost", "holdBackSplices", "applyPrimitives", "touch", "untouch", "retouch", "touchFrom", "begin", "preview"]);

const hostOnly = (prop: PropertyKey) =>
  refusal((): never => {
    throw new Error(`a seat's view changes the app only by its acts: ${String(prop)} is the host's, on the store itself`);
  });

const graphWrite = (prop: PropertyKey) =>
  refusal((): never => {
    throw new Error(`a seat's view reads its graph and never writes it: ${String(prop)} is the host's, on the store itself`);
  });

/**
 * WHAT A SEAT'S VIEW OF A GRAPH READS: these, and nothing else a graph
 * holds, on its prototype or as its own. A part of a graph not named here
 * (a write, what it keeps, or one added later) is refused until it is
 * named. `noteReads` and `watchWrites` keep what the reads were, as a read
 * does.
 */
const GRAPH_READS = new Set<PropertyKey>(["constructor", "getNode", "has", "allNodes", "count", "heldFromHost", "allEdges", "nodesOfKind", "edgesOfKind", "out", "in", "neighbors", "isArchived", "personSaidFor", "toldTouches", "personBoundTo", "hasPersonSeats", "outEdges", "inEdges", "linkById", "snapshot", "size", "readsOf", "noteReads", "uniqueHolders", "readsWatched", "watchWrites", "orderMoves", "orderOf", "hasTouched", "revision", "subscribe", "schema", "everBound", "servedTold", "heldServed"]);

/** Whether a graph holds `prop` on its prototype, as a method or a getter. */
const onPrototype = (target: object, prop: PropertyKey): boolean => {
  for (let at = Object.getPrototypeOf(target) as object | null; at !== null && at !== Object.prototype; at = Object.getPrototypeOf(at) as object | null) if (Object.hasOwn(at, prop)) return true;
  return false;
};

/** A graph's part a seat's view does not hand on as it is: a write, or anything of the graph's own that is not a read, refused. */
const notAGraphRead = (target: object, prop: PropertyKey): { readonly value: unknown } | undefined =>
  GRAPH_WRITES.has(prop) || (!GRAPH_READS.has(prop) && (Object.hasOwn(target, prop) || onPrototype(target, prop))) ? { value: graphWrite(prop) } : undefined;

/**
 * WHO A SEAT'S VIEW ACTS AND ASKS AS: its own seat, said with or without its
 * session and name, or an agent acting for it (one that names nobody it acts
 * for acts for this seat) — never another seat, nor the store's default
 * one. Another seat is asked of the store itself.
 */
function ownSeatOf(principal: Principal, other: Principal | Author | undefined): Principal {
  if (other === undefined || other === principal) return principal;
  const mine = seatKey(principal);
  const asked = other as Principal;
  if (seatKey(asked) === mine) return asked;
  // The store's default seat, a person nobody named, as a caller asks when it was handed no seat: this one.
  if (asked.kind === "human" && Object.keys(asked).every((key) => key === "kind" || key === "session" || key === "name")) return principal;
  // The seat a bounded view was taken for, said without its bounds: the view's own seat, bounds and all.
  if (isBounded(principal) && !isBounded(asked) && seatKey(asked) === seatKey(seatsOf(principal)[0]!)) return principal;
  if (asked.kind === "agent" && asked.onBehalfOf !== undefined && (asked.onBehalfOf === principal || seatKey(asked.onBehalfOf) === mine)) return asked;
  // An agent acting for nobody named, through this seat's view (a page's own chat), acts for this seat.
  if (asked.kind === "agent" && asked.onBehalfOf === undefined && principal.kind !== "agent" && !isSystem(principal)) return { ...asked, onBehalfOf: principal };
  throw new Error("a seat's view acts and asks only as its own seat: another seat is asked of the store itself");
}

/** A seat bounded by another's sight as well as its own: the deepest of its bounds bounded by `by` too. A seat bounded past `MOST_BOUNDS` deep is bounded by `NO_SEAT`, itself bounded by `by`. */
function boundWithin(seat: Principal, by: Principal): Principal {
  const bounds: Principal[] = [];
  for (let at: Principal | undefined = seat; at !== undefined && at !== null && typeof at === "object"; at = at.boundBy) {
    if (bounds.length >= MOST_BOUNDS) return { ...seat, boundBy: { ...NO_SEAT, boundBy: by } };
    bounds.push(at);
  }
  let made = by;
  for (let at = bounds.length - 1; at >= 0; at -= 1) made = { ...bounds[at]!, boundBy: made };
  return made;
}

/**
 * ANOTHER SEAT'S VIEW, ASKED OF A SEAT'S VIEW: its own seat's as it is, and
 * any other bounded by this seat's sight as well (`Principal.boundBy`), so a
 * view handed on never serves more than the seat it was taken from sees.
 */
/** The records a primitive writes or links. */
const primitiveIds = (one: Primitive): readonly string[] => ("node" in one ? [one.node.id] : "edge" in one ? [one.edge.from, one.edge.to] : [one.id]);

/** A view handed on from a seat's view, as the store's own `seenBy` serves that seat (`FIELD_SIGHT.held`). */
const heldBy = <V extends object>(store: object, view: V, principal: Principal): V => (PUBLISHING.sighted?.has(view) ? view : ((FIELD_SIGHT.held?.(store, view, principal) as V | undefined) ?? view));

function seenWithin(principal: Principal, other: Principal): Principal {
  if (other === principal || seatKey(other) === seatKey(principal)) return other;
  // The host's own seat is no seat's to take: asked of a seat's view, it is that seat's.
  if (isSystem(other)) return principal;
  // An agent naming nobody it acts for acts for this seat, as its acts do (`ownSeatOf`).
  if (other.kind === "agent" && other.onBehalfOf === undefined && principal.kind !== "agent" && !isSystem(principal)) return { ...other, onBehalfOf: principal };
  return boundWithin(other, principal);
}

/**
 * WHAT A SEAT'S VIEW DOES AS THE SEAT, whether it reads the store as it is
 * (`openView`) or is judged (`servedView`): an act, and a question about one,
 * is the seat's own, never the store's default seat nor another named, so
 * one view answers the same before and after it is judged; and what only
 * the host does to the store (`HOST_ONLY`) it does not do at all.
 */
function seatActs(principal: Principal, self: () => object): Partial<Record<PropertyKey, (target: Acts) => unknown>> {
  const as = (other: unknown): Principal => ownSeatOf(principal, other as Principal | undefined);
  const asSeat = (options: { readonly author?: unknown } | undefined) => ({ ...options, author: as(options?.author) });
  const refused = Object.fromEntries([...HOST_ONLY].map((prop) => [prop, () => hostOnly(prop)]));
  const seen = (id: string): boolean => (self() as Viewed).graph.has(id);
  // What an act answers, as this seat is told it: nothing of a field its sight keeps (`FIELD_SIGHT.answer`).
  const told = (target: Acts, answer: unknown, act?: string): unknown => FIELD_SIGHT.answer?.(target, principal, answer, act) ?? answer;
  return {
    ...refused,
    apply: (target) => (call: never, options?: object) => told(target, target.apply(call, asSeat(options) as never)),
    applyAll: (target) => (calls: never, options?: object) => told(target, target.applyAll(calls, asSeat(options) as never)),
    previewAll: (target) => (calls: never, options?: object) => told(target, target.previewAll(calls, asSeat(options) as never)),
    undo: (target) => (batchIds: never, options?: object) => told(target, target.undo(batchIds, asSeat(options) as never)),
    redo: (target) => (undoBatchId: never, options?: object) => told(target, target.redo(undoBatchId, asSeat(options) as never)),
    wouldDo: (target) => (calls: never, author?: Principal) => target.wouldDo(calls, as(author)),
    mayUndo: (target) => (batchIds: never, other?: Principal) => target.mayUndo(batchIds, as(other)),
    mayPropose: (target) => (call: never, other?: Principal) => target.mayPropose(call, as(other)),
    missingFor: (target) => (call: never, other?: Principal) => target.missingFor(call, as(other)),
    permits: (target) => (call: never, other?: Principal) => target.permits(call, as(other)),
    // What the policy says of a seat, record by none: asked of any seat, as the declaration says it.
    permittedMutations: (target) => (other?: Principal) => target.permittedMutations(other ?? principal),
    kindsKeptFrom: (target) => (other?: Principal) => target.kindsKeptFrom(other ?? principal),
    mayAdminister: (target) => (module: never, other?: Principal) => target.mayAdminister(module, other ?? principal),
    resolveRef: (target) => (arg: never, given: never, other?: Principal) => target.resolveRef(arg, given, as(other)),
    sees: (target) => (other: Principal, id: never) => target.sees(as(other), id),
    // Another seat's person, only where this seat is served that record.
    personOf: (target) => (other?: Principal) => {
      const own = other === undefined || other === principal || seatKey(other) === seatKey(principal);
      const person = target.personOf(own ? (other ?? principal) : other);
      return own || typeof person !== "string" || (self() as Viewed).graph.has(person) ? person : undefined;
    },
    // The store this seat's call is judged on, as this seat is served it: never the store itself.
    judgedAs: (target) => (other?: Principal) => {
      const judged = target.judgedAs(as(other));
      return judged === (target as unknown) ? heldBy(target, self(), principal) : seenBy(judged as unknown as Viewed, principal);
    },
    // Rehearsed to say whether the seat's call would be refused, as the store rehearses it.
    wouldApply: (target) => (call: never, author: Principal, land: unknown, seen?: unknown) => {
      if (land !== wouldRefuse) throw new Error("a seat's view rehearses an act only to say whether it would be refused");
      // What the rehearsal made, as this seat is served it.
      const store = (target as unknown as { readonly graph: { has(id: string): boolean } }).graph;
      const sees = (id: string) => (self() as Viewed).graph.has(id) || !store.has(id);
      const told = typeof seen === "function" ? (made: readonly Primitive[]) => (seen as (made: readonly Primitive[]) => void)(made.filter((one) => primitiveIds(one).every(sees))) : undefined;
      return target.wouldApply(call, as(author), land, told);
    },
    // An act asked about through the view runs under its sight, as it would when applied.
    wouldChange: (target) => (call: never, other?: Principal) => target.wouldChange(call, as(other)),
    preview: (target) => (call: never, context?: never, options?: object) => told(target, target.preview(call, context, asSeat(options as { readonly author?: unknown } | undefined)), (call as { readonly name?: string } | undefined)?.name),
    seenBy: (target) => (other: Principal, options?: SeenOptions) => {
      const seat = seenWithin(principal, other);
      return seenBy(target as unknown as Viewed, seat, options);
    },
    seenFor: () => principal,
    // A record by its id, as this seat is served it.
    readNode: () => (id: string) => (self() as Viewed).graph.getNode(id),
    // What the store says of one record, only of a record this seat is served: of any other, what it says of one it does not hold.
    collaborative: (target) => (node: string, field: string) => seen(node) && (target.collaborative as (node: string, field: string) => boolean)(node, field),
    isDeferred: (target) => (id: string, field: string) => seen(id) && (target.isDeferred as (id: string, field: string) => boolean)(id, field),
    deferredFieldsOf: (target) => (id: string) => (seen(id) ? (target.deferredFieldsOf as (id: string) => readonly string[])(id) : []),
    deferredIds: (target) => () => (target.deferredIds as () => readonly string[])().filter(seen),
    // The mark on the ids its own seat mints, and no other seat's.
    seatMarkOf: (target) => (me?: string | Principal) => {
      if (me === undefined) return target.seatMarkOf(me);
      // A seat asked by itself, or as an agent acting for it; by its id, the one the store marks this seat's ids with.
      if (typeof me !== "string") {
        try {
          return target.seatMarkOf(as(me));
        } catch {
          return undefined;
        }
      }
      const mark = target.seatMarkOf(me);
      return mark !== undefined && mark === target.seatMarkOf(principal) ? mark : undefined;
    },
  };
}

/** Each open view, the store it is of, and whether it reads that store as it is now. */
const OPENS = new WeakMap<object, { readonly store: object; readonly asItIs: () => boolean }>();

/** Whether a seat's view reads the store as it is right now — the store itself, or a view nothing is kept from at present — so what it answers is the store's own. */
export function readsAsTheStore(view: object, store: object): boolean {
  if (view === store) return true;
  const open = OPENS.get(view);
  return open !== undefined && open.store === store && open.asItIs();
}

/** The app as a seat is served it, judged: what its sight reaches, and which visitor did what kept to the host and that visitor. */
function servedView<T extends Viewed>(store: T, principal: Principal): T {
  const key = viewKey(principal, "head");
  const views = viewsOf(store);
  const held = views.get(key);
  if (held) return held as T;

  const full = store.graph;
  const logLength = (): number => logLengthOf(store);
  /*
   * WHAT THIS SEAT IS SERVED (FR-55): a record its sight reaches, with any
   * field that names one it may not see cleared — or, when that field is
   * one the record cannot do without, not the record at all.
   */
  const lens = seatLens(store as never, principal);
  /**
   * HOW ONE READING JUDGES: a single record by the lens, which follows the
   * store; a whole graph, a snapshot or a neighborhood by the lens pinned
   * for that one reading, each id and record judged once in it.
   */
  const judging = (seat: SeatLens, ofOneMoment = false) => {
    const served = <N>(node: N | undefined): N | undefined => (node === undefined ? undefined : (seat.served(node as never) as N | undefined));
    const seenNode = (node: { id: string; kind: string } | undefined): boolean => served(node) !== undefined;
    const seenId = (id: string): boolean => seenNode(full.getNode(id) as never);
    const judgeEdge = (edge: GraphEdge): boolean => seenId(edge.from) && seenId(edge.to) && !namesUnseen(edge, seat.sees) && busyLinkShown(edge, logLength(), busyGraphFor(store, principal));
    // Pinned, a link is judged once however often a reading asks for it: no record or link changes under a pin.
    const edgesSeen = ofOneMoment ? new WeakMap<GraphEdge, boolean>() : undefined;
    const seenEdge = (edge: GraphEdge): boolean => {
      if (!edgesSeen) return judgeEdge(edge);
      let seen = edgesSeen.get(edge);
      if (seen === undefined) edgesSeen.set(edge, (seen = judgeEdge(edge)));
      return seen;
    };
    const servedAll = <N>(nodes: readonly N[]): N[] => nodes.flatMap((node) => served(node) ?? []);
    return { served, seenNode, seenId, seenEdge, servedAll };
  };
  const { served, seenId } = judging(lens);
  // Each moment's pinned lens judged through one set of reads, so what one read judged the next does not judge again.
  const judgingOf = new WeakMap<SeatLens, ReturnType<typeof judging>>();
  const pinned = () => {
    const seat = lens.pin?.() ?? lens;
    if (seat === lens) return judging(lens);
    let reads = judgingOf.get(seat);
    if (!reads) judgingOf.set(seat, (reads = judging(seat, true)));
    return reads;
  };
  /** A graph of another moment — an epoch's base, at `seq` — as this seat is served it: its records, as who wrote them then, and its links between them. */
  const servedGraph = (given: GraphSnapshot, seq: number): GraphSnapshot => {
    const writers = writersOf(store.log as never);
    const seat = lens.pin?.() ?? lens;
    // What is kept as Busy, as it read once kept so (`busyBase`).
    const snapshot = busyBase(given, seq, busyFor(store, principal));
    const nodes = snapshot.nodes.flatMap((node) => seat.servedWith(node, (field) => writers.writerAt(node.id, field, seq)) ?? []);
    const kept = new Set(nodes.map((node) => node.id));
    return { nodes, edges: snapshot.edges.filter((edge) => kept.has(edge.from) && kept.has(edge.to) && !namesUnseen(edge, seat.sees)) };
  };
  /**
   * AN EPOCH AS THIS SEAT IS SERVED IT: its base as the seat was served it
   * then, and who made each record (`creators`, which a checkpoint carries
   * so a seat's own records stay its own past a compaction) only for the
   * records in that base — a record the seat is not served is not named in
   * the map either, by its id or by its maker's (FR-55). The store keeps
   * the whole map for its own judgment.
   */
  const servedEpoch = <E extends { readonly seq: number; readonly base: GraphSnapshot; readonly creators?: Readonly<Record<string, string>>; readonly removed?: unknown; readonly writers?: unknown }>(epoch: E): E => {
    // What each record removed behind a checkpoint was, and who wrote what, are the store's own to judge by, never the seat's (FR-199): they name every record.
    // So is the app as readers were served it behind the checkpoint (Roadmap f-publishing-lifecycle): a reader is served it through its own view of that past.
    // And the changes other apps made here (`far`): a far act's door judges by them. A seat's epoch keeps none of those, so it never says it is whole.
    const exported = epochForExport(epoch as unknown as Epoch);
    // What is kept as Busy is the store's and the owner's to read (`Epoch.keptBusy`).
    const { keptBusy: _busy, ...unmarked } = exported;
    const rest = busyExempt(principal) ? exported : unmarked;
    const base = presentBase(servedGraph(epoch.base, epoch.seq), lens);
    if (!epoch.creators) return { ...rest, base } as unknown as E;
    const kept = new Set(base.nodes.map((node) => node.id));
    // A maker bound to a person is that person's record to this seat, as an op's author is (`namedAuthors`), unless the seat is told its account.
    const as = boundAs(store as never, lens);
    // What another visitor made is no seat's to tell apart, but the host's and that visitor's own (`makerIdOf`).
    const mine = visitorMeOf(principal);
    const madeBy = (maker: string): string | undefined => {
      if (!isSystem(principal) && maker.startsWith("visitor~") && maker !== mine) return undefined;
      const bound = as(maker);
      return bound === undefined ? maker : bound.shown ? bound.id : undefined;
    };
    // Nor who made what but itself, to a seat served the app as it is now (`servesPast`): it is told no other account.
    const self = lens.present ? new Set([mine, actingAs(principal).id].filter((one) => one !== undefined)) : undefined;
    const creators = Object.fromEntries(Object.entries(epoch.creators).flatMap(([id, maker]) => (kept.has(id) ? [[id, madeBy(maker)] as const] : [])).filter((entry): entry is readonly [string, string] => entry[1] !== undefined && !namesUnseen(entry[1], lens.sees) && (self === undefined || self.has(entry[1]))));
    return { ...rest, base, creators } as unknown as E;
  };
  /** An epoch as this seat is served it, when there is one. */
  const servedIf = <E extends Parameters<typeof servedEpoch>[0]>(epoch: E | undefined) => epoch && servedEpoch(epoch);
  /*
   * THE LOG, REDACTED RATHER THAN GAPPED (FR-16): every op in its place,
   * and one that touched what this seat may not see withheld — so the log
   * still loads, folds and undoes, and says something happened there.
   */
  // Nothing kept from this seat now: every read is the store's own, as it is for a seat no view is made for.
  // Not while the store keeps a message whose asker is served otherwise than it is kept (`keepsAskersOtherwise`): every record is then served through the lens.
  // Nor a moment of the app at or before a change that kept a record as Busy, to a seat served it as it read once kept so (`busyNode`).
  const open = (): boolean => !hidesFrom(store, principal) && (isSystem(principal) || !keepsAskersOtherwise(store as never)) && busyGraphFor(store, principal) === undefined;
  // With nothing kept from it, a seat is still served which visitor did what as `visitorsApart` says: its log's ops are read through here.
  // And what is kept as Busy as it read once kept so (`busyOp`).
  const apart = (): boolean => !isSystem(principal) && (holdsVisitorKeys(store.log) || busyFor(store, principal) !== undefined);
  // And its checkpoints, once they keep what one visitor made (`makerIdOf`): another seat is served only its own; or once anything is kept as Busy.
  const makersKept = (): boolean => !isSystem(principal) && (keepsVisitorMakers(store.log as never) || busyFor(store, principal) !== undefined);
  // Read here and never handed on as it is: what leaves this view is a copy, or a list of its own.
  const ops = (): readonly Operation[] => (open() ? servedLog(store as never, principal) : namedAuthors(store, lens, servedLog(store as never, principal)));
  const reading = (): LogReading => readingOf(ops(), () => store.log.epochs());

  // What the host keeps beside the graph (`holdFromHost`), as this seat is served it: one for each the graph holds.
  const hostedServed = new WeakMap<HostHeld, HostHeld>();
  const heldServedOf = (hosted: HostHeld | undefined): HostHeld | undefined => {
    if (hosted === undefined) return undefined;
    let out = hostedServed.get(hosted);
    if (out === undefined) {
      // A record, and a kind's records, as this seat is served them; what a window says of a kind, as it says it.
      out = hostHeldRead(hosted, (read, value) => (read === HOST_HELD_READS[0] ? served(value as GraphNodeBase | undefined) : read === HOST_HELD_READS[1] ? pinned().servedAll(value as GraphNodeBase[]) : value));
      hostedServed.set(hosted, out);
    }
    return out;
  };
  const graph = new Proxy(holdingNothing(full), { ...sealed((): object => graph),
    get(_nothing, prop) {
      const target = full;
      // What this seat is served moves with the store as well as the graph (a tick, a reread, a sight opened or closed): a cache keyed on the revision sees both.
      if (prop === "revision") return `${String((target as { readonly revision?: unknown }).revision)}:${String((store as { readonly version?: unknown }).version)}:${open() ? "open" : "kept"}`;
      const refused = notAGraphRead(target, prop);
      if (refused) return refused.value;
      // What the host keeps beside the graph, as this seat is served it; which records were written is the host's to be told.
      if (prop === "heldFromHost") return heldServedOf((target as unknown as Graph<AnySchema>).heldFromHost);
      if (prop === "watchWrites") return graphWrite(prop);
      if (open()) return bound(target, prop);
      // The graph itself, for the reads its reader type leaves out.
      const held = target as unknown as Graph<AnySchema>;
      switch (prop) {
        case "getNode":
          return (id: string) => served(target.getNode(id));
        // Each change heard as this seat is served it.
        case "subscribe":
          return (listener: (diff: GraphDiff) => void) => (target as unknown as { subscribe(listener: (diff: GraphDiff) => void): () => void }).subscribe((diff) => listener(servedDiff(diff)));
        case "has":
          return seenId;
        // A read that takes an id or a link answers as for one nobody holds where the seat may not see it.
        case "linkById":
          return (id: string) => {
            const link = held.linkById(id);
            return link !== undefined && pinned().seenEdge(link) ? link : undefined;
          };
        case "isArchived":
          return (id: string) => seenId(id) && held.isArchived(id);
        case "hasTouched":
          return (id: string) => seenId(id) && held.hasTouched(id);
        case "orderOf":
          return (id: string) => (seenId(id) ? held.orderOf(id) : undefined);
        case "uniqueHolders":
          return (kind: string, field: string, asWritten: boolean, key: string) => new Set([...held.uniqueHolders(kind, field, asWritten, key)].filter(seenId));
        // Whether this seat is told when each record was made and touched (`toldTouches`): what judges an act's condition or a rule for it reads it.
        case "toldTouches":
          return servedTold(store) ?? toldTouches(store as never, principal);
        // Whom a seat is bound to, asked only of the seats this one may be told of (its own; every one is the host's alone), and only a record it is served.
        // Who a seat is said as, only a record this seat is served, or somebody; and never every seat's binding.
        case "personSaidFor":
          return (seat: string) => {
            const id = (target as { personSaidFor?(seat: string): string | undefined }).personSaidFor?.(seat);
            // Only a record this seat is served: an account bound to one it is not, and one bound to nobody, answer alike, so it says nothing of whether another seat is bound.
            return id !== undefined && seenId(id) ? id : undefined;
          };
        case "everBound":
          return undefined;
        case "personBoundTo":
          return (seat: string) => {
            if (!lens.keepsSeat?.(seat)) return undefined;
            const id = (target as { personBoundTo?(seat: string): string | undefined }).personBoundTo?.(seat);
            return id !== undefined && seenId(id) ? id : undefined;
          };
        /*
         * Each read as the graph's own, its arguments handed on — a read that
         * lists records says which (FR-173) — and what comes back served:
         * records as this seat may see them, links between records it sees,
         * and nothing reached from a record it may not.
         */
        case "allNodes":
        case "nodesOfKind":
          return (...args: never[]) => pinned().servedAll((target[prop] as (...args: never[]) => GraphNodeBase[])(...args));
        case "count":
          return (...args: Parameters<typeof target.nodesOfKind>) => pinned().servedAll(target.nodesOfKind(...args)).length;
        case "allEdges":
        case "edgesOfKind":
        case "outEdges":
        case "inEdges":
          return (...args: never[]) => (target[prop] as (...args: never[]) => GraphEdge[])(...args).filter(pinned().seenEdge);
        case "out":
        case "in":
        case "neighbors":
          return (id: string, ...rest: never[]) => {
            const now = pinned();
            return now.seenId(id) ? now.servedAll((target[prop] as (id: string, ...rest: never[]) => GraphNodeBase[])(id, ...rest)) : [];
          };
        case "snapshot":
          return () => {
            const snapshot = target.snapshot();
            const now = pinned();
            return { ...snapshot, nodes: now.servedAll(snapshot.nodes), edges: snapshot.edges.filter(now.seenEdge) };
          };
        case "size": {
          const now = pinned();
          return { nodes: now.servedAll(target.allNodes({ archived: "all" })).length, edges: target.allEdges({ archived: "all" }).filter(now.seenEdge).length };
        }
        default:
          return bound(target, prop);
      }
    },
  });

  SERVED_GRAPHS.add(graph);

  const batches = (): Batch[] => {
    const all = ops();
    return batchesOf(all, undoneIn(all));
  };
  // What its store holds back of its long text reads the same through this view (Graview HQ feature:f-page-keeps-its-copy).
  // Asked at each call, so a function held from before is served as one asked for now.
  const asIs = (): boolean => open() && !apart();
  const log = new Proxy(holdingNothing(store.log), { ...sealed((): object => log),
    get(_nothing, prop) {
      const refused = notALogRead(prop);
      if (refused) return refused.value;
      const target = store.log;
      switch (prop) {
        // A copy of the seat's ops, each read only for what is new as the log grows (`visitorsApart`): what a reader holds stays as it was served.
        case "all":
          return () => (asIs() ? logCopy(target) : [...ops()]);
        case "toJSON":
          return () => (asIs() ? target.toJSON() : [...ops()]);
        // Each epoch's base as this seat is served it, so its log folds from there to what it is served (FR-55).
        // And once they keep what one visitor made, each is served only what it made (`servedEpoch`).
        case "epochs":
          return () => (open() && !makersKept() ? (isSystem(principal) ? [...target.epochs()] : target.epochs().map(epochForExport)) : target.epochs().map(servedEpoch));
        case "lastEpoch":
          return () => (open() && !makersKept() ? (isSystem(principal) ? target.lastEpoch() : asExported(target.lastEpoch())) : servedIf(target.lastEpoch()));
        case "horizonEpoch":
          return () => (open() && !makersKept() ? (isSystem(principal) ? target.horizonEpoch() : asExported(target.horizonEpoch())) : servedIf(target.horizonEpoch()));
        case "live":
          return () => {
            if (asIs()) return target.live();
            const all = ops();
            const undone = undoneIn(all);
            return all.filter((op) => !undone.has(op.id));
          };
        case "get":
          return (id: string) => (asIs() ? target.get(id) : ops().find((op) => op.id === id));
        case "opsInBatch":
          return (batch: string) => (asIs() ? target.opsInBatch(batch) : ops().filter((op) => op.batch === batch));
        case "opsFrom":
          return (seq: number) => (asIs() ? target.opsFrom(seq) : opsFrom(ops(), seq));
        case "batches":
          return () => (asIs() ? target.batches() : batches());
        // The log folded as it is: only while nothing is kept from this seat.
        case "fold":
          return (...args: Parameters<OperationLog["fold"]>) => {
            if (!open()) throw new Error("a seat's view folds its log as it is only where nothing is kept from it");
            return target.fold(...args);
          };
        // And a checkpoint made from it: only while nothing is kept from this seat, nor any checkpoint keeps what one visitor made.
        case "checkpointAt":
          return (...args: Parameters<OperationLog["checkpointAt"]>) => {
            if (!open() || makersKept()) throw new Error("a seat's view makes a checkpoint of its log as it is only where nothing is kept from it");
            const made = target.checkpointAt(...args);
            return isSystem(principal) ? made : (epochForExport(made) as Epoch);
          };
        case "foldThrough":
          return (...args: Parameters<OperationLog["foldThrough"]>) => {
            if (!open() || makersKept()) throw new Error("a seat's view folds its log through checkpoints only where nothing is kept from it");
            return exportedFold(target.foldThrough(...args), principal);
          };
        default:
          return bound(target, prop);
      }
    },
  });

  /** Ops the store was told, as this seat is served each one: its own at the same place. */
  const servedOps = (told: readonly Operation[]): readonly Operation[] => {
    if (told.length === 0 || (open() && !apart())) return told;
    const all = ops();
    const first = all[0]?.seq ?? 0;
    return told.flatMap((op) => {
      const at = all[op.seq - first];
      const served = at?.seq === op.seq && at.id === op.id ? at : all.find((one) => one.seq === op.seq && one.id === op.id);
      return served ? [served] : [];
    });
  };
  /*
   * AND EACH CHANGE AS THIS SEAT IS SERVED IT: a record it may not see is
   * neither added, changed, removed nor touched in what it is told, a record
   * coming into its sight is added and one leaving it removed, and each
   * record is told as it is served, its fields with it.
   */
  // Judged once a change however many subscribers are told it.
  const diffsServed = new WeakMap<GraphDiff, GraphDiff>();
  const servedDiff = (diff: GraphDiff): GraphDiff => {
    if (open()) return diff;
    const kept = diffsServed.get(diff);
    if (kept) return kept;
    const judged = judgedDiff(diff);
    diffsServed.set(diff, judged);
    return judged;
  };
  const judgedDiff = (diff: GraphDiff): GraphDiff => {
    const addedNodes = diff.addedNodes.flatMap((node) => served(node) ?? []);
    const removedNodes = diff.removedNodes.flatMap((node) => served(node) ?? []);
    const changedNodes: NodeChange[] = [];
    for (const change of diff.changedNodes) {
      const before = served(change.before);
      const after = served(change.after);
      if (before && after) {
        const fields = change.fields.filter((field) => JSON.stringify((before as Record<string, unknown>)[field]) !== JSON.stringify((after as Record<string, unknown>)[field]));
        if (fields.length > 0) changedNodes.push({ before, after, fields });
      } else if (after) addedNodes.push(after);
      else if (before) removedNodes.push(before);
    }
    const told = new Set([...addedNodes, ...removedNodes, ...changedNodes.map((change) => change.after)].map((node) => node.id));
    const edge = (one: GraphEdge) => (told.has(one.from) || seenId(one.from)) && (told.has(one.to) || seenId(one.to)) && !namesUnseen(one, lens.sees);
    return { addedNodes, removedNodes, changedNodes, addedEdges: diff.addedEdges.filter(edge), removedEdges: diff.removedEdges.filter(edge), touched: diff.touched.filter((id) => told.has(id) || seenId(id)) };
  };
  // A subscriber of this view is told each change, and its ops, as this seat is served them; what the store's own adapter saves (`touched`) is the host's alone.
  const subscribe = (listener: (diff: never, ops: readonly Operation[], touched?: unknown) => void): (() => void) =>
    store.subscribe(((diff: GraphDiff, told: readonly Operation[], touched?: unknown) => (open() ? listener(diff as never, servedOps(told), touched) : listener(servedDiff(diff) as never, servedOps(told)))) as never);

  const acting = seatActs(principal, () => view);
  const settings = new WeakMap<object, unknown>();
  const view: T = new Proxy(holdingNothing(store), { ...sealed((): object => view),
    get(_nothing, prop) {
      const target = store;
      const act = Object.hasOwn(acting, prop) ? acting[prop] : undefined;
      if (act) return act(target as unknown as Acts);
      if (!viewReads(acting, prop)) return undefined;
      if (SETTINGS.has(prop) || prop === "constructor") return settingOf(target, prop, settings);
      if (prop !== "seenFor" && prop !== "seenBy" && prop !== "graph" && prop !== "log" && prop !== "subscribe" && prop !== "batches" && open() && !(prop === "checkpoint" && (apart() || makersKept()))) return bound(target, prop);
      switch (prop) {
        case "graph":
          return graph;
        case "log":
          return log;
        case "snapshot":
          // The graph's own, as this seat is served it: the proxy hands a function that needs no `this`.
          return (graph as unknown as { snapshot(): unknown }).snapshot;
        case "batches":
          return () => (asIs() ? (target as unknown as { batches(): Batch[] }).batches() : batches());
        case "subscribe":
          return subscribe;
        // Judged over what this seat sees, so the sentence never names a change it may not (FR-16).
        case "canUndo":
          return (batchIds: string | readonly string[]) => {
            const ids = typeof batchIds === "string" ? [batchIds] : batchIds;
            const check = checkUndo(reading(), ids, (store as { undoChecking?(): UndoCheckOptions }).undoChecking?.());
            // A seat served the app as it is now is answered in the store's fixed sentences (`mayUndo`), which say nothing of what came since.
            const may = (target as { mayUndo?(ids: readonly string[], principal: Principal): { readonly ok: boolean; readonly check?: UndoCheck; readonly refusal?: { readonly message: string } } }).mayUndo;
            if (check.ok || servesPast(principal) || isSystem(principal) || !may) return check;
            const told = may.call(target, ids, principal);
            if (told.check && !told.check.ok) return told.check;
            return { ok: false, ops: [], blockedBy: [], includeBatches: [], reason: "forbidden", code: "unseen", message: told.refusal?.message ?? NO_LONGER } as UndoCheck;
          };
        /*
         * JUDGED OVER WHAT THIS SEAT SEES, its lines and its facts with it,
         * as a page served only what its seat sees judges (FR-55): over the
         * whole graph, a rule that counts what the seat may not see is
         * broken, and says "3 proposed", to a seat that sees one. A record it
         * may not see never makes, mends or words one of its problems.
         */
        case "violations":
          return (context?: never) => target.violations(context as never, graph as never).filter((violation) => violationShown(lens, (id) => full.has(id), violation) && (!judgedOnTouches(violation) || toldTouches(store as never, principal)));
        // What no longer fits, about records this seat is served and naming none it may not see (FR-55).
        case "findings":
          return () =>
            target.findings().filter((finding) => {
              // Who is bound to whom is the host's alone, which binds people (Roadmap f-invite-binds-existing-person).
              if ((finding as { readonly code?: string }).code === "person-seat-shared") return false;
              // Which records share a value their kind holds unique is the host's to say, as it says every finding of the whole app.
              if ((finding as { readonly code?: string }).code === "unique-shared") return false;
              const ids = finding.id.includes("->") ? finding.id.split("->").map((end, at) => (at === 0 ? end.slice(end.indexOf(":") + 1) : end)) : [finding.id];
              return ids.every((id) => !full.has(id) || seenId(id)) && !namesUnseen(finding, lens.sees);
            });
        case "seenBy":
          return (other: Principal, options?: SeenOptions) => seenBy(target, other, options);
        // Where what this seat is served ends: the store's own (`servedSeq`) — its head, or a past's seq; never set through the view.
        case "servedSeq":
          return (target as unknown as { servedSeq: number }).servedSeq;
        // A checkpoint taken through the seat's view is the one it is served.
        case "checkpoint":
          return (options?: never) => servedIf(target.checkpoint(options));
        default:
          return bound(target, prop);
      }
    },
  });
  keepSeat(views, key, view);
  heldBackAlias(view, store);
  markSeat(view, store, principal);
  TELLS.set(view, { ops: servedOps, diff: servedDiff, open });
  return view;
}

// What the reader's view borrows of this module (`@graview/core/publishing`), lent rather than imported.
PUBLISHING.kit = { seatView: seatView as never, viewsOf, viewKey, keepSeat, diff: diffSnapshots as never, reads: readsPublished, acts: seatActs as never };
