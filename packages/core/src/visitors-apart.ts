/**
 * WHICH VISITOR DID WHAT IS THE HOST'S AND THAT VISITOR'S. The key a host
 * names a signed-out visitor by (`Principal.visitorKey`) is kept on the
 * ops that visitor made: on an op's author, and as an advisory vote's
 * `voter`. Both are served only to the host's own seat (the system) and to
 * that same visitor. Anybody else is served an author without the key, and
 * a vote under a name of its own for that voter (`voterApart`), so votes
 * are still counted one a voter, alike on the live wire, through a seat's
 * view (`seenBy`) and in the archive (`archivedSeenBy`).
 *
 * WHY ONE NAME FOR A VOTER, NOT ONE A SEAT OR AN APP: the live wire, a
 * seat's view and the archive count the same votes, so each must name a
 * voter the same, and a key that does not change is what a tally counts
 * by. A host keeps one app's visitors apart from another's where it mints
 * the key (`visitorKeyOf`'s `scope`, the app's address): that is the one
 * place that knows which app it is.
 */
import { advisoryVoterOf } from "./mutations/vote-suggestion.js";
import type { Author, Operation } from "./ops/types.js";
import type { Graph } from "./graph/graph.js";
import type { Primitive } from "./graph/primitives.js";
import type { AnySchema } from "./schema/schema.js";
import { anyInChain, askersServed, chainMade, isSystem, servedAsker, visitorAskerOf } from "./permissions/policy.js";
import type { Principal } from "./permissions/types.js";
import { MESSAGE_KIND } from "./rooms/shape.js";
import { sha256Hex } from "./sha256.js";

/** The names already worked out, so a long log hashes each voter once. */
const NAMES = new Map<string, string>();
/** The most names kept at once: past it, they are worked out anew. */
const MOST_NAMES = 4096;

/** The name an advisory vote's voter is served under to anybody but that voter and the host: the same for the same voter, everywhere. */
export function voterApart(voter: string): string {
  let name = NAMES.get(voter);
  if (name === undefined) {
    if (NAMES.size >= MOST_NAMES) NAMES.clear();
    name = `voter~${sha256Hex(`graview:voter\u0000${voter}`).slice(0, 24)}`;
    NAMES.set(voter, name);
  }
  return name;
}

/**
 * WHERE IN ONE LIST OF OPS A VISITOR IS NAMED BY THE HOST'S KEY: the place
 * of each op whose author or vote carries it, oldest first, read as far as
 * `read` and only what is new after. A list grows in place (the log's own
 * does), so what one reading found stands while its last op is where it was.
 */
interface Keyed {
  read: number;
  last: Operation | undefined;
  readonly at: number[];
}
const KEYED = new WeakMap<readonly Operation[], Keyed>();

/** What one seat was served of one list of ops, kept while the list grows only at its end. */
interface Kept {
  /** The places of the list read, and the op last of them. */
  length: number;
  last: Operation | undefined;
  /** The list as it was handed, while nothing in it is served otherwise; else a copy of its own, grown as the list grows. */
  ops: readonly Operation[];
  /** Which reading of the places this seat was served from: a list read again is served again. */
  readonly keyed: Keyed;
}
const SERVED = new WeakMap<readonly Operation[], Map<string, Kept>>();
/** The most seats one list keeps what it served at once, as the store keeps its visitors' seats: past it, served anew. */
const MOST_SEATS = 128;

/** A voter's name as `voterApart` makes it: already a name of its own, served as it is. */
const NAMED = /^voter~[0-9a-f]{24}$/;
/** The voter an op names by the host's key, if any. */
const keyedVoter = (op: Operation): string | undefined => {
  const voter = op.vote?.voter;
  return voter === undefined || NAMED.test(voter) ? undefined : voter;
};

/** Whether an author, or whom it acts for, carries the key its host names a visitor by. */
export const holdsVisitorKey = (author: Author): boolean => anyInChain(author as Principal, (one) => one.visitorKey !== undefined);
const keyed = holdsVisitorKey;

