import type { AnyMutationDefinition } from "../mutations/types.js";
import { VISITOR_SEAT } from "../visitor-seat.js";
import type { AnySchema } from "../schema/schema.js";
import { humanizeField, withArticle } from "../schema/define-node.js";
import { listed } from "../capital.js";
import type { Author, Operation, SeatProfile } from "../ops/types.js";
import type { Grant, HeldIn, Policy, Principal, Refusal } from "./types.js";
import { personSeatOf } from "../graph/archived.js";
import { sha256Hex } from "../sha256.js";

const matches = (allowed: readonly string[] | "*", value: string): boolean =>
  allowed === "*" || allowed.includes(value);

/**
 * WHETHER A GRANT GIVES AN ACT BY NAME: its `mutations` name it or say
 * `"*"` (or its `propose`, asked as `mutations`), and its `except` does
 * not name it (Graview HQ feature:f-grants-can-deny). An `except` said as
 * anything but a list of names takes every act out of the grant: what
 * cannot be read gives nothing.
 */
export function grantNames(grant: Pick<Grant, "mutations" | "except">, mutation: string): boolean {
  return matches(grant.mutations, mutation) && !excepts(grant, mutation);
}

/** Whether a grant takes this act out of what it gives (`Grant.except`): named there, or an `except` said as anything but a list of names, which takes out every act. */
const excepts = (grant: Pick<Grant, "except">, mutation: string): boolean => {
  const except = (grant as { readonly except?: unknown }).except;
  return except !== undefined && (!Array.isArray(except) || except.includes(mutation));
};

/** Whether a grant excepts any act (`Grant.except`): said at all, even as an empty list or as anything but one, it is no grant of every act. */
export const exceptsAny = (grant: Pick<Grant, "except">): boolean => (grant as { readonly except?: unknown }).except !== undefined;

/**
 * WHETHER A GRANT GIVES EVERY ACT ON EVERY RECORD: `mutations: "*"`, every
 * kind, no act excepted, and held to nothing — no `self`, `ownEnd` or
 * `heldIn`. What a store asks before it treats a role as one that may do
 * anything (taking back a change no act made, keeping the declaration).
 */
export const grantsEverything = (grant: Grant): boolean =>
  grant.mutations === "*" && !exceptsAny(grant) && (grant.kinds === undefined || grant.kinds === "*") && !grant.self && !grant.ownEnd && grant.heldIn === undefined;

/**
 * THE SEAT A POLICY JUDGES, delegation read through (FR-06). An agent acting
 * for a person may do what BOTH may: its roles are the intersection of its
 * own and theirs (an agent that declared none takes the person's), and a
 * `self` grant — "you, on yours" — is about the person, not the agent. A
 * chain of agents, each acting for the next, is read to its end: its roles
 * are what every seat in it holds, and its id the person's at the end. A
 * chain deeper than `MOST_AGENTS` holds no role. A principal acting for
 * nobody is judged as itself.
 */
export function actingAs(principal: Principal): Principal {
  // Roles are a list of names, or none: a seat that says them any other way holds none.
  if (!principal.onBehalfOf) return principal.roles === undefined || Array.isArray(principal.roles) ? principal : { ...principal, roles: [] };
  const seats = chainOf(principal);
  if (!seats) return { ...principal, roles: [] };
  const person = seats[seats.length - 1]!;
  // Roles are a list of names on every side, or none: the person's, narrowed by each agent's own that declared any.
  let roles: readonly string[] = Array.isArray(person.roles) ? person.roles : [];
  for (let at = seats.length - 2; at >= 0; at -= 1) {
    const own = seats[at]!.roles;
    if (own === undefined) continue;
    roles = Array.isArray(own) ? roles.filter((role) => own.includes(role)) : [];
  }
  return { ...principal, ...(person.id !== undefined ? { id: person.id } : {}), roles: [...roles] };
}

/** The person a seat acts as: itself, or the seat at the end of the chain of agents it acts for; undefined past `MOST_AGENTS`. */
export const personOf = (principal: Principal): Principal | undefined => (actsAlone(principal) ? principal : chainOf(principal)?.at(-1));

/** A seat that acts for nobody: read without walking. */
const actsAlone = (principal: Principal): boolean => typeof principal === "object" && principal !== null && (typeof principal.onBehalfOf !== "object" || principal.onBehalfOf === null);

/** The most seats a chain of agents is read through, the seat itself and those it acts for together: one deeper is read as one that came by the link (`anyInChain`) and holds no role (`actingAs`). */
export const MOST_AGENTS = 16;

/**
 * A SEAT AND EVERYBODY IT ACTS FOR, each in turn to the end of the chain:
 * the seat alone where it acts for nobody. Undefined for a chain deeper
 * than `MOST_AGENTS` (or one that comes back to a seat in it), which every
 * check reads as the least it could be. `onBehalfOf: null` acts for nobody.
 */
export function chainOf(principal: Principal): readonly Principal[] | undefined {
  const down = seatsDown(principal);
  return down.deeper ? undefined : down.seats;
}

/** The one walk down a chain of agents: the first `MOST_AGENTS` seats, and whether it goes deeper (or comes back to a seat in it). */
function seatsDown(principal: Principal): { readonly seats: readonly Principal[]; readonly deeper: boolean } {
  const seats: Principal[] = [];
  // A seat is an object: anything else down the chain (`null`, `false`, a string) acts for nobody.
  for (let at: Principal | undefined | null = principal; typeof at === "object" && at !== null; at = at.onBehalfOf as Principal | undefined | null) {
    if (seats.length >= MOST_AGENTS) return { seats, deeper: true };
    seats.push(at);
  }
  return { seats, deeper: false };
}

/**
 * A CHAIN OF AGENTS MADE AGAIN, seat by seat from its end up: `each` is
 * handed a seat and what it acts for, made again already (the seat's own
 * `onBehalfOf` at the end: null, else absent). A chain deeper than
 * `MOST_AGENTS` is made again as far as it is read and ends in a seat
 * like `NO_SEAT` (as `each` makes it), so what is made is still too deep, and every check
 * reads it as the least it could be.
 */
export function chainMade<A extends { readonly onBehalfOf?: unknown }>(author: A, each: (seat: A, below: A | null | undefined) => A): A {
  const { seats, deeper } = seatsDown(author as unknown as Principal);
  // At the end, what the person acts for as it is said: null kept, anything else that is no seat dropped.
  const end = (seats[seats.length - 1] as unknown as A).onBehalfOf;
  let below = deeper ? each({ kind: "human", roles: [] } as unknown as A, undefined) : end === null ? null : (undefined as A | undefined);
  for (let at = seats.length - 1; at >= 0; at -= 1) below = each(seats[at] as unknown as A, below);
  return below as A;
}

/** The person at the end of a chain of agents as a key, `kind:id` (`kind:?` for one with no id): one person, however many agents stand between; undefined past `MOST_AGENTS`, which is nobody's. */
export function personKeyOf(author: Author): string | undefined {
  const person = personOf(author as Principal);
  return person === undefined ? undefined : `${person.kind}:${person.id ?? "?"}`;
}

