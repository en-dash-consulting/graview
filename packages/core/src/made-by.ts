import { authorKindOf, type Author, type Operation } from "./ops/types.js";
import { isWithheld } from "./ops/withheld.js";
import { actingAs, isSharedSeat, isSystem, makerIdOf, personOf, profileOf, visitorMeOf } from "./permissions/policy.js";
import { recordsOf, scopedSight, sightReaches, type RecordedLog } from "./permissions/sight.js";
import type { Policy, Principal } from "./permissions/types.js";

/**
 * WHO MADE A RECORD, AS A VIEW IS TOLD IT (Graview HQ
 * feature:f-views-know-who-made-a-record). Beside a record's fields a view
 * is handed two values the framework works out:
 *
 *   - `$mine: true` where the viewer made the record — by the judgment the
 *     `own` sight shows a seat its records by (`recordsOf`'s `creatorOf`).
 *     It only ever says "you": it is left off every other record, so it
 *     says nothing of who else made one. On a seat every signed-out
 *     visitor shares, what the one visitor its host names made.
 *   - `$by: { name }` where the seat may be told who made it, as Activity
 *     tells it: the change that made the record, as the seat's log serves
 *     it (`logSeenBy`, then `namedAuthors`). One withheld from the seat, or
 *     one whose author it is told only as somebody, hands no `$by`; nor
 *     does a record the app made itself (a rule, the system), nor one whose
 *     making the log no longer holds. Only a name, and never one that is an
 *     id or an email address. Only to a seat that sees every record of the
 *     record's kind: one shown records as its own is told no other maker.
 *
 * A seat every signed-out visitor shares that names no visitor is handed
 * no `$mine`, though a sight may show it what its shared id made. On a page whose host withheld
 * the change that made one of the seat's own records, the page cannot say
 * it is theirs, and hands no `$mine` there.
 */
export interface MadeBy {
  readonly $mine?: true;
  readonly $by?: { readonly name: string };
}

/** What `madeByFor` reads of a store: its log, and the store as one seat is served it. */
export interface MadeByStore {
  readonly log: RecordedLog;
  /** Moves with every change to the store: what a seat's log was read at. */
  readonly version?: number;
  readonly policy?: Policy;
  readonly modules?: { readonly disabledKinds?: ReadonlySet<string> };
  seenBy(principal: Principal): { readonly log: { all(): readonly Operation[] } };
}

/** The served op that made each record, by id, for one seat's log as the store stood when it was read. */
const MADE = new WeakMap<object, { readonly at: string; readonly policy: unknown; readonly byId: ReadonlyMap<string, Operation> }>();

/**
 * The first op of a log that added each record, by an author with an id:
 * putting one back by an undo is not a new maker, as `recordsOf` reads it.
 * Read again whenever the store or its policy moves, and kept while neither
 * does: a seat's log is copied each time it is asked for.
 */
function madeIn(log: { all(): readonly Operation[] }, at: string, policy: unknown): ReadonlyMap<string, Operation> {
  const held = MADE.get(log);
  // A policy changed serves the seat another log, though no op was added.
  if (held && held.at === at && held.policy === policy) return held.byId;
  const byId = new Map<string, Operation>();
  for (const op of log.all()) {
    if (op.undoes !== undefined || actingAs(op.author as Principal).id === undefined) continue;
    for (const primitive of op.primitives) if (primitive.op === "add-node" && !byId.has(primitive.node.id)) byId.set(primitive.node.id, op);
  }
  MADE.set(log, { at, policy, byId });
  return byId;
}

/** Who said as somebody this seat may not be told of (`namedAuthors`): no name to hand on. */
const SOMEBODY = new Set(["someone", "withheld"]);

/** An email address, which a view is never handed as a name: an "@" between two letters that are neither a space nor an "@", read in one pass. */
const EMAIL = /[^\s@]@[^\s@]/;

/** The name of who made a record, as the seat is told its maker, or none a view may be handed. */
function makerName(author: Author): string | undefined {
  const person = personOf(author as Principal);
  if (!person) return undefined;
  const kind = authorKindOf(person);
  // The app itself — a rule, the system, a sync — is nobody a view says "sent by".
  if (kind !== "human" && kind !== "visitor" && kind !== "agent") return undefined;
  if (person.id !== undefined && SOMEBODY.has(person.id)) return undefined;
  const name = (profileOf(person)?.name ?? person.name)?.trim();
  if (!name || name === person.id || name === actingAs(person as Principal).id || EMAIL.test(name)) return undefined;
  return name;
}

/**
 * Whether a seat sees every record of a kind: by a sight that is not only
 * its own (`own`, `via`) nor only some by what they hold, as
 * `seesEveryRecord` judges a kind, with the kind's module on.
 */
function seesKindWhole(store: MadeByStore, principal: Principal, kind: string): boolean {
  if (isSystem(principal)) return true;
  if (store.modules?.disabledKinds?.has(kind)) return false;
  const sights = store.policy?.sees ?? [];
  if (sights.length === 0) return true;
  const acting = actingAs(principal);
  return sights.some((sight) => sight.kinds.includes(kind) && sightReaches(store.policy, sight, acting, kind) && !sight.own && !sight.via && !scopedSight(sight));
}

/**
 * WHAT A VIEW IS TOLD OF WHO MADE EACH RECORD, for one seat (`MadeBy`):
 * read once for a hand-out, then asked of each record handed.
 */
export function madeByFor(store: MadeByStore, principal: Principal): (node: { readonly id: string; readonly kind: string }) => MadeBy {
  // The host's own seat made nothing of its own; on a seat no one person holds, the one visitor its host names made what they made (`makerIdOf`).
  const me = isSystem(principal) ? undefined : principal.shared || isSharedSeat(principal) ? visitorMeOf(principal) : makerIdOf(principal);
  const records = recordsOf(store.log);
  /*
   * A MAKER ONLY WHERE THE SEAT SEES EVERY RECORD OF THE KIND: one shown
   * records only as its own (`own`, `via`) or by what they hold is told
   * nobody else's name, though its Activity may name the author of a change
   * to a record joined to its own — as it is told no record's `createdBy`.
   */
  const wholly = new Map<string, boolean>();
  const whole = (kind: string) => {
    let all = wholly.get(kind);
    if (all === undefined) wholly.set(kind, (all = seesKindWhole(store, principal, kind)));
    return all;
  };
  let made: ReadonlyMap<string, Operation> | undefined;
  return (node) => {
    const mine = me !== undefined && records.creatorOf(node.id) === me;
    let name: string | undefined;
    if (whole(node.kind)) {
      made ??= madeIn(store.seenBy(principal).log, `${store.version ?? ""}:${store.log.length ?? store.log.all().length}`, store.policy);
      const op = made.get(node.id);
      name = op && !isWithheld(op) ? makerName(op.author) : undefined;
    }
    return { ...(mine ? { $mine: true as const } : {}), ...(name !== undefined ? { $by: { name } } : {}) };
  };
}