/** Who an author is, without the key its host names a signed-out visitor by. */
export function withoutVisitorKey<A extends Author>(author: A): A {
  return chainMade(author, (one, person) => {
    const { visitorKey: _key, ...rest } = one as Author & { readonly visitorKey?: string };
    return (person === rest.onBehalfOf ? rest : { ...rest, onBehalfOf: person }) as A;
  }) as A;
}

/** A record a primitive adds or takes away, as it is served: a message's asker as `servedAsker` says. */
const primitiveServed = (primitive: Primitive): Primitive => {
  if ((primitive.op !== "add-node" && primitive.op !== "remove-node") || primitive.node.kind !== MESSAGE_KIND) return primitive;
  const node = askersServed(primitive.node);
  return node === primitive.node ? primitive : { ...primitive, node };
};

/** A list of primitives as it is served: the same list where nothing in it moves. */
function primitivesServed(primitives: readonly Primitive[]): readonly Primitive[] {
  let out: Primitive[] | undefined;
  for (let at = 0; at < primitives.length; at++) {
    const served = primitiveServed(primitives[at]!);
    if (served === primitives[at]) continue;
    out ??= primitives.slice();
    out[at] = served;
  }
  return out ?? primitives;
}

/** An op as it is served, a message it adds or takes away with its asker as `servedAsker` says: the same op where nothing moves. */
function askersServedIn(op: Operation): Operation {
  const primitives = primitivesServed(op.primitives);
  const inverse = op.inverse && primitivesServed(op.inverse);
  return primitives === op.primitives && inverse === op.inverse ? op : { ...op, primitives, ...(inverse ? { inverse } : {}) };
}

/** Whether an op adds or takes away a message whose asker is served otherwise than it is kept. */
const keepsAskerOtherwise = (op: Operation): boolean => askersServedIn(op) !== op;

/**
 * THE OPS AS ONE SEAT IS SERVED THEM, WHICH VISITOR DID WHAT KEPT TO THE
 * HOST AND THAT VISITOR: an op's author as kept for the host's own seat
 * and the same visitor, and without the key to anybody else; an advisory
 * vote's voter as kept for the host and that voter, and as `voterApart`
 * names it to anybody else; a message an op adds or takes away with its
 * asker as `servedAsker` says, to every seat. The same list when nothing in
 * it changes, and the same answer for the same list and seat while the list
 * stands; as the list grows at its end (the log's own does), only what is
 * new is read, and the seat's answer grows with it.
 */
export function visitorsApart(principal: Principal, ops: readonly Operation[]): readonly Operation[] {
  if (isSystem(principal)) return ops;
  const keyed = keyedIn(ops);
  const me = visitorAskerOf(principal);
  const mine = advisoryVoterOf(principal);
  const key = visitorsApartKeyOf(principal);
  let seats = SERVED.get(ops);
  if (!seats) SERVED.set(ops, (seats = new Map()));
  let held = seats.get(key);
  // Grown only at its end since this seat was served it, and read from the same places: only what is new is served.
  if (held && !(held.keyed === keyed && held.length <= ops.length && (held.length === 0 || ops[held.length - 1] === held.last))) held = undefined;
  if (held && held.length === ops.length) return held.ops;
  if (!held && seats.size >= MOST_SEATS) seats.clear();
  const from = held?.length ?? 0;
  let out: Operation[] | undefined = held && held.ops !== ops ? (held.ops as Operation[]) : undefined;
  if (out) for (let at = from; at < ops.length; at++) out.push(ops[at]!);
  // Only the places that name a visitor, and of those only the ones new to this seat, are served otherwise.
  let first = keyed.at.length;
  while (first > 0 && keyed.at[first - 1]! >= from) first--;
  for (let index = first; index < keyed.at.length; index++) {
    const at = keyed.at[index]!;
    const op = ops[at]!;
    const served = apartFor(op, me, mine);
    if (served === op) continue;
    out ??= ops.slice();
    out[at] = served;
  }
  const served = out ?? ops;
  if (held) {
    held.length = ops.length;
    held.last = ops.at(-1);
    held.ops = served;
  } else seats.set(key, { length: ops.length, last: ops.at(-1), ops: served, keyed });
  return served;
}