/** Roles as names: none where they are said as anything but a list, and only the names among them. */
export const rolesListed = (roles: unknown): readonly string[] => (Array.isArray(roles) ? roles.filter((role): role is string => typeof role === "string") : []);

/** The roles a seat acts with (`actingAs`), as names: none where it says them as anything but a list. */
export function heldRoles(by: Principal): readonly string[] {
  try {
    return rolesListed(actingAs(by).roles);
  } catch {
    return [];
  }
}

/**
 * WHETHER A SEAT IS BOUNDED BY ANOTHER'S SIGHT (`Principal.boundBy`, Graview
 * HQ feature:f-seat-bounded-by-another-seat), or an agent acts for one: it
 * only looks, and runs no act.
 */
export const isBounded = (principal: Principal | undefined): boolean => anyInChain(principal, (one) => one.boundBy !== undefined);

/** The most seats a bounded seat is judged as, itself and its bounds together: one bounded deeper is judged as `NO_SEAT`. */
export const MOST_BOUNDS = 8;

/**
 * THE SEAT THAT SEES NOTHING: what a bounded seat is judged as whose bounds
 * cannot all be read — more than `MOST_BOUNDS` seats, or a bound that
 * bounds a seat it is bounded by. No sight or grant reaches it, so it is
 * served nothing a policy keeps, and as a bounded seat it runs no act.
 */
export const NO_SEAT: Principal = Object.freeze({ kind: "human", roles: Object.freeze([]) as unknown as string[] });

/**
 * A SEAT MADE AGAIN WITH ITS BOUNDS (`Principal.boundBy`): each chain of
 * agents made again by `chainMade`, `each` handed a seat, what it acts for
 * and its bound, both made again already. At most `MOST_BOUNDS` bounds are
 * made in all; a bound past them is made as `NO_SEAT`, so what is made is
 * judged as the least it could be, as `seatsOf` judges the seat it was.
 */
export function boundsMade<A extends { readonly onBehalfOf?: unknown; readonly boundBy?: unknown }>(author: A, each: (seat: A, below: A | null | undefined, bound: A | undefined) => A): A {
  let bounds = 0;
  const made = (seat: A): A =>
    chainMade(seat, (one, below) => {
      const within = one.boundBy as A | undefined;
      if (within === undefined || within === null) return each(one, below, undefined);
      bounds += 1;
      // A bound said as anything but a seat is one that cannot be read: made as `NO_SEAT`, as `seatsOf` judges it.
      return each(one, below, bounds > MOST_BOUNDS || typeof within !== "object" ? (NO_SEAT as unknown as A) : made(within));
    });
  return made(author);
}

/**
 * THE SEATS A BOUNDED SEAT IS JUDGED AS: itself without its bound, then the
 * bound (and any bound that bounds it). A seat bounded by none is the one
 * seat. An agent acting for a bounded seat is the agent for the seat, and
 * the bound. Bounds more than `MOST_BOUNDS` seats deep, or a bound that
 * bounds a seat it is bounded by, are judged as `NO_SEAT` alone: never as
 * the seats that could be read.
 */
export function seatsOf(principal: Principal): readonly Principal[] {
  // A seat bounded by none is itself, as it was handed: never a copy, which would lose a role read off a getter.
  if (!isBounded(principal)) return [principal];
  const seats: Principal[] = [];
  const met = new Set<Principal>();
  // Each bound in turn: the seat's own, and each bounding a seat down the chain it acts for, so none is lost. One bound twice is judged once.
  const waiting: { readonly seat: Principal; readonly within: ReadonlySet<Principal> }[] = [{ seat: principal, within: new Set() }];
  while (waiting.length > 0) {
    const { seat: at, within: above } = waiting.shift()!;
    if (met.has(at)) continue;
    if (seats.length >= MOST_BOUNDS) return [NO_SEAT];
    met.add(at);
    const chain = chainOf(at);
    if (!chain) return [NO_SEAT];
    seats.push(unbounded(at));
    const path = new Set([...above, ...chain]);
    for (const bound of chain.map((one) => one.boundBy)) {
      if (bound === undefined) continue;
      // A bound that bounds a seat it is bounded by.
      if (path.has(bound)) return [NO_SEAT];
      waiting.push({ seat: bound, within: path });
    }
  }
  return seats;
}

/** A seat without its bound, nor any bounding a seat down the chain it acts for: what it alone would be served. A chain deeper than `MOST_AGENTS` is `NO_SEAT`. */
export function unbounded(principal: Principal): Principal {
  if (!chainOf(principal)) return NO_SEAT;
  return chainMade(principal, (one, person) => {
    if (one !== principal && one.boundBy === undefined && person === one.onBehalfOf) return one;
    const { boundBy: _bound, ...seat } = one;
    return person === seat.onBehalfOf ? seat : { ...seat, onBehalfOf: person as Principal };
  });
}

/** What every act of a bounded seat is answered with: nothing is changed by it, and a face draws nothing of the act (`Refusal.readOnly`). */
export const boundedRefusal = (mutation: string): Refusal => ({ mutation, wouldNeed: [], message: "Nothing can be changed while you view the app as somebody else.", readOnly: true });

/** The seat a principal is a visitor as: itself where it is shared or a `visitor`, or the first down the chain it acts for that is; `NO_SEAT` for a chain deeper than `MOST_AGENTS`; undefined for anybody who joined. */
function visitorSeatOf(principal: Principal | undefined): Principal | undefined {
  if (!principal) return undefined;
  const chain = chainOf(principal);
  if (!chain) return NO_SEAT;
  return chain.find((one) => one.shared === true || one.kind === "visitor");
}

/** The key a visitor's names are worked out from: the host's for the one visitor behind the seat, else the id of a seat no one shares; undefined for a shared seat naming none, and for anybody who joined. */
function visitorKeyIn(principal: Principal | undefined): string | undefined {
  const seat = visitorSeatOf(principal);
  if (!seat) return undefined;
  return seat.visitorKey || (seat.shared ? undefined : seat.id) || undefined;
}

/** The names already worked out, so a visitor's key is hashed once. */
const ASKERS = new Map<string, string>();
/** The most names kept at once: past it, they are worked out anew. */
const MOST_ASKERS = 4096;
/** Who each visitor is in what an act writes, worked out once (`visitorMeOf`). */
const MES = new Map<string, string>();

/**
 * WHOM A VISITOR'S OWN TALK IS KEPT UNDER (Graview HQ
 * feature:f-talk-visitor-asker-per-visitor): a request to the owners, a
 * conversation with the AI. A digest of the host's key for the one visitor
 * behind the seat (`Principal.visitorKey`), else of the id of a seat no one
 * shares — as `visitor~` and 24 hex, which no account can be, since an
 * account holding a `~` owns nothing (`ownsId`). A message keeps it as its
 * `asker` and `MutationContext.by.visitorAsker` says it, so neither is ever
 * the key the host handed. One app's visitors are kept apart from
 * another's where the host mints the key (`visitorKeyOf`'s `scope`). A
 * shared seat that names no visitor is nobody's: undefined, and it is asked
 * to sign in. Undefined for anybody who joined.
 */
export function visitorAskerOf(principal: Principal | undefined): string | undefined {
  const key = visitorKeyIn(principal);
  return key === undefined ? undefined : askerOfKey(key);
}

/** Whom the visitor a key names keeps their talk under (`visitorAskerOf`), worked out once. */
function askerOfKey(key: string): string {
  let name = ASKERS.get(key);
  if (name === undefined) {
    if (ASKERS.size >= MOST_ASKERS) ASKERS.clear();
    name = `visitor~${sha256Hex(`graview:visitor\u0000${key}`).slice(0, 24)}`;
    ASKERS.set(key, name);
  }
  return name;
}

/** What marks a name kept for a visitor, in the form `visitorAskerOf` gives it and the one before. */
const VISITOR_PREFIX = "visitor~";
/** A name in the form `visitorAskerOf` gives it. */
const VISITOR_ASKER = /^visitor~[0-9a-f]{24}$/;

/**
 * WHOM A KEPT CONVERSATION IS A VISITOR'S, AS IT IS SERVED AND MATCHED
 * (Graview HQ feature:f-old-visitor-askers-served-as-digests): a message's
 * `asker` kept in the form a visitor's name had in earlier versions is the name
 * `visitorAskerOf` gives the same visitor now, worked out from what it
 * carries — so what was kept is never rewritten, a host needs no migration,
 * and each visitor still holds their own conversations. Any other value is
 * itself.
 */
export function servedAsker<T>(asker: T): T | string {
  if (typeof asker !== "string" || !asker.startsWith(VISITOR_PREFIX) || VISITOR_ASKER.test(asker)) return asker;
  const key = asker.slice(VISITOR_PREFIX.length);
  return key === "" ? asker : askerOfKey(key);
}

/** Each message served with its asker as `servedAsker` says, kept so the same record is served as the same object. */
const SERVED_ASKERS = new WeakMap<object, object>();

/**
 * A MESSAGE AS IT IS SERVED: its `asker` as `servedAsker` says, and its
 * `author` too where the asker was who said it (a turn with the AI). The
 * same record where neither moves.
 */
export function askersServed<N extends object>(message: N): N {
  const { asker, author } = message as { readonly asker?: unknown; readonly author?: unknown };
  const served = servedAsker(asker);
  if (served === asker) return message;
  let out = SERVED_ASKERS.get(message) as N | undefined;
  if (out === undefined) SERVED_ASKERS.set(message, (out = { ...message, asker: served, ...(author === asker ? { author: served } : {}) }));
  return out;
}

/**
 * WHETHER AN ID IS OF THE SHAPE A VISITOR'S NAMES ARE KEPT IN: only ever a
 * visitor's (`visitorAskerOf`, `visitorMeOf`), so an account or a person
 * that holds one is never kept as an asker.
 */
export const visitorShaped = (id: string | undefined): boolean => id !== undefined && id.startsWith(VISITOR_PREFIX);

/** Whom a seat that joined keeps its own talk under: its id, or nobody's where the id is of the shape only a visitor's name is (`visitorShaped`). */
export const accountAsker = (id: string | undefined): string | undefined => (visitorShaped(id) ? undefined : id);

/**
 * WHO THE SEAT EVERY SIGNED-OUT VISITOR SHARES IS IN WHAT AN ACT WRITES
 * (`ctx.me`, `meOf`, `meIn`): the one visitor its host names, as a digest of
 * it — `visitor~` and hex, never the host's key, since a value an act writes
 * is served to whoever reads the record — worked out from the key apart from
 * whom their talk is kept under. Undefined where it names none.
 */
export function visitorMeOf(principal: Principal | undefined): string | undefined {
  const key = visitorKeyIn(principal);
  if (key === undefined) return undefined;
  let name = MES.get(key);
  if (name === undefined) {
    if (MES.size >= MOST_ASKERS) MES.clear();
    // Worked out from the key, apart from whom their talk is kept under (`visitorAskerOf`): neither is told by the other.
    name = `visitor~${sha256Hex(`graview:me\u0000visitor~${key}`).slice(0, 24)}`;
    MES.set(key, name);
  }
  return name;
}

/**
 * WHO MADE A RECORD, AS THE LOG KEEPS IT (`Records.creatorOf`, a port
 * store's maker): the seat that acted — the person, for an agent acting for
 * one — and, on the seat every signed-out visitor shares, the one visitor
 * its host names (`visitorMeOf`), so what each visitor made is theirs and
 * no other visitor's. A shared seat naming no visitor is kept as its id,
 * which is nobody's.
 */
export function makerIdOf(author: Author | Principal): string | undefined {
  const id = (isSharedSeat(author) ? visitorMeOf(author as Principal) : undefined) ?? actingAs(author as Principal).id;
  // An id of the shape a visitor's is kept under is only ever theirs: a seat that names itself so made nothing of its own.
  return visitorShaped(id) && !isSharedSeat(author) ? undefined : id;
}

/**
 * WHETHER A PRINCIPAL IS A SEAT NO ONE PERSON HOLDS (`Principal.shared`), or
 * an agent acting for one: every signed-out visitor the host serves as it is
 * the same seat, so nothing is theirs (`own`, `self`, `ownEnd`, what
 * they made) and a grant to everybody reaches it only where the grant says
 * `visitors: true` (`grantReaches`).
 */
export const isSharedSeat = (principal: Author | undefined): boolean => anyInChain(principal as Principal | undefined, (one) => one.shared === true);

/** Whether this seat, or anybody it acts for however many agents deep, says so. */
export function anyInChain(principal: Principal | undefined, says: (one: Principal) => boolean): boolean {
  if (principal === undefined || principal === null) return false;
  if (actsAlone(principal)) return says(principal);
  const chain = chainOf(principal);
  // A chain deeper than any host builds is read as one that came by the link, and bounded.
  return chain === undefined || chain.some(says);
}

/**
 * WHETHER AN AUTHOR IS THE READER, on the seat every signed-out visitor
 * shares: the same visitor its host names on both (`visitorAskerOf`), never
 * the seat's id alone, which is every visitor's. Undefined where neither is
 * that seat, for the caller to judge as it does anybody else.
 */
export function sameVisitor(author: Author, reader: Principal): boolean | undefined {
  if (!isSharedSeat(author) && !isSharedSeat(reader)) return undefined;
  const visitor = visitorAskerOf(reader);
  return visitor !== undefined && isSharedSeat(author) && isSharedSeat(reader) && visitorAskerOf(author as Principal) === visitor;
}

/** Whether a principal is somebody who never joined the app: shared, a `visitor`, or an agent acting for either. */
export const isVisitorSeat = (principal: Principal | undefined): boolean => visitorSeatOf(principal) !== undefined;