/**
 * WHICH SEATS `visitorsApart` SERVES ALIKE (HQ feature:f-core-exports-visitor-key-helpers):
 * two seats with the same key are served the same ops, and two with
 * different keys may not be. Made of the visitor (`visitorAskerOf`) and the
 * advisory voter's name (`voterApart` of `advisoryVoterOf`), so a host keys
 * what it keeps of a seat's answer by it without holding the key it named
 * the visitor by: nothing in it is the host's key, and it is safe to log.
 */
export function visitorsApartKeyOf(principal: Principal): string {
  if (isSystem(principal)) return "system";
  const voter = advisoryVoterOf(principal);
  return `${visitorAskerOf(principal) ?? ""}\u0000${voter === undefined ? "" : voterApart(voter)}`;
}

/** One op as a seat that is visitor `me` and voter `mine` is served it. */
function apartFor(op: Operation, me: string | undefined, mine: string | undefined): Operation {
  let served = askersServedIn(op);
  if (keyed(op.author)) {
    const visitor = visitorAskerOf(op.author as Principal);
    if (visitor === undefined || visitor !== me) served = { ...served, author: withoutVisitorKey(op.author) };
  }
  const voter = keyedVoter(op);
  if (voter !== undefined && voter !== mine) served = { ...served, vote: { ...op.vote!, voter: voterApart(voter) } };
  return served;
}

/** The places in a list of ops that name a visitor by the host's key, or a message whose asker is served otherwise (`servedAsker`), read only for what is new to it; a list cut back is read again. */
function keyedIn(ops: readonly Operation[]): Keyed {
  let found = KEYED.get(ops);
  if (found && (found.read > ops.length || (found.read > 0 && ops[found.read - 1] !== found.last))) found = undefined;
  if (!found) KEYED.set(ops, (found = { read: 0, last: undefined, at: [] }));
  for (let at = found.read; at < ops.length; at++) {
    const op = ops[at]!;
    if (keyedVoter(op) !== undefined || keyed(op.author) || keepsAskerOtherwise(op)) found.at.push(at);
  }
  found.read = ops.length;
  found.last = ops.at(-1);
  return found;
}

/** How far each log was read for a visitor's key (the next seq to read, and the op before it), and whether one was found. */
const READ = new WeakMap<object, { next: number; last: Operation | undefined; held: boolean }>();

/** The log as `holdsVisitorKeys` reads it, a store's own `log` among them: only what is new since it last did. */
export interface VisitorKeyLog {
  readonly length: number;
  readonly horizon: number;
  opsFrom(seq: number): readonly Operation[];
}

/** Whether a log holds an op that names a visitor by the host's key (an author's `visitorKey`, a vote's `voter`), or keeps a message's asker in a form served otherwise (`servedAsker`): read once, and only what is new after. */
export function holdsVisitorKeys(log: VisitorKeyLog): boolean {
  let kept = READ.get(log);
  // A log cut back, or cut back and grown again, is read again from where it begins.
  if (kept && (kept.next > log.length || (kept.next > log.horizon && log.opsFrom(kept.next - 1)[0] !== kept.last))) kept = undefined;
  if (!kept) READ.set(log, (kept = { next: log.horizon, last: undefined, held: false }));
  if (kept.held) return true;
  const fresh = log.opsFrom(Math.max(kept.next, log.horizon));
  for (const op of fresh) {
    kept.next = op.seq + 1;
    kept.last = op;
    if (keyedVoter(op) !== undefined || keyed(op.author) || keepsAskerOtherwise(op)) return (kept.held = true);
  }
  return false;
}