/** Whether a principal is on a shared link and not a member (`Principal.linkVisitor`), or an agent acting for one. */
export const isLinkVisitor = (principal: Principal | undefined): boolean => anyInChain(principal, (one) => one.linkVisitor === true);

/**
 * WHETHER A PRINCIPAL REACHED THE APP ONLY BY ITS LINK: the seat every
 * signed-out visitor shares (`isSharedSeat`) or a person signed in who is
 * not a member (`isLinkVisitor`), or an agent acting for either. A grant to
 * everybody reaches them only where it says `visitors: true`, and an app
 * that declares no policy lets them read and run no act. A form's visitor
 * (`kind: "visitor"`) is its own door, and not one of them.
 */
export const cameByLink = (principal: Principal | undefined): boolean => isSharedSeat(principal) || isLinkVisitor(principal);

/**
 * WHO IS ACTING, AS THEMSELVES (Graview HQ feature:f-chat-rooms): the
 * seat's kind, id and name — an agent as itself — with the roles it acts
 * with, bounded by the person it acts for (`actingAs`). `MutationContext.by`.
 */
export function actingSeat(principal: Principal): { readonly kind: string; readonly id?: string; readonly name?: string; readonly roles: readonly string[]; readonly system?: boolean; readonly visitor?: boolean; readonly visitorAsker?: string; readonly linkVisitor?: boolean; readonly person?: { readonly id?: string; readonly name?: string } } {
  // The person at the end of a chain of agents, as `actingAs` judges them.
  const person = principal.onBehalfOf ? personOf(principal) : undefined;
  const asker = visitorAskerOf(principal);
  return {
    ...(visitorSeatOf(principal) ? { visitor: true } : {}),
    ...(asker ? { visitorAsker: asker } : {}),
    ...(isLinkVisitor(principal) ? { linkVisitor: true } : {}),
    ...(principal.kind === "system" && principal.onBehalfOf === undefined ? { system: true } : {}),
    kind: principal.kind,
    ...(principal.id !== undefined ? { id: principal.id } : {}),
    ...(principal.name !== undefined ? { name: principal.name } : {}),
    roles: actingAs(principal).roles ?? [],
    ...(person ? { person: { ...(person.id !== undefined ? { id: person.id } : {}), ...(person.name !== undefined ? { name: person.name } : {}) } } : {}),
  };
}

const PROFILE_ID = /^[\w-]{1,64}$/;
const MOST_PROFILE_NAME = 200;

/**
 * THE PROFILE A PRINCIPAL ACTS AS, delegation read through: a person's, the
 * one an agent acts for, its id checked and its name trimmed and held to 200
 * characters. A shared seat, a visitor, an agent acting for nobody, a seat with
 * no id or one holding a `~` have none, and a bad id or an empty name is none.
 */
export function profileOf(principal: Author): SeatProfile | undefined {
  const person = personOf(principal as Principal);
  if (!person) return undefined;
  const profile = person.profile;
  if (!profile || person.kind !== "human" || person.id === undefined || person.id.includes("~") || (person as Principal).shared || isSharedSeat(principal)) return undefined;
  if (typeof profile.id !== "string" || !PROFILE_ID.test(profile.id) || typeof profile.name !== "string") return undefined;
  const name = profile.name.trim().slice(0, MOST_PROFILE_NAME);
  // A name somebody could read: spaces, zero-width and control characters alone say nothing.
  return /[^\s\p{Z}\p{Cf}\p{Cc}]/u.test(name) ? { id: profile.id, name } : undefined;
}

/**
 * A SEAT WITH ITS PROFILE AS IT IS READ: what `profileOf` says of it and
 * nothing else a host or a header hung on it, and none where it is none.
 * What is kept on an op. The seat itself when there is nothing to change.
 */
export function withValidProfile<A extends Author>(seat: A): A {
  return chainMade(seat, (one, person) => {
    if (!one.profile && person === one.onBehalfOf) return one;
    const { profile: _given, ...rest } = one;
    const own = person ? undefined : profileOf(one);
    return { ...rest, ...(person ? { onBehalfOf: person } : {}), ...(own ? { profile: own } : {}) } as unknown as A;
  });
}

/**
 * WHO `$me` IS: the id of the principal's own record of the people kind.
 * The person's, for an agent acting for one (Roadmap f-act-as-me); the
 * record the store bound the seat to (`seatedIn`), where it bound one — a
 * profile's person is always that, made on first use with the seat as its
 * mark (`PERSON_SEAT`); else the account's own id. A seat with a profile and
 * no record bound to it is nobody yet, and a seat whose own id holds a `~`
 * is nobody.
 */
export function meOf(principal: Author): string | undefined {
  // The seat every signed-out visitor shares is the one visitor its host names (`visitorMeOf`), never the seat's id; naming none, nobody.
  if (isSharedSeat(principal)) return visitorMeOf(principal as Principal);
  return boundPersonOf(principal) ?? (profileOf(principal) ? undefined : seatPersonOf(principal));
}

/**
 * THE SEAT A BINDING NAMES, BEFORE ANY RECORD: its account's id, or — with
 * a profile — the account's id and the profile's, `~` between. What a
 * binding is kept under (`PERSON_SEAT`, `bind-person`), served to that seat
 * and the host alone.
 */
export function seatPersonOf(principal: Author): string | undefined {
  const account = actingAs(principal as Principal).id;
  if (account === undefined || account.includes("~")) return undefined;
  const profile = profileOf(principal);
  return profile ? `${account}~${profile.id}` : account;
}

/**
 * WHERE A STORE SAYS WHICH RECORD A SEAT WAS BOUND TO: on the principal it
 * judges, under a key no JSON can carry, so a host's header, a client's
 * call or an op read back from the log never says it. Only `seatedIn` sets
 * it, from the graph, each time a store is asked; whatever a caller hung
 * there is read again and replaced.
 */
const BOUND_PERSON: unique symbol = Symbol.for("@graview/core:bound-person") as never;

/** The record a store bound this seat to, as `seatedIn` read it. */
export const boundPersonOf = (principal: Author): string | undefined => {
  const bound = (principal as { readonly [BOUND_PERSON]?: unknown })[BOUND_PERSON];
  return typeof bound === "string" ? bound : undefined;
};

/** What a graph says of bindings: the record of the people kind a seat was bound to (`Graph.personBoundTo`). */
export interface PersonBindings {
  personBoundTo?(seat: string): string | undefined;
}

/**
 * Whether a seat can be bound to a record at all: a person who signed in,
 * or an agent acting for one — never a seat no one person holds (`shared`),
 * a visitor, or an agent or the system acting for nobody.
 */
export function bindable(principal: Author): boolean {
  const person = personOf(principal as Principal);
  return person !== undefined && person.kind === "human" && !isSharedSeat(principal) && seatPersonOf(principal) !== undefined;
}

/**
 * THE SEAT AS A STORE JUDGES IT NOW: its bound person read from the graph
 * (Roadmap f-invite-binds-existing-person) — the record an organizer
 * entered before the person joined, which `$me`, `own`, `self` and an act
 * done as them then are — and none where the graph binds it to none,
 * whatever the principal was handed with. Read each time it is asked, so
 * a binding taken back is taken back from every answer that follows. The
 * principal itself where nothing changes.
 */
export function seatedIn<P extends Author>(graph: PersonBindings | undefined, principal: P, depth = 0): P {
  if (typeof principal !== "object" || principal === null) return principal;
  const seat = bindable(principal) ? seatPersonOf(principal) : undefined;
  const bound = seat === undefined ? undefined : graph?.personBoundTo?.(seat);
  const had = (principal as { readonly [BOUND_PERSON]?: unknown })[BOUND_PERSON];
  // A seat bounded by another's sight: the bound seated as well, as it is now (`Principal.boundBy`).
  const within = (principal as Principal).boundBy;
  const seatedWithin = within === undefined || depth >= MOST_BOUNDS ? within : seatedIn(graph, within, depth + 1);
  if (bound === had && seatedWithin === within) return principal;
  const { [BOUND_PERSON]: _given, ...rest } = principal as P & { readonly [BOUND_PERSON]?: unknown };
  const out = (bound === undefined ? rest : { ...rest, [BOUND_PERSON]: bound }) as P;
  return (seatedWithin === within ? out : { ...out, boundBy: seatedWithin }) as P;
}

/**
 * WHO AN ACT IS DONE AS, IN THIS APP: `meOf`, where a kind is the people. Where
 * none is there is no person to be: an act's `ctx.me` is the account's, with a
 * profile or without, since a profile never changes what its account may do.
 * The seat every signed-out visitor shares is the one visitor its host names
 * (`visitorMeOf`), and nobody where it names none.
 */
export function meIn(schema: { readonly definitions: readonly unknown[] }, principal: Author): string | undefined {
  if (isSharedSeat(principal)) return visitorMeOf(principal as Principal);
  return schema.definitions.some((definition) => (definition as { readonly people?: boolean }).people) ? meOf(principal) : actingAs(principal as Principal).id;
}

/**
 * WHETHER AN ID IS THE PRINCIPAL'S OWN, as `self`, `ownEnd`, `own` and `via`
 * read it: the account's, always, so a profile narrows nothing; and the
 * record the store bound the seat to (`seatedIn`) — a profile's person among
 * them, which is the account's own and no other's.
 */
export function ownsId(principal: Principal, id: string | undefined): boolean {
  if (id === undefined || isSharedSeat(principal)) return false;
  const account = actingAs(principal).id;
  if (account === undefined || account.includes("~")) return false;
  return id === account || id === boundPersonOf(principal);
}

/**
 * A SEAT JUDGED AS THE PERSON IT IS ABOUT TO BE: the principal bound to
 * `person`, a record its profile's first act would make, so a sight or a
 * grant reads that record as its own before it is there (`own`, `self`).
 * Nothing kept; a store seats the principal again each time it is asked.
 */
export function asBoundTo<P extends Author>(principal: P, person: string): P {
  return { ...principal, [BOUND_PERSON]: person } as P;
}

/**
 * THE OP THAT MADE A PROFILE'S PERSON, on first use, in the batch that used
 * it: no act, the author's own record. It stays when that batch is taken
 * back — later acts stand on the record — so it is no part of what an undo
 * reads, and a batch with only it left counts as undone.
 */
export const madeOwnPerson = (op: Pick<Operation, "author" | "mutation" | "primitives">): boolean => {
  if (op.mutation !== null || op.primitives.length !== 1 || !profileOf(op.author)) return false;
  const [made] = op.primitives;
  const seat = seatPersonOf(op.author);
  return made!.op === "add-node" && seat !== undefined && personSeatOf(made!.node) === seat;
};

/**
 * THE HOST'S OWN WORK HAS A SEAT (FR-17). A template's setup, a seed, a
 * migration applied by the system is not a person a policy was written
 * about, and `roles: ["*"]` matched no grant — so a host gave its system
 * every role the policy named. `system` is a kind, not a role: it passes.
 */
export const isSystem = (principal: Principal): boolean => principal.kind === "system" && principal.onBehalfOf === undefined;

/** Whether a sight (or a grant's roles alone) covers a principal at all, before looking at the call. A grant asks `grantReaches`. */
export const grantsTo = (grant: Pick<Grant, "roles">, principal: Principal): boolean =>
  principal !== NO_SEAT && (grant.roles === "*" || rolesListed(principal.roles).some((role) => grant.roles.includes(role)));

/**
 * WHETHER A GRANT REACHES A PRINCIPAL, before looking at the call: its
 * roles cover it (`grantsTo`), and a grant to everybody (`roles: "*"`)
 * reaches the app's members, and people who came by its link — the seat
 * every signed-out visitor shares (`isSharedSeat`) and a person signed in
 * who is not a member (`isLinkVisitor`) — only where it says
 * `visitors: true`. A role named outright reaches whoever holds it.
 */
export const grantReaches = (grant: Pick<Grant, "roles" | "visitors">, principal: Principal): boolean =>
  grantsTo(grant, principal) && (grant.roles !== "*" || grant.visitors === true || (!isSharedSeat(principal) && !isLinkVisitor(principal)));

/** The id a seat's own records are read by (`own`, what it made): its account's, and none for a seat every signed-out visitor shares or one holding a `~`. */
export function ownAccountOf(principal: Principal): string | undefined {
  if (isSharedSeat(principal)) return undefined;
  const account = actingAs(principal).id;
  return account === undefined || account.includes("~") ? undefined : account;
}

/**
 * WHAT A REFUSAL CALLS THINGS. The policy knows acts and roles by their
 * names; a person reads "Not permitted: close-deal on a deal — sales-manager
 * can" struck through beside every button they may not press. The store
 * hands its titles and nouns ("“Close the deal” on a deal — a sales manager
 * can"); a role is always said in words.
 */
export interface PolicyWords {
  readonly act?: (mutation: string) => string | undefined;
  readonly noun?: (kind: string) => string;
}

/** "a sales manager", "a sales manager or a salesperson". */
/** Roles said as a person reads them: "an owner or a planner". */
export function rolesSaid(roles: readonly string[]): string {
  return listed(roles.map((role) => withArticle(humanizeField(role).toLowerCase())), "or");
}

/**
 * Whether a principal may run a mutation, and if not, who could.
 *
 * `kind` is the subject's kind when the call names one. A grant restricted by
 * kind and a call whose subject cannot be resolved is refused rather than
 * allowed: the safe reading of "I could not tell what this acts on" is no.
 */