/** Whether each checkpoint keeps a record a visitor made (`makerIdOf`), read once. */
const MADE = new WeakMap<object, boolean>();

/** Whether a message is kept with its asker in a form served otherwise (`servedAsker`). */
const keptOtherwise = (node: { readonly kind?: unknown; readonly asker?: unknown }): boolean => node.kind === MESSAGE_KIND && servedAsker(node.asker) !== node.asker;

/** Whether each checkpoint's base keeps a message served otherwise, read once. */
const BASES = new WeakMap<object, boolean>();
/** What a store was last read as: when, and whether it kept a message served otherwise. */
const GRAPHS = new WeakMap<object, { readonly at: string; readonly held: boolean }>();
/** How far each log was read for a message served otherwise (the next seq to read, and the op before it), and whether one was found. */
const ASKED = new WeakMap<object, { next: number; last: Operation | undefined; held: boolean }>();

/** Whether a log holds an op that adds or takes away a message served otherwise: read once, and only what is new after. */
function logKeepsAskersOtherwise(log: VisitorKeyLog): boolean {
  let kept = ASKED.get(log);
  if (kept && (kept.next > log.length || (kept.next > log.horizon && log.opsFrom(kept.next - 1)[0] !== kept.last))) kept = undefined;
  if (!kept) ASKED.set(log, (kept = { next: log.horizon, last: undefined, held: false }));
  if (kept.held) return true;
  for (const op of log.opsFrom(Math.max(kept.next, log.horizon))) {
    kept.next = op.seq + 1;
    kept.last = op;
    if (keepsAskerOtherwise(op)) return (kept.held = true);
  }
  return false;
}

/**
 * WHETHER A STORE KEEPS A MESSAGE WHOSE ASKER IS SERVED OTHERWISE THAN IT IS
 * KEPT (`servedAsker`): in its graph as it stands, in a checkpoint's base, or
 * in its log. A seat is then served the store through its view, never the
 * store's own reads, though nothing else is kept from it. Read again only
 * once the store moves.
 */
export function keepsAskersOtherwise(store: { readonly graph: unknown; readonly log: unknown; readonly version?: unknown }): boolean {
  const log = store.log as VisitorKeyLog & { epochs?(): readonly { readonly base?: { readonly nodes: readonly { readonly kind?: unknown; readonly asker?: unknown }[] } }[] };
  const graph = store.graph as Graph<AnySchema>;
  const at = `${String(store.version)}:${String(graph.revision)}:${log.length}:${log.horizon}`;
  const read = GRAPHS.get(store as object);
  if (read?.at === at) return read.held;
  const basesHold = (): boolean =>
    (log.epochs?.() ?? []).some((epoch) => {
      let held = BASES.get(epoch);
      if (held === undefined) BASES.set(epoch, (held = (epoch.base?.nodes ?? []).some(keptOtherwise)));
      return held;
    });
  const held = (graph.nodesOfKind(MESSAGE_KIND as never) as readonly { readonly kind?: unknown; readonly asker?: unknown }[]).some(keptOtherwise) || basesHold() || logKeepsAskersOtherwise(log);
  GRAPHS.set(store as object, { at, held });
  return held;
}

/**
 * Whether a log's checkpoints keep who made a record as one visitor
 * (`Epoch.creators`, `makerIdOf`): a seat is served those only for what it
 * made itself, so its view is judged though no op left names the visitor.
 */
export function keepsVisitorMakers(log: { epochs?(): readonly { readonly creators?: Readonly<Record<string, string>> }[] }): boolean {
  for (const epoch of log.epochs?.() ?? []) {
    let held = MADE.get(epoch);
    if (held === undefined) MADE.set(epoch, (held = Object.values(epoch.creators ?? {}).some((maker) => maker.startsWith("visitor~"))));
    if (held) return true;
  }
  return false;
}