export function permits(
  policy: Policy | undefined,
  principal: Principal,
  mutation: string,
  kind?: string,
  /**
   * Declared mutations any ONE of which being permitted permits this one.
   * How a derived edit act is judged: whoever may already change or make a
   * kind may change what was set when it was made — the policy's own grants,
   * read again, rather than a second list.
   */
  via?: readonly string[],
  /**
   * The id of the node the call acts on, when it names one. A `self` grant
   * is only ever satisfied when this is the principal's own id.
   */
  subjectId?: string,
  /** How the refusal names an act and a kind: the store hands its titles and nouns. */
  words: PolicyWords = {},
  /** The records the call names at the far end of the links it makes or breaks: an `ownEnd` grant holds them to the principal's own. */
  ends?: () => readonly unknown[],
  /**
   * Who made the record a derived act is about. Riding only a grant to
   * every role, the act reaches what this principal made (W-201).
   */
  madeBy?: () => string | undefined,
  /**
   * Whether the derived act takes a record out or folds it away — remove,
   * archive, bring back or merge — rather than changing what it says. Riding
   * the acts that make the kind, such an act reaches only what this principal
   * made, whoever's grant it rides (W-201).
   */
  unmakes?: boolean,
  /**
   * Whether the principal holds the role a grant's `heldIn` asks, in the
   * call's subject (Graview HQ feature:f-sights-say-a-control-plane). A
   * caller that judges no subject leaves it out, and such a grant permits
   * nothing; one asking whether an act is offered at all says yes.
   */
  held?: (heldIn: HeldIn) => boolean,
): { readonly ok: true } | { readonly ok: false; readonly refusal: Refusal } {
  // A seat bounded by another's sight only looks (`Principal.boundBy`), policy or none.
  if (isBounded(principal)) return { ok: false, refusal: boundedRefusal(mutation) };
  // No policy: the app's members, and the host, may do everything; people who came by its link only read, until a policy lets them in (`visitors: true`).
  if (!policy) return cameByLink(principal) ? { ok: false, refusal: { mutation, ...(kind === undefined ? {} : { kind }), wouldNeed: [], message: said(NO_GRANTS, [mutation], kind, isSharedSeat(principal) ? SIGN_IN_FIRST : MEMBERS_ONLY, words) } } : { ok: true };
  if (isSystem(principal)) return { ok: true };
  const holds = heldBy(principal);
  principal = actingAs(principal);

  /*
   * A derived act is permitted when the policy names it (or says `*`) —
   * the grants are read first, as for any act — and otherwise when any of
   * the declared acts it rides is permitted for this principal on this kind.
   */
  if (via !== undefined) {
    if (permits(policy, principal, mutation, kind, undefined, subjectId, undefined, undefined, undefined, undefined, held).ok) return { ok: true };
    let ridden = false;
    // A grant that excepts this act gives it no way in, by the acts it rides either (`Grant.except`).
    const riders: Policy = policy.grants.some((grant) => excepts(grant, mutation)) ? { ...policy, grants: policy.grants.filter((grant) => !excepts(grant, mutation)) } : policy;
    if (via.some((name) => permits(riders, principal, name, kind, undefined, subjectId, undefined, undefined, undefined, undefined, held).ok)) {
      /*
       * A DOOR FOR EVERYBODY IS NOT A KEY TO EVERY RECORD (the ninth walk,
       * W-201). "Anybody may join" let a novice remove her mentor from the
       * co-op, and anybody at all archive or merge any member they could see:
       * the grant that lets everybody make a record is not a grant over every
       * record of its kind. Riding only a grant to every role, a derived
       * edit reaches the records this principal made; a role's own grant on
       * the acts it rides, or one that names the act or says `*`, reaches
       * the rest.
       *
       * AND A ROLE'S DOOR IS NOT A KEY EITHER, to take a record out. A
       * member who may log an inspection could remove, archive or merge
       * anybody's: the grant to make a kind is a grant to make one, not to
       * unmake the rest. Riding the acts that make the kind — whoever's
       * grant — a derived remove, archive, bring-back or merge reaches only
       * what this principal made; over the rest the policy names the act,
       * or says `*` (decided by Nick, 2026-10-14).
       */
      const byRole = () => !unmakes && riders.grants.some((grant) => grant.roles !== "*" && grantReaches(grant, principal) && (grant.heldIn === undefined || held?.(grant.heldIn) === true) && via.some((name) => grantNames(grant, name)));
      // The seat every signed-out visitor shares made what each visitor its host names made (`makerIdOf`): riding only a grant to everybody, a visitor reaches what they made, and one it names no visitor reaches no record, and is offered none.
      // A caller judging a call on a record hands who made it (`madeBy`) and the record (`subjectId`); without either the act is only asked whether it is offered.
      const maker = isSharedSeat(principal) ? visitorMeOf(principal) : makerIdOf(principal);
      if (isSharedSeat(principal) && maker === undefined ? byRole() : !madeBy || subjectId === undefined || (maker !== undefined && madeBy() === maker) || byRole()) return { ok: true };
      ridden = true;
    }
    /*
     * A derived edit is reachable two ways, and the refusal has to count
     * both: a grant naming it (or saying `*`), and a grant on any declared
     * act it rides. Counting only the second said "no declared act writes or
     * creates it, so no role can" to a rider while the driver's `mutations:
     * "*"` grant plainly reached it.
     */
    const names = ridden ? [mutation] : [mutation, ...via];
    const wouldNeed = [
      ...new Set(names.flatMap((name) => rolesWhoCould(policy, name, kind))),
    ].sort();
    const shared = ridden && isSharedSeat(principal) && visitorMeOf(principal) === undefined;
    const none = via.length === 0 ? "no declared act creates or changes it, so no role can" : NO_ROLE_CAN;
    const who = shared
      ? SIGN_IN_FIRST
      : ridden
        ? ridingSaid(policy, principal, mutation, kind, wouldNeed, words, { subjectId, held, unmakes }, holds)
        : whoCould(policy, principal, names, kind, wouldNeed, none, words, { subjectId, held, unmakes }, holds);
    return {
      ok: false,
      refusal: {
        mutation,
        ...(kind === undefined ? {} : { kind }),
        wouldNeed,
        message: said(policy, names, kind, who, words),
        ...(ridden && !shared ? { onlyWhatYouMade: true as const } : {}),
        ...(wouldNeed.length === 0 && who === none ? { noRoleCan: true as const } : {}),
      },
    };
  }

  for (const grant of policy.grants) {
    if (!grantReaches(grant, principal)) continue;
    if (!grantNames(grant, mutation)) continue;
    if (grant.kinds !== undefined && grant.kinds !== "*") {
      if (kind === undefined || !grant.kinds.includes(kind)) continue;
    }
    // "You, on yours": a self grant needs the subject to be the principal.
    if (grant.self && !ownsId(principal, subjectId)) continue;
    // And a grant held in a record, a role the principal holds in the call's subject (Graview HQ feature:f-sights-say-a-control-plane).
    if (grant.heldIn !== undefined && held?.(grant.heldIn) !== true) continue;
    // And an own-end grant every record at the far end of the link (Roadmap f-own-end-grants).
    if (grant.ownEnd) {
      const far = ends?.() ?? [];
      if (!far.length || far.some((id) => !ownsId(principal, id as string))) continue;
    }
    return { ok: true };
  }

  const wouldNeed = rolesWhoCould(policy, mutation, kind);
  const who = whoCould(policy, principal, [mutation], kind, wouldNeed, NO_ROLE_CAN, words, { subjectId, ends, held }, holds);
  return {
    ok: false,
    refusal: {
      mutation,
      ...(kind === undefined ? {} : { kind }),
      wouldNeed,
      message: said(policy, [mutation], kind, who, words),
      ...(wouldNeed.length === 0 && who === NO_ROLE_CAN ? { noRoleCan: true as const } : {}),
    },
  };
}

/**
 * WHAT A GRANT THAT NAMES THE READER ASKED FOR, AND THIS CALL LACKED
 * (Graview HQ feature:f-refusal-names-the-grant). A grant can name a
 * person's role, or everyone, and still not reach the call: it asks for
 * their own record, their own end of a link, a role held in the record, or
 * a kind the call names none of. Said in its place, so a refusal never
 * tells a visitor "a visitor can". Each said once, in the order the grants
 * come; none where no grant reaching the reader names the act.
 */
function missed(
  policy: Policy,
  principal: Principal,
  names: readonly string[],
  kind: string | undefined,
  call: { readonly subjectId?: string | undefined; readonly ends?: (() => readonly unknown[]) | undefined; readonly held?: ((heldIn: HeldIn) => boolean) | undefined; readonly unmakes?: boolean | undefined },
  words: PolicyWords,
): readonly { readonly text: string; readonly signedIn: boolean }[] {
  const asks = new Map<string, boolean>();
  for (const grant of policy.grants) {
    if (!grantReaches(grant, principal) || !names.some((name) => grantNames(grant, name))) continue;
    // A grant on an act a derived one rides is judged with no far end, so its own end is said only of the act itself, where the call hands one.
    const direct = grantNames(grant, names[0]!);
    const parts: string[] = [];
    let signedIn = false;
    if (grant.kinds !== undefined && grant.kinds !== "*" && (kind === undefined || !grant.kinds.includes(kind))) {
      // A grant to other kinds than this call's is no grant for it; a call whose record could not be read is told the kinds it holds to.
      if (kind !== undefined) continue;
      parts.push(`on ${listed(grant.kinds.map((one) => withArticle(words.noun?.(one) ?? one)), "or")}`);
    }
    // Riding a grant to everyone, or taking a record out, reaches only what the reader made too (W-201).
    if (grant.self && !ownsId(principal, call.subjectId)) {
      parts.push(direct || (grant.roles !== "*" && !call.unmakes) ? "on your own record" : "on your own record, if you made it");
      signedIn = true;
    }
    if (grant.heldIn !== undefined && call.held?.(grant.heldIn) !== true) {
      const as = grant.heldIn.as ?? [];
      parts.push(`where you are ${as.length > 0 ? rolesSaid(as) : "a member"} of what it is on`);
      signedIn = true;
    }
    if (grant.ownEnd) {
      // Without the far end the call names, no record could be its own end: nothing to say.
      if (!direct || !call.ends) continue;
      const far = call.ends();
      if (!far.length || far.some((id) => !ownsId(principal, id as string))) {
        parts.push("on your own end of the link");
        signedIn = true;
      }
    }
    if (parts.length > 0) {
      const text = parts.join(" and ");
      asks.set(text, (asks.get(text) ?? false) || signedIn);
    }
  }
  return [...asks].map(([text, signedIn]) => ({ text, signedIn }));
}

/**
 * WHO COULD, SAID TO THIS READER: what a grant naming them asked for
 * (`missed`), then who else could; a sign-in where a grant to everyone
 * signed in names the act; else the roles that could — never one the
 * reader holds, which would tell them they can.
 */
function whoCould(
  policy: Policy,
  principal: Principal,
  names: readonly string[],
  kind: string | undefined,
  wouldNeed: readonly string[],
  none: string,
  words: PolicyWords,
  call: Parameters<typeof missed>[4],
  holds: readonly string[],
): string {
  const asks = missed(policy, principal, names, kind, call, words);
  // The roles named outright, though a grant to everyone names the act too (`rolesWhoCould` names none then).
  const named = [...new Set(names.flatMap((name) => grantsOf(policy, name, kind)).flatMap((grant) => (grant.roles === "*" ? [] : grant.roles)))].sort();
  // A grant the person an agent acts for holds, which the agent's own roles do not reach: what it asks would not let the agent either.
  const acting = principal.roles ?? [];
  if (asks.length === 0 && principal.onBehalfOf && (wouldNeed.some((role) => holds.includes(role) && !acting.includes(role)) || missed(policy, { ...principal, roles: holds }, names, kind, call, words).length > 0)) {
    const others = othersWhoCould(holds, named);
    return `not for an agent acting for you${others.length > 0 ? `; ${rolesSaid(others)} can` : ""}`;
  }
  if (asks.length > 0) {
    const others = othersWhoCould(holds, named);
    return `only ${asksSaid(principal, asks)}${others.length > 0 ? `; ${rolesSaid(others)} can` : ""}`;
  }
  if (signInFirst(policy, principal, names, kind)) return isSharedSeat(principal) ? SIGN_IN_FIRST : MEMBERS_ONLY;
  if (wouldNeed.length === 0) return none;
  // A role's name is the members' own: who came by the link is told only that members may.
  if (isSharedSeat(principal) || isLinkVisitor(principal)) return MEMBERS_ONLY;
  const others = othersWhoCould(holds, wouldNeed);
  return others.length > 0 ? `${rolesSaid(others)} can` : none;
}

/** A derived act refused beyond what the reader made: that, what a grant of their own on the act itself asks, and who else could. */
function ridingSaid(policy: Policy, principal: Principal, mutation: string, kind: string | undefined, wouldNeed: readonly string[], words: PolicyWords, call: Parameters<typeof missed>[4], holds: readonly string[]): string {
  const asks = missed(policy, principal, [mutation], kind, call, words);
  const others = othersWhoCould(holds, wouldNeed);
  return `only on what you made${asks.length > 0 ? `; or ${asksSaid(principal, asks)}` : ""}${others.length > 0 ? `; ${rolesSaid(others)} can` : ""}`;
}

/** What the grants asked, each with ", once you sign in" where nothing is a signed-out visitor's own and they hold no role in a record. */
const asksSaid = (principal: Principal, asks: ReturnType<typeof missed>): string =>
  asks.map((ask) => `${ask.text}${ask.signedIn && isSharedSeat(principal) ? ", once you sign in" : ""}`).join("; or ");

/** The roles that could, less those the reader holds. */
const othersWhoCould = (holds: readonly string[], wouldNeed: readonly string[]): readonly string[] => wouldNeed.filter((role) => !holds.includes(role));

/** Every role a refusal must not name as one that could: the person's, whose agent's own roles are only a bound on what it may do for them. */
const heldBy = (principal: Principal): readonly string[] => rolesListed(personOf(principal)?.roles);

/** The grants of an app that declares no policy, to say a refusal from: none, so it gives no reason of a grant's. */
const NO_GRANTS: Policy = { grants: [] };

/** What a refusal says where no role can take the act at all: the declaration's own gap (`Refusal.noRoleCan`). */
const NO_ROLE_CAN = "no role can";
/** What a refusal says to the visitor seat where a grant to everyone signed in would have let it. */
const SIGN_IN_FIRST = "sign in to do it";
/** And to a person signed in who came by the app's link and is not a member. */
const MEMBERS_ONLY = "only the app's members may";

/** Whether a grant to everyone names one of these acts on this kind, and the seat is one who came by the link, which it does not reach. */
const signInFirst = (policy: Policy, principal: Principal, names: readonly string[], kind: string | undefined): boolean =>
  (isSharedSeat(principal) || isLinkVisitor(principal)) && names.some((name) => grantsOf(policy, name, kind).some((grant) => grant.roles === "*" && grant.visitors !== true));

/**
 * The refusal in words: what it was, who could, and why the policy says so.
 *
 * `names` is every act that would have reached this one, because a derived
 * edit rides the acts that write its fields — and the sentence has to come
 * from the same grants the roles did, or the two halves contradict.
 */
function said(
  policy: Policy,
  names: readonly string[],
  kind: string | undefined,
  who: string,
  words: PolicyWords,
): string {
  const because = [...new Set(names.flatMap((name) => whyNot(policy, name, kind)))];
  const act = words.act?.(names[0]!);
  return (
    `Not permitted: ${act ? `“${act}”` : names[0]}${kind ? ` on ${withArticle(words.noun?.(kind) ?? kind)}` : ""} — ${who}.` +
    (because.length > 0 ? ` ${because.join(" ")}` : "")
  );
}

/**
 * WHY, IN THE POLICY'S OWN WORDS.
 *
 * A grant carries a `describe` — documented from the day it was added as
 * "shown when an action is withheld, so a refusal can say something useful"
 * — and nothing read it. Every refusal in every surface was assembled from a
 * mutation id and a list of role names, which is what the declaration says,
 * not what the organization means. The sentences of the grants that WOULD
 * allow this are the ones worth repeating.
 */
export function whyNot(policy: Policy, mutation: string, kind?: string): readonly string[] {
  return [...new Set(grantsOf(policy, mutation, kind).flatMap((grant) => grant.describe || []))];
}

/** The grants that name this mutation, and this kind where they name kinds at all. */
const grantsOf = (policy: Policy, mutation: string, kind?: string): readonly Grant[] =>
  policy.grants.filter((grant) => grantNames(grant, mutation) && (kind === undefined || matches(grant.kinds ?? "*", kind)));

/**
 * Every role that could run this mutation, so a refusal can name what would
 * be needed instead of merely saying no.
 */
export function rolesWhoCould(
  policy: Policy,
  mutation: string,
  kind?: string,
): readonly string[] {
  const grants = grantsOf(policy, mutation, kind);
  // Everyone already may, where any of them is for everyone; naming roles would be misleading.
  return grants.some((grant) => grant.roles === "*") ? [] : [...new Set(grants.flatMap((grant) => grant.roles))].sort();
}

/**
 * Every role the policy mentions, declared or implied by its grants: the
 * declared roles where it declares them, and "visitor" beside them where a
 * grant or a sight names it, since a visitor is never declared (Graview HQ
 * feature:f-visitor-grant-is-not-a-role). What a checker judges each role as.
 */
export function rolesOf(policy: Policy): readonly string[] {
  if (policy.roles) {
    const visitors = !policy.roles.includes(VISITOR_SEAT) && [...policy.grants, ...(policy.sees ?? [])].some((one) => one.roles !== "*" && one.roles.includes(VISITOR_SEAT));
    return visitors ? [...policy.roles, VISITOR_SEAT] : policy.roles;
  }
  const roles = new Set<string>();
  for (const grant of policy.grants) {
    if (grant.roles === "*") continue;
    for (const role of grant.roles) roles.add(role);
  }
  return [...roles].sort();
}

/** Asked whether an act is offered at all, not of one subject: a grant held in a record may be held on some record. */
export const OFFERED = (): boolean => true;

/**
 * The mutations a principal may run at all, ignoring any particular subject.
 *
 * This is what narrows an agent seat's generated tool schema: a seat holding
 * a principal gets tools for what that principal can do, and there is no
 * second list to keep in step.
 */
export function permittedMutations<S extends AnySchema>(
  policy: Policy | undefined,
  principal: Principal,
  mutations: readonly AnyMutationDefinition<S>[],
): readonly AnyMutationDefinition<S>[] {
  if (isBounded(principal)) return [];
  // No policy: every act for the app's members, none for people who came by its link (`permits`).
  if (!policy) return cameByLink(principal) ? [] : mutations;
  return mutations.filter((mutation) => {
    // Permitted for ANY of its subject kinds is enough to offer the tool; the
    // store still refuses the individual call that is not allowed.
    // A `self` grant is offered with the principal as its subject: "ask, on
    // yours" is an act the principal has, though only ever on themselves;
    // an `ownEnd` grant with the principal at the far end, likewise — for a principal who has a record to be there.
    const me = actingAs(principal).id;
    // A grant held in a record is offered as `self` is, on an act that has a subject: on some record it may be held, and the store judges each call's.
    return subjectKinds(mutation).some((kind) => permits(policy, principal, mutation.name, kind, undefined, me, undefined, () => [me ?? []].flat(), undefined, undefined, mutation.subject ? OFFERED : undefined).ok);
  });
}

/** The kinds a mutation's subject may be, or one unknown kind when it takes any or none. */
export const subjectKinds = (mutation: Pick<AnyMutationDefinition<AnySchema>, "subject">): readonly (string | undefined)[] =>
  mutation.subject && mutation.subject.kinds !== "*" ? (mutation.subject.kinds as readonly string[]) : [undefined];

/**
 * WHETHER A PRINCIPAL MAY PROPOSE AN ACT (Roadmap f-proposals-for-review):
 * a grant to one of their roles names it in `propose` (or says `"*"`), on
 * this kind where it names kinds. Asked of a call the policy refuses to
 * run: no policy, or the system, runs it instead and proposes nothing.
 */
export function proposes(policy: Policy | undefined, principal: Principal, mutation: string, kind?: string, held?: (heldIn: HeldIn) => boolean): boolean {
  if (!policy || isSystem(principal) || isBounded(principal)) return false;
  const acting = actingAs(principal);
  // A grant held in a record lets them propose only where they hold the role, judged as running it is (Graview HQ feature:f-sights-say-a-control-plane).
  return policy.grants.some((grant) => grant.propose !== undefined && grantReaches(grant, acting) && grantNames({ mutations: grant.propose, ...(grant.except !== undefined ? { except: grant.except } : {}) }, mutation) && (grant.kinds === undefined || grant.kinds === "*" || (kind !== undefined && grant.kinds.includes(kind))) && (grant.heldIn === undefined || held?.(grant.heldIn) === true));
}
